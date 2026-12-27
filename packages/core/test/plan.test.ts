import { describe, expect, it } from "vitest";
import { doorOnWall, IncompleteScan, longestWall, parseCm, roomCm, roomFromPlan, straighten, type Point } from "../src";

const p = (x: number, y: number): Point => ({ x, y });
/** A 5 m by 3.8 m L-shape drawn at 100 pixels per metre, tapped a few pixels out. */
const wobbly = [p(102, 97), p(598, 103), p(603, 281), p(299, 278), p(302, 482), p(98, 477)];

describe("tracing a floor plan", () => {
  it("squares up wobbly corners", () => {
    const tidy = straighten(wobbly);
    tidy.forEach((c, i) => {
      const next = tidy[(i + 1) % tidy.length]!;
      expect(Math.min(Math.abs(c.x - next.x), Math.abs(c.y - next.y))).toBeCloseTo(0);
    });
  });

  it("leaves a real diagonal wall alone", () => {
    const bay = [p(0, 0), p(400, 0), p(500, 100), p(500, 400), p(0, 400)];
    expect(straighten(bay)).toEqual(bay);
  });

  it("scales the room from one wall and keeps it the same way up", () => {
    const corners = straighten(wobbly);
    const { outline } = roomFromPlan({ corners, doors: [], longestWallMm: 5000 });
    expect(Math.max(...outline.map((c) => c.x))).toBe(5000);
    expect(Math.abs(Math.max(...outline.map((c) => c.y)) - 3800)).toBeLessThan(30);
    expect(outline).toHaveLength(6);
  });

  it("keeps a tall room tall", () => {
    const { outline } = roomFromPlan({ corners: [p(0, 0), p(200, 0), p(200, 500), p(0, 500)], doors: [], longestWallMm: 5000 });
    expect(Math.max(...outline.map((c) => c.x))).toBe(2000);
    expect(Math.max(...outline.map((c) => c.y))).toBe(5000);
  });

  it("puts a door on its wall, inside the room, without trusting its width", () => {
    const corners = straighten(wobbly);
    const door = doorOnWall(p(150, 488), p(235, 470), corners);
    expect(door.y1).toBeCloseTo(door.y2);
    const [area] = roomFromPlan({ corners, doors: [door], longestWallMm: 5000 }).keepClear;
    expect(area!.y + area!.depth).toBeLessThanOrEqual(3830);
    expect(area!.y).toBeGreaterThan(2500);
    expect(area).not.toHaveProperty("doorWidth");
  });

  it("explains traces it can't use", () => {
    const square = [p(0, 0), p(400, 0), p(400, 400), p(0, 400)];
    const trace = { corners: square, doors: [], longestWallMm: 4000 };
    expect(() => roomFromPlan({ ...trace, corners: [square[0]!, square[2]!, square[1]!, square[3]!] })).toThrow(IncompleteScan);
    expect(() => roomFromPlan({ ...trace, corners: square.slice(0, 2) })).toThrow(IncompleteScan);
    expect(() => roomFromPlan({ ...trace, doors: [{ x1: 100, y1: 0, x2: 100, y2: 0 }] })).toThrow(IncompleteScan);
  });

  it("finds the longest wall, including the closing one", () => {
    expect(longestWall([p(0, 500), p(100, 480), p(100, 0), p(0, 0)])).toEqual({ x1: 0, y1: 0, x2: 0, y2: 500 });
  });
});

it("reads typed sizes", () => {
  expect(parseCm("420,5", roomCm)).toBe(4205);
  expect(["", "abc", "5", "99999"].map((t) => parseCm(t, roomCm))).toEqual([null, null, null, null]);
});
