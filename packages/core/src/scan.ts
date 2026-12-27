import { pointInPolygon, PointInPolygonResult } from "clipper2-ts";
import type { KeepClear, Point, Room, Segment } from "./types";

export interface ScannedWall extends Segment { confident: boolean }

/** What the native scanners return. Walls can arrive in any order and direction. */
export interface RoomScan {
  walls: ScannedWall[];
  doors: Segment[];
  /** Null when the phone can't measure the ceiling. */
  height: number | null;
}

const DEFAULT_HEIGHT_MM = 2400;
const SHORTEST_WALL_MM = 100;
/** Walls further apart than this are not neighbours, so the scan is incomplete. */
const LARGEST_GAP_MM = 1000;

export class IncompleteScan extends Error {}

const start = (s: Segment): Point => ({ x: s.x1, y: s.y1 });
const end = (s: Segment): Point => ({ x: s.x2, y: s.y2 });
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const middle = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** Puts walls nose to tail, starting from the first. */
function chain(walls: Segment[]): Segment[] {
  const [first, ...rest] = walls;
  const ordered = [first!];
  while (rest.length > 0) {
    const tip = end(ordered.at(-1)!);
    const options = rest.map((w, index) => {
      const forwards = distance(tip, start(w));
      const backwards = distance(tip, end(w));
      return { index, flip: backwards < forwards, gap: Math.min(forwards, backwards) };
    });
    const next = options.reduce((a, b) => (b.gap < a.gap ? b : a));
    const [w] = rest.splice(next.index, 1);
    ordered.push(next.flip ? { x1: w!.x2, y1: w!.y2, x2: w!.x1, y2: w!.y1 } : w!);
  }
  return ordered;
}

/** Where two neighbouring walls meet, extending or trimming them as needed. */
function corner(a: Segment, b: Segment): Point {
  const gap = distance(end(a), start(b));
  if (gap > LARGEST_GAP_MM) throw new IncompleteScan("The walls don't join up.");
  const join = middle(end(a), start(b));
  const [ax, ay, bx, by] = [a.x2 - a.x1, a.y2 - a.y1, b.x2 - b.x1, b.y2 - b.y1];
  const cross = ax * by - ay * bx;
  const nearlyParallel = Math.abs(cross) < 0.1 * Math.hypot(ax, ay) * Math.hypot(bx, by);
  if (nearlyParallel) return join;
  const t = ((b.x1 - a.x1) * by - (b.y1 - a.y1) * bx) / cross;
  const meeting = { x: a.x1 + t * ax, y: a.y1 + t * ay };
  return distance(meeting, join) > LARGEST_GAP_MM ? join : meeting;
}

/** The floor a door needs, on the room side of it: a square as deep as the door is wide, unless told otherwise. */
export function doorSwing(door: Segment, index: number, outline: Point[], reach?: number): KeepClear {
  const width = distance(start(door), end(door));
  const deep = Math.min(reach ?? width, width);
  const normal = { x: -(door.y2 - door.y1) / width, y: (door.x2 - door.x1) / width };
  const mid = middle(start(door), end(door));
  const probe = { x: Math.round(mid.x + (normal.x * width) / 2), y: Math.round(mid.y + (normal.y * width) / 2) };
  const side = pointInPolygon(probe, outline) === PointInPolygonResult.IsOutside ? -1 : 1;
  const depth = { x: normal.x * deep * side, y: normal.y * deep * side };
  const xs = [door.x1, door.x2, door.x1 + depth.x, door.x2 + depth.x];
  const ys = [door.y1, door.y2, door.y1 + depth.y, door.y2 + depth.y];
  const [x, y] = [Math.round(Math.min(...xs)), Math.round(Math.min(...ys))];
  return {
    id: `door-${index + 1}`,
    x,
    y,
    width: Math.round(Math.max(...xs)) - x,
    depth: Math.round(Math.max(...ys)) - y,
    doorWidth: Math.round(width),
    door: { x1: Math.round(door.x1), y1: Math.round(door.y1), x2: Math.round(door.x2), y2: Math.round(door.y2) },
  };
}

/** True if any two walls cross, which happens when corners are marked out of order. */
function wallsCross(outline: Point[]): boolean {
  const side = (a: Point, b: Point, p: Point) => Math.sign((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x));
  const n = outline.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue; // These two share a corner.
      const [a, b, c, d] = [outline[i]!, outline[i + 1]!, outline[j]!, outline[(j + 1) % n]!];
      if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return true;
    }
  }
  return false;
}

/** Turns a raw scan into a room, rotated as little as possible to line its longest wall up with an axis. */
export function roomFromScan(scan: RoomScan): { room: Room; needsChecking: boolean } {
  const walls = scan.walls.filter((w) => distance(start(w), end(w)) >= SHORTEST_WALL_MM);
  if (walls.length < 3) throw new IncompleteScan("A room needs at least three walls.");

  const longest = walls.reduce((a, b) => (distance(start(b), end(b)) > distance(start(a), end(a)) ? b : a));
  const heading = Math.atan2(longest.y2 - longest.y1, longest.x2 - longest.x1);
  const angle = Math.round(heading / (Math.PI / 2)) * (Math.PI / 2) - heading;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const turn = (s: Segment): Segment => ({
    x1: s.x1 * cos - s.y1 * sin,
    y1: s.x1 * sin + s.y1 * cos,
    x2: s.x2 * cos - s.y2 * sin,
    y2: s.x2 * sin + s.y2 * cos,
  });

  const ordered = chain(walls.map(turn));
  const corners = ordered.map((wall, i) => corner(ordered.at(i - 1)!, wall));
  const left = Math.min(...corners.map((c) => c.x));
  const top = Math.min(...corners.map((c) => c.y));
  const outline = corners.map((c) => ({ x: Math.round(c.x - left), y: Math.round(c.y - top) }));
  if (wallsCross(outline)) throw new IncompleteScan("The walls cross each other.");
  const doors = scan.doors.map(turn).map((d) => ({ x1: d.x1 - left, y1: d.y1 - top, x2: d.x2 - left, y2: d.y2 - top }));

  return {
    room: {
      outline,
      height: scan.height ?? DEFAULT_HEIGHT_MM,
      keepClear: doors.map((d, i) => doorSwing(d, i, outline)),
    },
    needsChecking: scan.walls.some((w) => !w.confident),
  };
}

export const roomCorners = ["top left", "top right", "bottom right", "bottom left"] as const;
/** The corner cut out of a rectangle to make an L-shape. */
export interface MissingCorner { corner: (typeof roomCorners)[number]; width: number; depth: number }

function outlineOf(w: number, d: number, missing?: MissingCorner): [x: number, y: number][] {
  if (!missing) return [[0, 0], [w, 0], [w, d], [0, d]];
  const { corner, width: mw, depth: md } = missing;
  switch (corner) {
    case "top left": return [[mw, 0], [w, 0], [w, d], [0, d], [0, md], [mw, md]];
    case "top right": return [[0, 0], [w - mw, 0], [w - mw, md], [w, md], [w, d], [0, d]];
    case "bottom right": return [[0, 0], [w, 0], [w, d - md], [w - mw, d - md], [w - mw, d], [0, d]];
    case "bottom left": return [[0, 0], [w, 0], [w, d], [mw, d], [mw, d - md], [0, d - md]];
  }
}

/** For phones that can't scan, and for anyone who would rather type. */
export function roomFromMeasurements(width: number, depth: number, missing?: MissingCorner): Room {
  return { outline: outlineOf(width, depth, missing).map(([x, y]) => ({ x, y })), height: DEFAULT_HEIGHT_MM, keepClear: [] };
}
