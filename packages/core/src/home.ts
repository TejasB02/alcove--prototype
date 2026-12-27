import { areaPaths, difference, FillRule, inflatePaths, JoinType, EndType, pointInPolygon, PointInPolygonResult, union } from "clipper2-ts";
import { fittingsFor } from "./fittings";
import type { PlanReading } from "./floorplan";
import { doorOnWall } from "./plan";
import { doorSwing } from "./scan";
import type { Home, HomeRoom, Opening, Point, Room, RoomKind, Segment } from "./types";

const CEILING_MM = 2400;
/** Smaller than this is a duct or a drawing quirk, not somewhere to go. */
const SMALLEST_ROOM_MM2 = 400_000;
const CUPBOARD_MM2 = 1_800_000;
/** Space to walk through a doorway whose door opens the other way. */
const THRESHOLD_MM = 600;

export const roomKindNames: Record<RoomKind, string> = {
  living: "Living room", kitchen: "Kitchen", dining: "Dining room", bedroom: "Bedroom", bathroom: "Bathroom", hall: "Hall",
  study: "Study", utility: "Utility room", storage: "Cupboard", outside: "Outside", other: "Room",
};

const areaOf = (outline: Point[]) => Math.abs(areaPaths([outline]));
const sizeOf = (outline: Point[]) => {
  const [xs, ys] = [outline.map((p) => p.x), outline.map((p) => p.y)];
  return { left: Math.min(...xs), top: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), depth: Math.max(...ys) - Math.min(...ys) };
};

/** Turns a reading of a floor plan into rooms at true size, giving a name to any that had none. */
export function homeFromPlan({ rooms, openings, mmPerPixel }: PlanReading): Home {
  const scaled = rooms.map((r) => r.outline.map((p) => ({ x: p.x * mmPerPixel, y: p.y * mmPerPixel })));
  const left = Math.min(...scaled.flat().map((p) => p.x));
  const top = Math.min(...scaled.flat().map((p) => p.y));
  const place = (x: number, y: number): Point => ({ x: Math.round(x * mmPerPixel - left), y: Math.round(y * mmPerPixel - top) });
  const idOf = (i: number | null) => (i === null ? null : `room-${i + 1}`);
  const doorsOf = (i: number) => openings.filter((o) => o.kind !== "window" && o.rooms.includes(i)).length;

  const taken = new Map<string, number>();
  const named = rooms.map((room, i): HomeRoom => {
    const outline = room.outline.map((p) => place(p.x, p.y));
    const { width, depth } = sizeOf(outline);
    let kind = room.kind;
    if (kind === "other" && !room.name) {
      if (areaOf(outline) < CUPBOARD_MM2) kind = "storage";
      else if (doorsOf(i) >= 3 && Math.max(width, depth) > 1.8 * Math.min(width, depth)) kind = "hall";
    }
    const name = room.name ?? roomKindNames[kind];
    const count = (taken.get(name) ?? 0) + 1;
    taken.set(name, count);
    return { id: idOf(i)!, name: count > 1 || (kind === "other" && !room.name) ? `${name} ${count}` : name, kind, outline };
  });
  const kept = named.filter((r) => areaOf(r.outline) >= SMALLEST_ROOM_MM2);
  const exists = (id: string | null) => id !== null && kept.some((r) => r.id === id);
  return {
    rooms: kept,
    height: CEILING_MM,
    openings: openings.flatMap((o, i): Opening[] => {
      const [a, b] = [place(o.x1, o.y1), place(o.x2, o.y2)];
      const sides = o.rooms.map(idOf).filter(exists) as string[];
      if (sides.length === 0) return [];
      const into = o.swing && idOf(o.swing.into);
      return [{
        id: `opening-${i + 1}`,
        kind: o.kind,
        x1: a.x, y1: a.y, x2: b.x, y2: b.y,
        thickness: Math.max(80, Math.round(o.thickness * mmPerPixel)),
        rooms: [sides[0]!, sides[1] ?? null],
        swing: o.swing ? { hinge: o.swing.hinge, into: exists(into) ? into : null } : null,
      }];
    }),
  };
}

/** Treats a room that was measured, traced or scanned by itself as a home with one room. */
export function homeFromRoom(room: Room, name = roomKindNames.living): Home {
  return {
    rooms: [{ id: "room", name, kind: "living", outline: room.outline, measured: room.keepClear }],
    height: room.height,
    openings: room.keepClear.flatMap(({ id, door }): Opening[] =>
      door ? [{ id, kind: "door", ...door, thickness: 120, rooms: ["room", null], swing: { hinge: "start", into: "room" } }] : [],
    ),
  };
}

export const roomIn = (home: Home, id: string): HomeRoom => home.rooms.find((r) => r.id === id) ?? home.rooms[0]!;

/** Where a room's own top left corner is in the home. */
export function originOf(room: HomeRoom): Point {
  const { left, top } = sizeOf(room.outline);
  return { x: left, y: top };
}

/** The opening as a line on this room's own wall, instead of in the middle of the wall. */
export const openingOnWall = (opening: Segment, room: HomeRoom): Segment =>
  doorOnWall({ x: opening.x1, y: opening.y1 }, { x: opening.x2, y: opening.y2 }, room.outline);

