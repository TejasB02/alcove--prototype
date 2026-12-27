import { describe, expect, it } from "vitest";
import { checkDoorway, roomFromMeasurements, sampleRoom, type Product, type Size } from "../src";
import { doorwayChecks } from "../src/store";

const piece = (size: Size, packed?: Size): Product => ({ id: "p", name: "Sofa", category: "sofa", pricePence: 1, size, packed, hasModel: false });
const sofa: Size = { width: 2100, depth: 900, height: 820 };
const noDoors = roomFromMeasurements(4000, 3000);
const verdict = (product: Product, doorway: number) => checkDoorway(product, noDoors, doorway)?.verdict;

describe("checkDoorway", () => {
  it("judges the slimmest side, whichever way the piece is measured", () => {
    expect(verdict(piece(sofa), 850)).toBe("fits");
    expect(verdict(piece(sofa), 849)).toBe("tight");
    expect(verdict(piece(sofa), 820)).toBe("tight");
    expect(verdict(piece(sofa), 819)).toBe("too-big");
    expect(verdict(piece({ width: 820, depth: 2100, height: 900 }), 819)).toBe("too-big");
  });
  it("uses the packed size when there is one", () => {
    expect(verdict(piece(sofa, { ...sofa, height: 680 }), 762)).toBe("fits");
  });
  it("rejects a piece whose middle side is taller than the door", () => {
    expect(verdict(piece({ width: 2100, depth: 2050, height: 300 }), 762)).toBe("too-big");
  });
  it("prefers the typed width, falls back to a measured door, and otherwise says nothing", () => {
    expect(checkDoorway(piece(sofa), sampleRoom, 900)?.verdict).toBe("fits");
    expect(checkDoorway(piece(sofa), sampleRoom, null)?.verdict).toBe("too-big");
    expect(checkDoorway(piece(sofa), noDoors, null)).toBeNull();
  });
});

it("lists each product once, worst first", () => {
  const at = (id: string, productId: string) => ({ id, productId, x: 0, y: 0, rotation: 0 });
  const checks = doorwayChecks([at("1", "ada-sofa"), at("2", "wren-chair"), at("3", "ada-sofa")], sampleRoom, null);
  expect(checks.map((c) => [c.productId, c.verdict])).toEqual([["wren-chair", "too-big"], ["ada-sofa", "fits"]]);
});
