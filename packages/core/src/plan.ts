import { IncompleteScan, roomFromScan, type Segment } from "./scan";
import type { Point, Room } from "./types";

/** Walls this close to level or upright on the page are taken to be exactly that. */
const STRAIGHTEN_DEGREES = 10;
const NARROWEST_DOOR_MM = 400;

/** Corners and doors marked on a floor plan image, in image pixels. */
export interface PlanTrace {
  corners: Point[];
  doors: Segment[];
  /** Real length of the wall that longestWall() returns. */
  longestWallMm: number;
}

const wallsOf = (corners: Point[]): Segment[] =>
  corners.map((c, i) => {
    const next = corners[(i + 1) % corners.length]!;
    return { x1: c.x, y1: c.y, x2: next.x, y2: next.y };
  });
const lengthOf = (s: Segment) => Math.hypot(s.x2 - s.x1, s.y2 - s.y1);

/** Tidies hand-placed corners, so walls that are nearly square become square. */
export function straighten(corners: Point[]): Point[] {
  const slope = Math.tan((STRAIGHTEN_DEGREES * Math.PI) / 180);
  // Corners joined by a level wall share a y; corners joined by an upright wall share an x.
  const groups = { x: corners.map((_, i) => i), y: corners.map((_, i) => i) };
  const join = (group: number[], a: number, b: number) => {
    const [from, to] = [group[a]!, group[b]!];
    group.forEach((g, i) => {
      if (g === from) group[i] = to;
    });
  };
  corners.forEach((c, i) => {
    const j = (i + 1) % corners.length;
    const [dx, dy] = [Math.abs(corners[j]!.x - c.x), Math.abs(corners[j]!.y - c.y)];
    if (dy <= dx * slope) join(groups.y, i, j);
    else if (dx <= dy * slope) join(groups.x, i, j);
  });
  const average = (axis: "x" | "y", i: number) => {
    const shared = corners.filter((_, k) => groups[axis][k] === groups[axis][i]);
    return shared.reduce((sum, c) => sum + c[axis], 0) / shared.length;
  };
  return corners.map((_, i) => ({ x: average("x", i), y: average("y", i) }));
}

export function longestWall(corners: Point[]): Segment {
  return wallsOf(corners).reduce((a, b) => (lengthOf(b) > lengthOf(a) ? b : a));
}

function nearestOn({ x1, y1, x2, y2 }: Segment, p: Point): Point {
  const [dx, dy] = [x2 - x1, y2 - y1];
  const along = ((p.x - x1) * dx + (p.y - y1) * dy) / (dx * dx + dy * dy || 1);
  const t = Math.max(0, Math.min(1, along));
  return { x: x1 + t * dx, y: y1 + t * dy };
}

/** Moves a door marked by its two ends onto the wall it is closest to. */
export function doorOnWall(a: Point, b: Point, corners: Point[]): Segment {
  const missBy = (wall: Segment) =>
    [a, b].reduce((sum, p) => {
      const q = nearestOn(wall, p);
      return sum + Math.hypot(p.x - q.x, p.y - q.y);
    }, 0);
  const wall = wallsOf(corners).reduce((best, w) => (missBy(w) < missBy(best) ? w : best));
  const [p, q] = [nearestOn(wall, a), nearestOn(wall, b)];
  return { x1: p.x, y1: p.y, x2: q.x, y2: q.y };
}

export function roomFromPlan({ corners, doors, longestWallMm }: PlanTrace): Room {
  if (corners.length < 3) throw new IncompleteScan("A room needs at least three corners.");
  const scale = longestWallMm / lengthOf(longestWall(corners));
  const toMm = (s: Segment): Segment => ({ x1: s.x1 * scale, y1: s.y1 * scale, x2: s.x2 * scale, y2: s.y2 * scale });
  const scaledDoors = doors.map(toMm);
  if (scaledDoors.some((d) => lengthOf(d) < NARROWEST_DOOR_MM)) {
    throw new IncompleteScan("One of the doors is too narrow.");
  }
  const { room } = roomFromScan({
    walls: wallsOf(corners).map((w) => ({ ...toMm(w), confident: false })),
    doors: scaledDoors,
    height: null,
  });
  // A tap is good enough to place a door, but not to judge what goes through it.
  return { ...room, keepClear: room.keepClear.map(({ doorWidth: _, ...area }) => area) };
}
