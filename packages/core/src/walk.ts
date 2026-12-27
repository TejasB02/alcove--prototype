import { EndType, FillRule, inflatePaths, JoinType, pointInPolygon, PointInPolygonResult, union } from "clipper2-ts";
import { openingArea, signedArea } from "./home";
import type { Home, HomeRoom, Point } from "./types";

/** How close a person's middle can get to a wall. */
const SHOULDER_MM = 280;
const STEP_MM = 100;

export interface WalkMap {
  canStand: (p: Point) => boolean;
  /** Corners to walk between to reach the closest standing spot to `to`. Empty when there's no way. */
  pathTo: (from: Point, to: Point) => Point[];
  /** A corner of the room to see most of it from, and the way to face. */
  viewpoint: (room: HomeRoom) => { at: Point; facing: Point } | null;
}

/** Works out where someone can walk: every room, through every door and archway, and round the furniture. */
export function walkMap(home: Home, furniture: Point[][] = []): WalkMap {
  const rooms = home.rooms.map((r) => (signedArea(r.outline) < 0 ? [...r.outline].reverse() : r.outline));
  const doorways = home.openings
    .filter((o) => o.kind !== "window" && o.rooms[1] !== null)
    .map((o) => openingArea(o, SHOULDER_MM + 60, Math.min(SHOULDER_MM, Math.hypot(o.x2 - o.x1, o.y2 - o.y1) / 2 - 60)))
    .map((area) => (signedArea(area) < 0 ? area.reverse() : area));
  const floor = union([...inflatePaths(rooms, -SHOULDER_MM, JoinType.Miter, EndType.Polygon), ...doorways], FillRule.NonZero);
  const inside = (p: Point, path: Point[]) => pointInPolygon({ x: Math.round(p.x), y: Math.round(p.y) }, path) !== PointInPolygonResult.IsOutside;
  const onFloor = (p: Point) => floor.reduce((count, path) => count + (inside(p, path) ? 1 : 0), 0) % 2 === 1;
  const canStand = (p: Point) => onFloor(p) && !furniture.some((shape) => inside(p, shape));

  const all = rooms.flat();
  const [left, top] = [Math.min(...all.map((p) => p.x)), Math.min(...all.map((p) => p.y))];
  const columns = Math.ceil((Math.max(...all.map((p) => p.x)) - left) / STEP_MM) + 1;
  const lines = Math.ceil((Math.max(...all.map((p) => p.y)) - top) / STEP_MM) + 1;
  const pointOf = (i: number): Point => ({ x: left + (i % columns) * STEP_MM, y: top + Math.floor(i / columns) * STEP_MM });
  const free = Array.from({ length: columns * lines }, (_, i) => canStand(pointOf(i)));

  const nearest = (p: Point, allowed: (i: number) => boolean) => {
    let [best, distance] = [-1, Infinity];
    free.forEach((ok, i) => {
      if (!ok || !allowed(i)) return;
      const q = pointOf(i);
      const d = (q.x - p.x) ** 2 + (q.y - p.y) ** 2;
      if (d < distance) [best, distance] = [i, d];
    });
    return best;
  };
  const clearLine = (a: Point, b: Point) => {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 50);
    for (let i = 1; i < steps; i++) if (!canStand({ x: a.x + ((b.x - a.x) * i) / steps, y: a.y + ((b.y - a.y) * i) / steps })) return false;
    return true;
  };

  function pathTo(from: Point, to: Point): Point[] {
    const start = nearest(from, () => true);
    if (start < 0) return [];
    // Spreads out from the start one step at a time, remembering the way back.
    const cameFrom = new Int32Array(free.length).fill(-1);
    cameFrom[start] = start;
    const queue = [start];
    for (let head = 0; head < queue.length; head++) {
      const i = queue[head]!;
      const x = i % columns;
      const spread = (j: number, open: boolean) => {
        if (!open || !free[j] || cameFrom[j] !== -1) return;
        cameFrom[j] = i;
        queue.push(j);
      };
      spread(i + 1, x < columns - 1);
      spread(i - 1, x > 0);
      spread(i + columns, true);
      spread(i - columns, true);
    }
    const end = nearest(to, (i) => cameFrom[i] !== -1);
    const back = [canStand(to) && Math.hypot(pointOf(end).x - to.x, pointOf(end).y - to.y) < STEP_MM ? to : pointOf(end)];
    for (let i = end; i !== start; i = cameFrom[i]!) back.push(pointOf(cameFrom[i]!));
    const steps = [from, ...back.reverse()];
    // Cuts the corners that don't need going round.
    const path: Point[] = [];
    for (let i = 0; i < steps.length - 1; ) {
      let next = steps.length - 1;
      while (next > i + 1 && !clearLine(steps[i]!, steps[next]!)) next--;
      path.push(steps[next]!);
      i = next;
    }
    return path;
  }

  function viewpoint(room: HomeRoom) {
    const [xs, ys] = [room.outline.map((p) => p.x), room.outline.map((p) => p.y)];
    const middle = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
    let best: { at: Point; score: number } | null = null;
    const windows = home.openings.filter((o) => o.kind === "window" && o.rooms.includes(room.id)).map((o) => ({ x: (o.x1 + o.x2) / 2, y: (o.y1 + o.y2) / 2 }));
    free.forEach((ok, i) => {
      const at = pointOf(i);
      if (!ok || !inside(at, room.outline)) return;
      // Far back, and facing the light where there is some.
      const light = windows.reduce((sum, w) => sum + Math.hypot(w.x - at.x, w.y - at.y), 0) / (windows.length || 1);
      // Not with a shoulder to the wall, if there's space.
      const hasSpace = [i - 3, i + 3, i - 3 * columns, i + 3 * columns].every((j) => free[j]);
      const score = Math.hypot(at.x - middle.x, at.y - middle.y) + 0.35 * light + (hasSpace ? 700 : 0);
      if (!best || score > best.score) best = { at, score };
    });
    return best && { at: (best as { at: Point }).at, facing: middle };
  }

  return { canStand, pathTo, viewpoint };
}
