import { create } from "zustand";
import { checkDoorway, checkFit, products, sampleRoom, type DoorwayCheck, type FitResult, type Placement, type Product, type Room } from "./index";

const byId = new Map(products.map((p) => [p.id, p]));
let nextId = 1;

export function productOf(placement: Placement): Product {
  const product = byId.get(placement.productId);
  if (!product) throw new Error(`Unknown product: ${placement.productId}`);
  return product;
}

export interface RoomState {
  room: Room;
  placements: Placement[];
  /** Narrowest doorway or hallway on the way in, if the shopper has measured it. */
  accessWidth: number | null;
  setAccessWidth: (width: number | null) => void;
  /** Starts again in a different room. */
  setRoom: (room: Room) => void;
  add: (productId: string) => void;
  move: (id: string, x: number, y: number) => void;
  rotate: (id: string) => void;
  remove: (id: string) => void;
  replaceAll: (placements: Placement[]) => void;
}

/** One store drives every view of the room, on the web and on phones, so they can't disagree. */
export const useRoom = create<RoomState>((set) => {
  const update = (id: string, change: (p: Placement) => Partial<Placement>) =>
    set((s) => ({ placements: s.placements.map((p) => (p.id === id ? { ...p, ...change(p) } : p)) }));
  return {
    room: sampleRoom,
    placements: [{ id: "first", productId: "ada-sofa", x: 1500, y: 450, rotation: 0 }],
    accessWidth: null,
    setAccessWidth: (accessWidth) => set({ accessWidth }),
    setRoom: (room) => set({ room, placements: [] }),
    add: (productId) =>
      set((s) => {
        const { width, depth } = extent(s.room);
        const placement = { id: `placed-${nextId++}`, productId, x: Math.round(width / 2), y: Math.round(depth / 2), rotation: 0 };
        return { placements: [...s.placements, placement] };
      }),
    move: (id, x, y) => update(id, () => ({ x: Math.round(x), y: Math.round(y) })),
    rotate: (id) => update(id, (p) => ({ rotation: (p.rotation + 90) % 360 })),
    remove: (id) => set((s) => ({ placements: s.placements.filter((p) => p.id !== id) })),
    replaceAll: (placements) => set({ placements }),
  };
});

export function extent(room: Room): { width: number; depth: number } {
  return {
    width: Math.max(...room.outline.map((p) => p.x)),
    depth: Math.max(...room.outline.map((p) => p.y)),
  };
}

export function fitOf(room: Room, placement: Placement, all: Placement[]): FitResult {
  const piece = (p: Placement) => ({ placement: p, size: productOf(p).size });
  return checkFit(room, piece(placement), all.map(piece));
}

/** One delivery check for each different product in the room, worst news first. */
export function doorwayChecks(placements: Placement[], room: Room, accessWidth: number | null): DoorwayCheck[] {
  const placed = new Map(placements.map((p) => [p.productId, productOf(p)]));
  return [...placed.values()]
    .map((product) => checkDoorway(product, room, accessWidth))
    .filter((check) => check !== null)
    .sort((a, b) => a.spare - b.spare);
}
