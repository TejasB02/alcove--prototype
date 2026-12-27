import type { Product, Room } from "./types";
import data from "../data/products.json";

export * from "./types";
export * from "./geometry";
export * from "./freeSpot";
export * from "./scan";
export * from "./plan";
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
