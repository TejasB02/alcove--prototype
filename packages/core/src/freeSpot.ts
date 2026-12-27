import { checkFit, type PlacedPiece } from "./geometry";
import type { Placement, Room, Size } from "./types";

const STEP_MM = 100;

type Spot = Pick<Placement, "x" | "y" | "rotation">;

/** 0, 1, -1, 2, -2 and so on, so a search starts in the middle and works outwards. */
function* outwards(limit: number) {
  yield 0;
  for (let i = 1; i <= limit; i++) {
    yield i;
    yield -i;
  }
}

/**
 * Places to stand with the back to a straight wall, longest wall first. Walls at the top and left of the plan count
 * double, because the 3D view opens facing them. Rotation 0 has the back at the top of the plan.
 */
function* againstWalls({ outline }: Room, { depth }: Size): Generator<Spot> {
  const next = (i: number) => outline[(i + 1) % outline.length]!;
  const clockwise = outline.reduce((sum, p, i) => sum + p.x * next(i).y - next(i).x * p.y, 0) > 0;
  const walls = outline
    .map((p, i) => (clockwise ? { from: p, to: next(i) } : { from: next(i), to: p }))
    .map(({ from, to }) => ({ from, to, length: Math.hypot(to.x - from.x, to.y - from.y), facesViewer: to.x > from.x || to.y < from.y }))
    .filter(({ from, to }) => from.x === to.x || from.y === to.y)
    .sort((a, b) => b.length * (b.facesViewer ? 2 : 1) - a.length * (a.facesViewer ? 2 : 1));
  for (const { from, to, length } of walls) {
    const along = { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
    const inwards = { x: -along.y, y: along.x };
    const rotation = (Math.round((Math.atan2(along.y, along.x) * 180) / Math.PI) + 360) % 360;
    for (const i of outwards(Math.floor(length / 2 / STEP_MM))) {
      const distance = length / 2 + i * STEP_MM;
      yield {
        x: Math.round(from.x + along.x * distance + (inwards.x * depth) / 2),
        y: Math.round(from.y + along.y * distance + (inwards.y * depth) / 2),
        rotation,
      };
    }
  }
}

function* acrossFloor({ outline }: Room): Generator<Spot> {
  const [right, bottom] = [Math.max(...outline.map((p) => p.x)), Math.max(...outline.map((p) => p.y))];
  for (const rotation of [0, 90]) {
    for (let y = STEP_MM; y < bottom; y += STEP_MM) {
      for (let x = STEP_MM; x < right; x += STEP_MM) yield { x, y, rotation };
    }
  }
}

/** Somewhere a new piece fits: against a wall if possible, then anywhere. Null when the room is too full. */
export function freeSpot(room: Room, size: Size, others: PlacedPiece[]): Spot | null {
  const fits = (spot: Spot) => checkFit(room, { placement: { id: "", productId: "", ...spot }, size }, others).fits;
  for (const spot of againstWalls(room, size)) if (fits(spot)) return spot;
  for (const spot of acrossFloor(room)) if (fits(spot)) return spot;
  return null;
}