/** One room by itself, measured from its own corner, with space kept clear for its doors. */
export function roomOf(home: Home, id: string): Room {
  const room = roomIn(home, id);
  const { x, y } = originOf(room);
  const outline = room.outline.map((p) => ({ x: p.x - x, y: p.y - y }));
  const keepClear = room.measured ?? home.openings.filter((o) => o.kind !== "window" && o.rooms.includes(room.id)).map((o, i) => {
    const wall = openingOnWall(o, room);
    const line = { x1: wall.x1 - x, y1: wall.y1 - y, x2: wall.x2 - x, y2: wall.y2 - y };
    const opensHere = o.kind === "door" && (!o.swing || o.swing.into === room.id);
    // Widths read from a plan are close enough to draw, but not to judge what goes through them.
    const { doorWidth: _, ...area } = doorSwing(line, i, outline, opensHere ? undefined : THRESHOLD_MM);
    return area;
  });
  const plain: Room = { outline, height: home.height, keepClear };
  const fittings = room.measured ? [] : fittingsFor(room, plain);
  return fittings.length > 0 ? { ...plain, fittings } : plain;
}

const isInside = (p: Point, outline: Point[]) => pointInPolygon({ x: Math.round(p.x), y: Math.round(p.y) }, outline) !== PointInPolygonResult.IsOutside;

export const roomAt = (home: Home, p: Point): HomeRoom | null => home.rooms.find((r) => isInside(p, r.outline)) ?? null;

/** The openings to go through to get from one room to another, by the fewest doors. Null when there's no way. */
export function routeBetween(home: Home, from: string, to: string): Opening[] | null {
  const routes = new Map<string, Opening[]>([[from, []]]);
  const queue = [from];
  while (queue.length > 0) {
    const here = queue.shift()!;
    if (here === to) return routes.get(here)!;
    for (const o of home.openings) {
      if (o.kind === "window" || !o.rooms.includes(here)) continue;
      const next = o.rooms[0] === here ? o.rooms[1] : o.rooms[0];
      if (next === null || routes.has(next)) continue;
      routes.set(next, [...routes.get(here)!, o]);
      queue.push(next);
    }
  }
  return null;
}

/** The floor of an opening, from one side of its wall to the other. `reach` goes further into the rooms. */
export function openingArea({ x1, y1, x2, y2, thickness }: Opening, reach = 0, trim = 0): Point[] {
  const length = Math.hypot(x2 - x1, y2 - y1) || 1;
  const [ux, uy] = [(x2 - x1) / length, (y2 - y1) / length];
  const half = thickness / 2 + reach;
  const at = (along: number, off: number) => ({ x: Math.round(x1 + ux * along - uy * off), y: Math.round(y1 + uy * along + ux * off) });
  return [at(trim, -half), at(length - trim, -half), at(length - trim, half), at(trim, half)];
}

const plain = (paths: Point[][]): Point[][] => paths.map((path) => path.map(({ x, y }) => ({ x, y })));
const clockwise = (outline: Point[]) => (signedArea(outline) < 0 ? [...outline].reverse() : outline);

/**
 * The walls seen from above, with gaps at every opening. Shapes drawn clockwise are solid; shapes drawn the other way
 * are holes in them.
 */
export function wallsPlan(home: Home, outerWall = 250): { walls: Point[][]; outside: Point[][] } {
  const rooms = home.rooms.map((r) => clockwise(r.outline));
  const outside = union(inflatePaths(rooms, outerWall, JoinType.Miter, EndType.Polygon), FillRule.NonZero).filter((p) => signedArea(p) > 0);
  // Outside openings are only as thick as the plan drew them, so reach far enough to cut right through.
  const gaps = home.openings.map((o) => clockwise(openingArea(o, o.rooms[1] === null ? outerWall : 60)));
  return { walls: plain(difference(outside, union([...rooms, ...gaps], FillRule.NonZero), FillRule.NonZero)), outside: plain(outside) };
}

export const signedArea = (outline: Point[]) =>
  outline.reduce((sum, p, i) => {
    const q = outline[(i + 1) % outline.length]!;
    return sum + (p.x * q.y - q.x * p.y) / 2;
  }, 0);

/** Makes two rooms into one, for an open-plan space the plan reader split in half. */
export function joinRooms(home: Home, openingId: string): Home {
  const opening = home.openings.find((o) => o.id === openingId);
  const [first, second] = home.rooms.filter((r) => opening?.rooms.includes(r.id));
  if (!opening || !first || !second) return home;
  const shapes = [first.outline, second.outline, openingArea(opening, 10)].map(clockwise);
  const [outline] = plain(union(shapes, FillRule.NonZero)).sort((a, b) => signedArea(b) - signedArea(a));
  const [kept, gone] = second.kind === "other" || areaOf(first.outline) >= areaOf(second.outline) ? [first, second] : [second, first];
  const swap = <T extends string | null>(id: T) => (id === gone.id ? kept.id : id);
  return {
    ...home,
    rooms: home.rooms.filter((r) => r !== gone).map((r) => (r === kept ? { ...r, outline: outline! } : r)),
    openings: home.openings
      .map((o) => ({ ...o, rooms: [swap(o.rooms[0]), swap(o.rooms[1])] as Opening["rooms"], swing: o.swing && { ...o.swing, into: swap(o.swing.into) } }))
      .filter((o) => o.rooms[0] !== o.rooms[1]),
  };
}

/** Takes a room off the plan. Doors that led to it now lead outside. */
export function removeRoom(home: Home, id: string): Home {
  return {
    ...home,
    rooms: home.rooms.filter((r) => r.id !== id),
    openings: home.openings.flatMap((o): Opening[] => {
      if (!o.rooms.includes(id)) return [o];
      const [other] = o.rooms.filter((r) => r !== id);
      return other ? [{ ...o, rooms: [other, null], swing: o.swing && { ...o.swing, into: o.swing.into === id ? null : o.swing.into } }] : [];
    }),
  };
}
