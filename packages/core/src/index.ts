import type { Home, Product, Room } from "./types";
import data from "../data/products.json";

export * from "./types";
export * from "./geometry";
export * from "./freeSpot";
export * from "./scan";
export * from "./plan";
export * from "./floorplan";
export * from "./home";
export * from "./fittings";
export * from "./walk";
export * from "./doorway";
export * from "./measurements";
export * from "./brand";
export * from "./planSymbol";

export const products: Product[] = data;

export const sampleRoom: Room = {
  outline: [
    { x: 0, y: 0 },
    { x: 4200, y: 0 },
    { x: 4200, y: 3600 },
    { x: 0, y: 3600 },
  ],
  height: 2400,
  keepClear: [{ id: "door", x: 3300, y: 2700, width: 900, depth: 900, doorWidth: 762, door: { x1: 3370, y1: 3600, x2: 4132, y2: 3600 } }],
};

const box = (x0: number, y0: number, x1: number, y1: number) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];

/** The flat a new visitor starts in. Its living room is the sample room. */
export const sampleHome: Home = {
  height: sampleRoom.height,
  rooms: [
    { id: "living", name: "Living room", kind: "living", outline: sampleRoom.outline, measured: [
      ...sampleRoom.keepClear,
      { id: "archway", x: 3600, y: 700, width: 600, depth: 1700, door: { x1: 4200, y1: 700, x2: 4200, y2: 2400 } },
    ] },
    { id: "kitchen", name: "Kitchen", kind: "kitchen", outline: box(4320, 0, 7200, 3600) },
    { id: "hall", name: "Hall", kind: "hall", outline: box(0, 3720, 7200, 4920) },
    { id: "bedroom", name: "Bedroom", kind: "bedroom", outline: box(0, 5040, 3900, 8440) },
    { id: "bathroom", name: "Bathroom", kind: "bathroom", outline: box(4020, 5040, 7200, 7040) },
  ],
  openings: [
    { id: "living-window", kind: "window", x1: -125, y1: 850, x2: -125, y2: 2750, thickness: 250, rooms: ["living", null], swing: null },
    { id: "archway", kind: "opening", x1: 4260, y1: 700, x2: 4260, y2: 2400, thickness: 120, rooms: ["living", "kitchen"], swing: null },
    { id: "living-door", kind: "door", x1: 3370, y1: 3660, x2: 4132, y2: 3660, thickness: 120, rooms: ["living", "hall"], swing: { hinge: "end", into: "living" } },
    { id: "kitchen-window", kind: "window", x1: 5100, y1: -125, x2: 6500, y2: -125, thickness: 250, rooms: ["kitchen", null], swing: null },
    { id: "front-door", kind: "door", x1: 7325, y1: 3880, x2: 7325, y2: 4760, thickness: 250, rooms: ["hall", null], swing: { hinge: "start", into: "hall" } },
    { id: "bedroom-door", kind: "door", x1: 2900, y1: 4980, x2: 3662, y2: 4980, thickness: 120, rooms: ["hall", "bedroom"], swing: { hinge: "end", into: "bedroom" } },
    { id: "bedroom-window", kind: "window", x1: 1000, y1: 8565, x2: 2900, y2: 8565, thickness: 250, rooms: ["bedroom", null], swing: null },
    { id: "bathroom-door", kind: "door", x1: 4300, y1: 4980, x2: 5062, y2: 4980, thickness: 120, rooms: ["hall", "bathroom"], swing: { hinge: "start", into: "bathroom" } },
    { id: "bathroom-window", kind: "window", x1: 7325, y1: 5700, x2: 7325, y2: 6500, thickness: 250, rooms: ["bathroom", null], swing: null },
  ],
};
