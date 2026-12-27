import { describe, expect, it } from "vitest";
import { checkFit, IncompleteScan, roomFromScan, type Point, type RoomScan, type Segment } from "../src";

const segment = (a: Point, b: Point): Segment => ({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
const p = (x: number, y: number): Point => ({ x, y });

function scanOf(corners: Point[], doors: Segment[] = [], degrees = 0): RoomScan {
  const angle = (degrees * Math.PI) / 180;
  const turn = ({ x, y }: Point) =>
    p(x * Math.cos(angle) - y * Math.sin(angle) + 700, x * Math.sin(angle) + y * Math.cos(angle) - 1500);
  return {
    walls: corners.map((c, i) => ({ ...segment(turn(c), turn(corners[(i + 1) % corners.length]!)), confident: true })),
    doors: doors.map((d) => segment(turn(p(d.x1, d.y1)), turn(p(d.x2, d.y2)))),
    height: 2500,
  };
}

const sides = (outline: Point[]) =>
  outline
    .map((c, i) => {
      const next = outline[(i + 1) % outline.length]!;
      return Math.round(Math.hypot(next.x - c.x, next.y - c.y));
    })
    .sort((a, b) => a - b);
const within = (actual: number[], expected: number[], mm: number) => {
  expect(actual).toHaveLength(expected.length);
  actual.forEach((v, i) => expect(Math.abs(v - expected[i]!)).toBeLessThanOrEqual(mm));
};

const rectangle = [p(0, 0), p(4200, 0), p(4200, 3600), p(0, 3600)];
const door = segment(p(3300, 3600), p(4100, 3600));

describe("roomFromScan", () => {
  it.each([0, 30, 90, 143, 270])("recovers a room scanned at %i degrees, with its door inside", (degrees) => {
    const { room, needsChecking } = roomFromScan(scanOf(rectangle, [door], degrees));
    within(sides(room.outline), [3600, 3600, 4200, 4200], 2);
    expect(Math.min(...room.outline.map((c) => c.x))).toBe(0);
    expect(Math.min(...room.outline.map((c) => c.y))).toBe(0);
    expect(room.height).toBe(2500);
    expect(needsChecking).toBe(false);
    const [swing] = room.keepClear;
    within([swing!.width, swing!.depth], [800, 800], 2);
    const [cx, cy] = [swing!.x + swing!.width / 2, swing!.y + swing!.depth / 2];
    const [width, depth] = [Math.max(...room.outline.map((c) => c.x)), Math.max(...room.outline.map((c) => c.y))];
    expect(cx > 0 && cx < width && cy > 0 && cy < depth).toBe(true);
    expect(Math.abs(swing!.doorWidth! - 800)).toBeLessThanOrEqual(1);
    const { x1, y1, x2, y2 } = swing!.door!;
    expect(Math.abs(Math.hypot(x2 - x1, y2 - y1) - 800)).toBeLessThanOrEqual(2);
  });

  it("copes with shuffled, reversed walls and gaps at the corners", () => {
    const scan = scanOf(rectangle);
    const [a, b, c, d] = scan.walls;
    const flip = (s: Segment) => ({ x1: s.x2, y1: s.y2, x2: s.x1, y2: s.y1, confident: true });
    const shortened = { ...a!, x2: a!.x2 - 80 };
    within(sides(roomFromScan({ ...scan, walls: [shortened, c!, flip(b!), flip(d!)] }).room.outline), [3600, 3600, 4200, 4200], 2);
  });

  it("keeps the alcove in an L-shaped room out of bounds", () => {
    const { room } = roomFromScan(scanOf([p(0, 0), p(5000, 0), p(5000, 1500), p(2000, 1500), p(2000, 4000), p(0, 4000)]));
    const chair = { width: 700, depth: 700, height: 800 };
    const at = (x: number, y: number) =>
      checkFit(room, { placement: { id: "a", productId: "p", x, y, rotation: 0 }, size: chair }, []).fits;
    expect(at(1000, 3000)).toBe(true);
    expect(at(4000, 3000)).toBe(false);
  });

  it("asks for a check when any wall is uncertain", () => {
    const scan = scanOf(rectangle);
    scan.walls[2]!.confident = false;
    expect(roomFromScan(scan).needsChecking).toBe(true);
  });

  it("rejects corners marked out of order", () => {
    const [a, b, c, d] = rectangle;
    expect(() => roomFromScan(scanOf([a!, c!, b!, d!]))).toThrow(IncompleteScan);
  });

  it("rejects scans that don't close", () => {
    const scan = scanOf(rectangle);
    expect(() => roomFromScan({ ...scan, walls: scan.walls.slice(0, 3) })).toThrow(IncompleteScan);
    expect(() => roomFromScan({ ...scan, walls: scan.walls.slice(0, 2) })).toThrow(IncompleteScan);
  });
});
