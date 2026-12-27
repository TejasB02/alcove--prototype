import { checkFit, type PlacedPiece } from "./geometry";
import type { Fitting, FittingKind, HomeRoom, Room, Size } from "./types";

const SIZES: Record<Exclude<FittingKind, "units">, Size> = {
  bath: { width: 1700, depth: 720, height: 560 },
  shower: { width: 900, depth: 900, height: 2000 },
  toilet: { width: 380, depth: 660, height: 800 },
  basin: { width: 560, depth: 450, height: 860 },
};
const UNIT = 600;
const LONGEST_RUN = 4200;
const STEP_MM = 50;

/**
 * A likely kitchen run or bathroom suite, against the walls and clear of the doors. A plan's own symbols vary too much
 * to copy, so this shows how the room is used, not exactly what is there.
 */
export function fittingsFor({ kind }: HomeRoom, room: Room): Fitting[] {
  const placed: Fitting[] = [];
  const { outline } = room;
  const area = outline.reduce((sum, p, i) => {
    const q = outline[(i + 1) % outline.length]!;
    return sum + (p.x * q.y - q.x * p.y) / 2;
  }, 0);
  const corners = area < 0 ? [...outline].reverse() : outline;
  const walls = corners
    .map((from, i) => {
      const to = corners[(i + 1) % corners.length]!;
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      return { from, length, ux: (to.x - from.x) / length, uy: (to.y - from.y) / length };
    })
    .sort((a, b) => b.length - a.length);

  /** Puts something on the longest wall it fits, starting from the corner. */
  function place(fitting: FittingKind, size: Size): boolean {
    for (const { from, length, ux, uy } of walls) {
      for (let along = size.width / 2; along <= length - size.width / 2; along += STEP_MM) {
        const piece: PlacedPiece = {
          placement: {
            id: `fitting-${placed.length}`,
            productId: fitting,
            x: Math.round(from.x + ux * along - (uy * size.depth) / 2),
            y: Math.round(from.y + uy * along + (ux * size.depth) / 2),
            rotation: (Math.round((Math.atan2(uy, ux) * 180) / Math.PI) + 360) % 360,
          },
          size,
        };
        if (!checkFit(room, piece, placed).fits) continue;
        placed.push({ ...piece, kind: fitting });
        return true;
      }
    }
    return false;
  }

  if (kind === "kitchen") {
    for (let width = LONGEST_RUN; width >= 2 * UNIT; width -= UNIT) if (place("units", { width, depth: UNIT, height: 910 })) break;
  }
  if (kind === "bathroom") {
    // Cloakrooms only have space for a toilet and a basin.
    if (Math.abs(area) > 2_600_000 && !place("bath", SIZES.bath)) place("shower", SIZES.shower);
    place("toilet", SIZES.toilet);
    place("basin", SIZES.basin);
  }
  return placed;
}
