import { areaPaths, difference, FillRule, intersect } from "clipper2-ts";
import type { KeepClear, Placement, Point, Room, Size } from "./types";

/** Overlaps smaller than this (1 cm²) are rounding, not collisions. */
const TOLERANCE_MM2 = 100;

export interface PlacedPiece { placement: Placement; size: Size }

export interface FitResult {
  fits: boolean;
  insideRoom: boolean;
  collidesWith: string[];
  blocks: string[];
}

export function footprint({ x, y, rotation }: Placement, { width, depth }: Size): Point[] {
  const angle = (rotation * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const corners: [number, number][] = [
    [-width / 2, -depth / 2],
    [width / 2, -depth / 2],
    [width / 2, depth / 2],
    [-width / 2, depth / 2],
  ];
  return corners.map(([cx, cy]) => ({
    x: Math.round(x + cx * cos - cy * sin),
    y: Math.round(y + cx * sin + cy * cos),
  }));
}

function keepClearPath({ x, y, width, depth }: KeepClear): Point[] {
  return [
    { x, y },
    { x: x + width, y },
    { x: x + width, y: y + depth },
    { x, y: y + depth },
  ];
}

function overlaps(a: Point[], b: Point[]): boolean {
  return Math.abs(areaPaths(intersect([a], [b], FillRule.NonZero))) > TOLERANCE_MM2;
}

export function checkFit(room: Room, piece: PlacedPiece, others: PlacedPiece[]): FitResult {
  const shape = footprint(piece.placement, piece.size);
  const outside = Math.abs(areaPaths(difference([shape], [room.outline], FillRule.NonZero)));
  const insideRoom = outside <= TOLERANCE_MM2 && piece.size.height <= room.height;
  const collidesWith = [...others, ...(room.fittings ?? [])]
    .filter((o) => o.placement.id !== piece.placement.id)
    .filter((o) => overlaps(shape, footprint(o.placement, o.size)))
    .map((o) => o.placement.id);
  const blocks = room.keepClear.filter((k) => overlaps(shape, keepClearPath(k))).map((k) => k.id);
  return {
    fits: insideRoom && collidesWith.length === 0 && blocks.length === 0,
    insideRoom,
    collidesWith,
    blocks,
  };
}

/** What to tell the shopper about a piece's place in the room. */
export function describeFit({ fits, insideRoom, collidesWith }: FitResult): string {
  if (fits) return "Fits the room";
  if (!insideRoom) return "Goes outside the room";
  return collidesWith.length > 0 ? "Overlaps something else" : "Blocks the door";
}
