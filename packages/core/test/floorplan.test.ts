import { beforeAll, describe, expect, it } from "vitest";
import { describeRoom, homeFromPlan, readPlan, readSize, type GrayImage, type PlanReading, type PlanWord } from "../src/index";

/** Draws a plan at 10 mm to the pixel, the way estate agents do: solid walls, thin lines for glass and door swings. */
class Drawing {
  readonly image: GrayImage = { width: 1000, height: 760, data: new Uint8Array(1000 * 760).fill(255) };
  box(x0: number, y0: number, x1: number, y1: number, shade = 20) {
    for (let y = y0; y < y1; y++) this.image.data.fill(shade, y * 1000 + x0, y * 1000 + x1);
  }
  door(hinge: { x: number; y: number }, towards: 1 | -1, side: 1 | -1, length: number) {
    this.box(hinge.x, Math.min(hinge.y, hinge.y + side * length), hinge.x + 2, Math.max(hinge.y, hinge.y + side * length), 60);
    for (let a = 0; a <= 90; a += 0.2) {
      const [x, y] = [hinge.x + towards * length * Math.cos((a * Math.PI) / 180), hinge.y + side * length * Math.sin((a * Math.PI) / 180)];
      this.box(Math.round(x), Math.round(y), Math.round(x) + 1, Math.round(y) + 1, 90);
    }
  }
}

/** Two rooms side by side over a hall. Inside sizes: 5 x 4 m, 3.5 x 4 m and 8.6 x 1.2 m. */
function flat(): GrayImage {
  const d = new Drawing();
  d.box(50, 50, 960, 80); d.box(50, 610, 960, 640); d.box(50, 50, 80, 640); d.box(930, 50, 960, 640);
  d.box(580, 80, 590, 480);
  d.box(80, 480, 930, 490);
  // Window in the left-hand room: three thin lines.
  d.box(200, 50, 400, 80, 255);
  for (const y of [52, 64, 77]) d.box(200, y, 400, y + 1, 60);
  // A door into each room from the hall, a front door, and an archway between the rooms.
  d.box(300, 480, 380, 490, 255); d.door({ x: 300, y: 480 }, 1, -1, 80);
  d.box(700, 480, 780, 490, 255); d.door({ x: 779, y: 480 }, -1, -1, 80);
  d.box(500, 610, 590, 640, 255); d.door({ x: 500, y: 610 }, 1, -1, 90);
  d.box(580, 200, 590, 350, 255);
  return d.image;
}

const word = (text: string, x: number, y: number): PlanWord => ({ text, x, y, width: text.length * 8, height: 14 });
const labels = [
  word("LOUNGE", 200, 250), word("5.00m", 190, 270), word("x", 240, 270), word("4.00m", 255, 270),
  word("Bedroom", 700, 250), word("1", 762, 250), word("11'2\"", 690, 270), word("x", 740, 270), word("13'1\"", 755, 270),
  word("Hall", 400, 550),
];

describe("reading a floor plan", () => {
  let plan: PlanReading;
  beforeAll(() => {
    plan = readPlan(flat(), labels)!;
  });

  it("finds each room and what it's called", () => {
    expect(plan.rooms.map((r) => [r.name, r.kind]).sort()).toEqual([["Bedroom 1", "bedroom"], ["Hall", "hall"], ["Lounge", "living"]]);
    expect(plan.rooms.every((r) => r.outline.length === 4)).toBe(true);
  });

  it("works out the scale from the printed sizes", () => {
    expect(plan.scaleFrom).toBe("sizes");
    expect(plan.mmPerPixel).toBeGreaterThan(9.8);
    expect(plan.mmPerPixel).toBeLessThan(10.2);
  });

  it("tells doors, windows and archways apart", () => {
    expect(plan.openings.map((o) => o.kind).sort()).toEqual(["door", "door", "door", "opening", "window"]);
    const names = (o: PlanReading["openings"][number]) => o.rooms.map((i) => (i === null ? "outside" : plan.rooms[i]!.name)).sort().join(" - ");
    expect(plan.openings.filter((o) => o.kind === "opening").map(names)).toEqual(["Bedroom 1 - Lounge"]);
    expect(plan.openings.filter((o) => o.kind === "window").map(names)).toEqual(["Lounge - outside"]);
    expect(plan.openings.filter((o) => o.kind === "door").map(names).sort()).toEqual(["Bedroom 1 - Hall", "Hall - Lounge", "Hall - outside"]);
  });

  it("knows which side each door hangs from and the room it opens into", () => {
    const door = plan.openings.find((o) => o.kind === "door" && o.rooms.some((i) => i !== null && plan.rooms[i]!.name === "Bedroom 1"))!;
    expect(door.swing!.hinge).toBe("end");
    expect(plan.rooms[door.swing!.into!]!.name).toBe("Bedroom 1");
  });

  it("uses the usual width of a door when no sizes are printed", () => {
    const unlabelled = readPlan(flat())!;
    expect(unlabelled.scaleFrom).toBe("doors");
    expect(unlabelled.mmPerPixel).toBeGreaterThan(9);
    expect(unlabelled.mmPerPixel).toBeLessThan(11);
  });

  it("makes a home at true size", () => {
    const home = homeFromPlan(plan);
    const lounge = home.rooms.find((r) => r.kind === "living")!;
    const width = Math.max(...lounge.outline.map((p) => p.x)) - Math.min(...lounge.outline.map((p) => p.x));
    expect(Math.abs(width - 5000)).toBeLessThan(100);
  });

  it("finds nothing in a blank page", () => {
    expect(readPlan({ width: 200, height: 200, data: new Uint8Array(40_000).fill(255) })).toBeNull();
  });
});

describe("reading what's printed in a room", () => {
  it.each([
    ["4.27m x 3.66m", { a: 4270, b: 3660 }],
    ["14'0\" x 12'0\"", { a: 4267, b: 3658 }],
    ["14’ 0” X 12’ 6”", { a: 4267, b: 3810 }],
    ["4270 x 3660", { a: 4270, b: 3660 }],
    ["340m x 1.80m", { a: 3400, b: 1800 }],
    ["Total 74.5 sq m", null],
  ])("reads %s", (text, size) => expect(readSize(text)).toEqual(size));

  it.each([
    [["BED", "ROOM", "2"], "Bedroom 2", "bedroom"],
    [["Kitchen", "/", "Living", "Room"], "Kitchen / Living Room", "living"],
    [["EN-SUITE"], "En-suite", "bathroom"],
    [["Fireplace"], null, "other"],
  ])("names %j", (words, name, kind) => {
    let x = 0;
    const found = describeRoom(words.map((text) => ({ text, x: (x += 60), y: 0, width: 50, height: 14 })));
    expect([found.name, found.kind]).toEqual([name, kind]);
  });
});
