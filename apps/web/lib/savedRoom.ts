import { products, type Placement, type Point } from "@alcove/core";
import { useRoom, type SavedRoom } from "@alcove/core/store";

/** Change the number if SavedRoom changes shape, so old saves are ignored instead of breaking the page. */
const KEY = "alcove-room-1";

const isPoint = (p: Partial<Point>) => Number.isFinite(p.x) && Number.isFinite(p.y);
const isSold = (p: Placement) => products.some((product) => product.id === p.productId);

function load(): SavedRoom | null {
  try {
    const saved: SavedRoom | null = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (!saved || saved.room.outline.length < 3 || !saved.room.outline.every(isPoint)) return null;
    return { ...saved, placements: saved.placements.filter((p) => isPoint(p) && isSold(p)) };
  } catch {
    return null; // Nothing usable was saved, or the browser blocks storage.
  }
}

/** Brings back the last room, then saves every change to it on this device. Returns a function that stops saving. */
export function keepRoomSaved(): () => void {
  const saved = load();
  if (saved) useRoom.getState().restore(saved);
  return useRoom.subscribe(({ room, isOwnRoom, placements, accessWidth, finish }) => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ room, isOwnRoom, placements, accessWidth, finish } satisfies SavedRoom));
    } catch {
      // Private browsing or full storage: the room still works until the page closes.
    }
  });
}
