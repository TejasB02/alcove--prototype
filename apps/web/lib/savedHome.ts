import { products, type Home, type Placement, type Point } from "@alcove/core";
import { toSave, useRoom, type SavedHome } from "@alcove/core/store";

/** Change the number if SavedHome changes shape, so old saves are ignored instead of breaking the page. */
const KEY = "alcove-home-1";

const isPoint = (p: Partial<Point>) => Number.isFinite(p.x) && Number.isFinite(p.y);
const isSold = (p: Placement) => products.some((product) => product.id === p.productId);

const isUsable = ({ rooms, openings }: Home) =>
  rooms.length > 0 && rooms.every((r) => r.outline.length >= 3 && r.outline.every(isPoint)) && openings.every((o) => [o.x1, o.y1, o.x2, o.y2].every(Number.isFinite));

function load(): SavedHome | null {
  try {
    const saved: SavedHome | null = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (!saved || !isUsable(saved.home)) return null;
    const layouts = Object.entries(saved.layouts).map(([id, layout]) => [id, { ...layout, placements: layout.placements.filter((p) => isPoint(p) && isSold(p)) }]);
    return { ...saved, layouts: Object.fromEntries(layouts) };
  } catch {
    return null; // Nothing usable was saved, or the browser blocks storage.
  }
}

/** Brings back the last home, then saves every change to it on this device. Returns a function that stops saving. */
export function keepHomeSaved(): () => void {
  const saved = load();
  if (saved) useRoom.getState().restore(saved);
  return useRoom.subscribe((state) => {
    try {
      localStorage.setItem(KEY, JSON.stringify(toSave(state)));
    } catch {
      // Private browsing or full storage: the home still works until the page closes.
    }
  });
}
