import { describe, expect, it } from "vitest";
import { roomAt, sampleHome, signedArea, walkMap, wallsPlan, type Point } from "../src/index";

const inKitchen = { x: 5800, y: 1800 };
const inBathroom = { x: 6000, y: 6200 };

describe("walking round a home", () => {
  const map = walkMap(sampleHome);

  it("stops at the walls", () => {
    expect(map.canStand(inKitchen)).toBe(true);
    expect(map.canStand({ x: 100, y: 1800 })).toBe(false);
    expect(map.canStand({ x: 4260, y: 100 })).toBe(false);
  });

  it("goes through doors, never through walls", () => {
    const path = [inKitchen, ...map.pathTo(inKitchen, inBathroom)];
    expect(path.at(-1)).toEqual(inBathroom);
    const visited = new Set<string>();
    path.slice(1).forEach((to, i) => {
      const from = path[i]!;
      for (let t = 0; t <= 1; t += 0.01) {
        const p: Point = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
        expect(map.canStand(p)).toBe(true);
        const room = roomAt(sampleHome, p);
        if (room) visited.add(room.id);
      }
    });
    expect([...visited]).toEqual(["kitchen", "living", "hall", "bathroom"]);
  });

  it("walks round furniture", () => {
    const table = [{ x: 4800, y: 1000 }, { x: 6800, y: 1000 }, { x: 6800, y: 2000 }, { x: 4800, y: 2000 }];
    const path = walkMap(sampleHome, [table]).pathTo({ x: 5800, y: 600 }, { x: 5800, y: 3000 });
    expect(path.length).toBeGreaterThan(1);
  });

  it("goes as near as it can when there's no way in", () => {
    const sealed = walkMap({ ...sampleHome, openings: [] });
    expect(roomAt(sampleHome, sealed.pathTo(inKitchen, inBathroom).at(-1)!)!.id).toBe("kitchen");
  });

  it("starts in the room it was asked to show", () => {
    for (const room of sampleHome.rooms) expect(roomAt(sampleHome, map.viewpoint(room)!.at)!.id).toBe(room.id);
  });
});

it("draws the walls with a gap at every opening", () => {
  const { walls, outside } = wallsPlan(sampleHome);
  expect(outside).toHaveLength(1);
  const solid = walls.reduce((sum, path) => sum + signedArea(path), 0);
  const withoutGaps = wallsPlan({ ...sampleHome, openings: [] }).walls.reduce((sum, path) => sum + signedArea(path), 0);
  expect(solid).toBeGreaterThan(0);
  expect(solid).toBeLessThan(withoutGaps);
});
