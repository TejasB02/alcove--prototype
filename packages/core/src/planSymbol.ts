import type { Product } from "./types";

export const ARM_MM = 150;
export const BACK_MM = 190;

export interface Seat { x: number; y: number; width: number; depth: number }

/** True when a label drawn on the piece would read upside down. */
export const labelNeedsFlip = (rotation: number) => rotation > 90 && rotation <= 270;

/** Where the seat goes when a sofa or armchair is drawn from above, back at the top. Null for other furniture. */
export function seatOf({ category, size }: Product): Seat | null {
  if (category !== "sofa" && category !== "armchair") return null;
  return { x: ARM_MM, y: BACK_MM, width: size.width - 2 * ARM_MM, depth: size.depth - BACK_MM };
}
