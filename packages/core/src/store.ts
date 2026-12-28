import { create } from "zustand";
import {
  checkDoorway, checkFit, freeSpot, homeFromRoom, products, roomIn, roomOf, sampleHome,
  type DoorwayCheck, type FitResult, type Home, type Placement, type Product, type Room, type RoomKind,
} from "./index";

const byId = new Map(products.map((p) => [p.id, p]));
// The time keeps new ids different from those in a room saved earlier.
let nextId = Date.now();

export function productOf(placement: Placement): Product {
  const product = byId.get(placement.productId);
  if (!product) throw new Error(`Unknown product: ${placement.productId}`);
  return product;
}

/** Decoration for the 3D view. The web app decides which names exist. */
export interface Finish { walls: string; floor: string }

/** What the shopper has done with one room. */
export interface RoomLayout { placements: Placement[]; finish: Finish }

/** Everything needed to bring a shopper's home back later. */
export interface SavedHome {
  home: Home;
  activeRoom: string;
  layouts: Record<string, RoomLayout>;
  /** False while the shopper is still looking at the sample home. */
  isOwnRoom: boolean;
  /** Narrowest doorway or hallway on the way in, if the shopper has measured it. */
  accessWidth: number | null;
}

/** `room`, `placements` and `finish` are always those of the active room, so most code only ever sees one room. */
export interface RoomState extends SavedHome, RoomLayout {
  room: Room;
  setAccessWidth: (width: number | null) => void;
  /** Starts again in a different room. */
  setRoom: (room: Room) => void;
  /** Starts again in a different home, in its main room unless told otherwise. */
  setHome: (home: Home, activeRoom?: string) => void;
  enterRoom: (id: string) => void;
  restore: (saved: SavedHome) => void;
  setFinish: (finish: Partial<Finish>) => void;
  /** Puts the piece in the first free spot, or in the middle if there is none. */
  add: (productId: string) => void;
  move: (id: string, x: number, y: number) => void;
  rotate: (id: string) => void;
  remove: (id: string) => void;
}

const plainFinishes: Partial<Record<RoomKind, Finish>> = {
  bedroom: { walls: "plaster", floor: "wool" },
  kitchen: { walls: "chalk", floor: "limestone" },
  utility: { walls: "chalk", floor: "limestone" },
  bathroom: { walls: "chalk", floor: "chequer" },
  hall: { walls: "stone", floor: "chequer" },
  study: { walls: "sage", floor: "walnut" },
};
const finishFor = (kind: RoomKind): Finish => plainFinishes[kind] ?? { walls: "stone", floor: "oak" };

type Layouts = Pick<RoomState, "home" | "activeRoom" | "layouts" | "placements" | "finish">;

/** The furniture and finish of any room, whether or not the shopper is in it. */
export function layoutOf({ home, activeRoom, layouts, placements, finish }: Layouts, id: string): RoomLayout {
  return id === activeRoom ? { placements, finish } : (layouts[id] ?? { placements: [], finish: finishFor(roomIn(home, id).kind) });
}

export const toSave = (s: RoomState): SavedHome => ({
  home: s.home,
  activeRoom: s.activeRoom,
  layouts: { ...s.layouts, [s.activeRoom]: { placements: s.placements, finish: s.finish } },
  isOwnRoom: s.isOwnRoom,
  accessWidth: s.accessWidth,
});

function mainRoom({ rooms }: Home): string {
  const area = ({ outline }: Home["rooms"][number]) => {
    const { width, depth } = extent({ outline });
    return width * depth;
  };
  const best = [...rooms].sort((a, b) => Number(b.kind === "living") - Number(a.kind === "living") || area(b) - area(a));
  return best[0]!.id;
}

/** One store drives every view of the room, on the web and on phones, so they can't disagree. */
export const useRoom = create<RoomState>((set) => {
  const update = (id: string, change: (p: Placement) => Partial<Placement>) =>
    set((s) => ({ placements: s.placements.map((p) => (p.id === id ? { ...p, ...change(p) } : p)) }));
  const start = (home: Home, activeRoom: string, layouts: Record<string, RoomLayout>) => {
    const id = roomIn(home, activeRoom).id;
    return { home, activeRoom: id, layouts, room: roomOf(home, id), ...layoutOf({ home, activeRoom: "", layouts, placements: [], finish: finishFor("other") }, id) };
  };
  return {
    ...start(sampleHome, "living", {
      living: { placements: [{ id: "first", productId: "ada-sofa", x: 1500, y: 450, rotation: 0 }], finish: { walls: "claret", floor: "herringbone" } },
    }),
    isOwnRoom: false,
    accessWidth: null,
    setAccessWidth: (accessWidth) => set({ accessWidth }),
    setRoom: (room) => set({ ...start(homeFromRoom(room), "room", {}), isOwnRoom: true }),
    setHome: (home, activeRoom) => set({ ...start(home, activeRoom ?? mainRoom(home), {}), isOwnRoom: true }),
    enterRoom: (id) => set((s) => (id === s.activeRoom ? s : start(s.home, id, toSave(s).layouts))),
    restore: ({ home, activeRoom, layouts, isOwnRoom, accessWidth }) => set({ ...start(home, activeRoom, layouts), isOwnRoom, accessWidth }),
    setFinish: (finish) => set((s) => ({ finish: { ...s.finish, ...finish } })),
    add: (productId) =>
      set((s) => {
        const product = byId.get(productId);
        if (!product) return s;
        const { width, depth } = extent(s.room);
        const others = s.placements.map((p) => ({ placement: p, size: productOf(p).size }));
        const spot = freeSpot(s.room, product.size, others) ?? { x: Math.round(width / 2), y: Math.round(depth / 2), rotation: 0 };
        return { placements: [...s.placements, { id: `placed-${nextId++}`, productId, ...spot }] };
      }),
    move: (id, x, y) => update(id, () => ({ x: Math.round(x), y: Math.round(y) })),
    rotate: (id) => update(id, (p) => ({ rotation: (p.rotation + 90) % 360 })),
    remove: (id) => set((s) => ({ placements: s.placements.filter((p) => p.id !== id) })),
  };
});

export function extent({ outline }: Pick<Room, "outline">): { width: number; depth: number } {
  const span = (values: number[]) => Math.max(...values) - Math.min(...values);
  return { width: span(outline.map((p) => p.x)), depth: span(outline.map((p) => p.y)) };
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

/** The furnished flat a new visitor starts in. */
export const sampleSaved = (): SavedHome => toSave(useRoom.getInitialState());
