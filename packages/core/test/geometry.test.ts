import { describe, expect, it } from "vitest";
import { checkFit, footprint, sampleRoom, type Placement, type Room } from "../src";

const size = { width: 2000, depth: 900, height: 800 };
const at = (x: number, y: number, rotation = 0, id = "a"): Placement => ({ id, productId: "p", x, y, rotation });
const check = (placement: Placement, others: Placement[] = [], room: Room = sampleRoom) =>
  checkFit(room, { placement, size }, others.map((o) => ({ placement: o, size })));

describe("checkFit", () => {
  it("accepts a piece flush against the wall", () => {
    expect(check(at(1000, 450)).fits).toBe(true);
  });
  it("rejects a piece 1 cm through the wall", () => {
    expect(check(at(990, 450)).insideRoom).toBe(false);
  });
  it("detects collisions but allows touching pieces", () => {
    expect(check(at(1000, 450), [at(1000, 1000, 0, "b")]).collidesWith).toEqual(["b"]);
    expect(check(at(1000, 450), [at(1000, 1350, 0, "b")]).collidesWith).toEqual([]);
  });
  it("detects a blocked door", () => {
    expect(check(at(3000, 3100)).blocks).toEqual(["door"]);
  });
  it("handles rooms that are not rectangles", () => {
    const lShape: Room = {
      height: 2400,
      keepClear: [],
      outline: [[0, 0], [4000, 0], [4000, 1500], [1500, 1500], [1500, 4000], [0, 4000]].map(([x, y]) => ({ x: x!, y: y! })),
    };
    expect(check(at(3000, 450), [], lShape).fits).toBe(true);
    expect(check(at(3000, 2500), [], lShape).fits).toBe(false);
  });
});

it("swaps width and depth on a quarter turn", () => {
  const xs = footprint(at(0, 0, 90), size).map((p) => p.x);
  expect(Math.max(...xs) - Math.min(...xs)).toBe(900);
});
