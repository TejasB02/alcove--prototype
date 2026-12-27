export const roomCm = { min: 100, max: 2000 };
/** The cut-out of an L-shaped room. */
export const cutOutCm = { min: 10, max: 2000 };
export const doorwayCm = { min: 40, max: 300 };

/** Reads a typed length in centimetres. Returns millimetres, or null if it isn't believable. */
export function parseCm(text: string, { min, max }: { min: number; max: number }): number | null {
  const cm = Number(text.trim().replace(",", "."));
  return cm >= min && cm <= max ? Math.round(cm * 10) : null;
}
