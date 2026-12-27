import { beforeEach, describe, expect, it } from "vitest";
import { checkFit, freeSpot, products, roomCorners, roomFromMeasurements, sampleRoom, type PlacedPiece, type Room } from "../src";
import { fitOf, useRoom } from "../src/store";

const sofa = products.find((p) => p.id === "ada-sofa")!;
const lShape = roomFromMeasurements(5000, 3800, { corner: "bottom right", width: 3000, depth: 2000 });
const anticlockwise: Room = { ...lShape, outline: [...lShape.outline].reverse() };

describe("freeSpot", () => {
  it.each([["rectangle", sampleRoom], ["L-shape", lShape], ["anticlockwise L-shape", anticlockwise]])("fills a %s without overlaps", (_, room) => {
    const placed: PlacedPiece[] = [];
    for (;;) {
      const spot = freeSpot(room, sofa.size, placed);
      if (!spot) break;
      const piece = { placement: { id: String(placed.length), productId: sofa.id, ...spot }, size: sofa.size };
      expect(checkFit(room, piece, placed).fits).toBe(true);
      placed.push(piece);
    }
    expect(placed.length).toBeGreaterThanOrEqual(3);
  });

  it("puts the back of the first piece against the middle of the longest wall", () => {
    expect(freeSpot({ ...sampleRoom, keepClear: [] }, sofa.size, [])).toEqual({ x: 2100, y: 329, rotation: 0 });
  });

  it("faces the viewer when a far wall is long enough", () => {
    expect(freeSpot(lShape, sofa.size, [])!.rotation).toBe(0);
    expect(freeSpot(roomFromMeasurements(5000, 4000, { corner: "top right", width: 2000, depth: 1500 }), sofa.size, [])!.rotation).not.toBe(180);
  });

  it("gives up when nothing fits", () => {
    expect(freeSpot(roomFromMeasurements(1000, 1000), sofa.size, [])).toBeNull();
  });
});

it.each(roomCorners)("makes an L-shape with the %s corner missing", (corner) => {
  const room = roomFromMeasurements(5000, 4000, { corner, width: 2000, depth: 1000 });
  const chair = { width: 700, depth: 700, height: 800 };
  const at = (x: number, y: number) => checkFit(room, { placement: { id: "a", productId: "p", x, y, rotation: 0 }, size: chair }, []).fits;
  const spots = { "top left": at(400, 400), "top right": at(4600, 400), "bottom right": at(4600, 3600), "bottom left": at(400, 3600) };
  expect(Object.entries(spots).filter(([, fits]) => !fits).map(([name]) => name)).toEqual([corner]);
});

describe("the shared room", () => {
  beforeEach(() => useRoom.setState(useRoom.getInitialState(), true));

  it("adds each piece somewhere it fits", () => {
    for (const p of products.slice(1)) useRoom.getState().add(p.id);
    const { room, placements } = useRoom.getState();
    expect(placements).toHaveLength(5);
    expect(placements.every((p) => fitOf(room, p, placements).fits)).toBe(true);
    expect(new Set(placements.map((p) => p.id)).size).toBe(5);
  });

  it("knows the sample room from the shopper's own", () => {
    expect(useRoom.getState().isOwnRoom).toBe(false);
    useRoom.getState().setRoom(lShape);
    expect(useRoom.getState()).toMatchObject({ isOwnRoom: true, placements: [] });
  });
});
