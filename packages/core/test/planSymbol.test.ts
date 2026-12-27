import { expect, it } from "vitest";
import { describeFit, products, seatOf } from "../src";

it("every seat stays inside its piece", () => {
  for (const product of products.filter((p) => p.category !== "table")) {
    const seat = seatOf(product)!;
    expect(seat.width).toBeGreaterThan(0);
    expect(seat.x + seat.width).toBeLessThan(product.size.width);
    expect(seat.y + seat.depth).toBe(product.size.depth);
  }
});

it("furniture without a seat has no seat drawn", () => {
  expect(seatOf({ ...products[0]!, category: "table" })).toBeNull();
});

it("says why a piece doesn't fit", () => {
  const good = { fits: true, insideRoom: true, collidesWith: [], blocks: [] };
  expect(describeFit(good)).toBe("Fits the room");
  expect(describeFit({ ...good, fits: false, insideRoom: false })).toBe("Goes outside the room");
  expect(describeFit({ ...good, fits: false, collidesWith: ["a"] })).toBe("Overlaps something else");
  expect(describeFit({ ...good, fits: false, blocks: ["door"] })).toBe("Blocks the door");
});
