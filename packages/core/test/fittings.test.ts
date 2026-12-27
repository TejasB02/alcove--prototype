import { expect, it } from "vitest";
import { checkFit, freeSpot, products, roomOf, sampleHome } from "../src/index";

it("fits a kitchen and a bathroom without blocking a door", () => {
  for (const [id, kinds] of [["kitchen", ["units"]], ["bathroom", ["bath", "toilet", "basin"]]] as const) {
    const room = roomOf(sampleHome, id);
    expect(room.fittings!.map((f) => f.kind)).toEqual(kinds);
    for (const f of room.fittings!) expect(checkFit({ ...room, fittings: [] }, f, room.fittings!).fits).toBe(true);
  }
});

it("puts furniture clear of the kitchen units", () => {
  const room = roomOf(sampleHome, "kitchen");
  const chair = products.find((p) => p.id === "moss-chair")!;
  const spot = freeSpot(room, chair.size, [])!;
  const at = { ...room.fittings![0]!.placement, id: "chair", productId: chair.id };
  expect(checkFit(room, { placement: { ...at, ...spot }, size: chair.size }, []).fits).toBe(true);
  expect(checkFit(room, { placement: at, size: chair.size }, []).fits).toBe(false);
});

it("leaves other rooms empty", () => {
  expect(roomOf(sampleHome, "bedroom").fittings).toBeUndefined();
});
