import type { Product, Room } from "./types";

/** Standard UK internal door height. */
const DOOR_HEIGHT_MM = 1981;
/** Room for hands and wrapping. Anything closer than this needs measuring again. */
const COMFORTABLE_MM = 30;

export interface DoorwayCheck {
  productId: string;
  verdict: "fits" | "tight" | "too-big";
  /** Gap left over in millimetres; negative when the piece is too big. */
  spare: number;
  message: string;
}

/** The typed width wins, because it covers the whole way in. Otherwise use the room's widest measured door. */
export function doorwayWidth(room: Room, accessWidth: number | null): number | null {
  if (accessWidth !== null) return accessWidth;
  const doors = room.keepClear.map((k) => k.doorWidth ?? 0);
  return Math.max(0, ...doors) || null;
}

/**
 * Carries the piece through end-on, so its two smallest sides must clear the doorway.
 * Treats it as a solid box, and doesn't model turning a corner in a hall or on the stairs.
 * Returns null when no doorway has been measured.
 */
export function checkDoorway(product: Product, room: Room, accessWidth: number | null): DoorwayCheck | null {
  const doorway = doorwayWidth(room, accessWidth);
  if (doorway === null) return null;
  const { width, depth, height } = product.packed ?? product.size;
  const [smallest, middle] = [width, depth, height].sort((a, b) => a - b) as [number, number, number];
  const spare = Math.min(doorway - smallest, DOOR_HEIGHT_MM - middle);
  const cm = (mm: number) => `${Math.round(mm / 10)} cm`;
  const door = `doorway of ${cm(doorway)}`;

  if (spare < 0) {
    return {
      productId: product.id,
      verdict: "too-big",
      spare,
      message: `${product.name} is too big for a ${door} (${cm(smallest)} at its slimmest). Ask the maker if it comes apart.`,
    };
  }
  if (spare < COMFORTABLE_MM) {
    return {
      productId: product.id,
      verdict: "tight",
      spare,
      message: `${product.name} is very tight through a ${door}. Measure both again before you buy.`,
    };
  }
  return {
    productId: product.id,
    verdict: "fits",
    spare,
    message: `${product.name} should go through a ${door}, with ${cm(spare)} to spare.`,
  };
}
