import { straighten } from "../plan";
import type { Point, RoomKind } from "../types";
import { darkerThan, grow, keepThick, maskOf, outlineOf, regionsOf, simplify, thicknesses, transpose, type GrayImage, type Mask, type Region } from "./raster";
import { describeRoom, type PlanWord, type RoomText } from "./words";

export type OpeningKind = "door" | "window" | "opening";

/** A gap in a wall. The line runs along the middle of the wall, in image pixels. */
export interface PlanOpening {
  kind: OpeningKind;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thickness: number;
  /** Which rooms it joins, by position in `rooms`. Null is outside. */
  rooms: [number, number | null];
  /** For a drawn door: which end it hangs from, and the room it opens into. */
  swing: { hinge: "start" | "end"; into: number | null } | null;
}

export interface PlanRoom {
  /** In image pixels, along the inside face of the walls. */
  outline: Point[];
  name: string | null;
  kind: RoomKind;
  /** The size printed on the plan, in millimetres. */
  stated: { a: number; b: number } | null;
}

export interface PlanReading {
  rooms: PlanRoom[];
  openings: PlanOpening[];
  mmPerPixel: number;
  /** Where the scale came from: sizes printed on the plan, the usual width of a door, or neither. */
  scaleFrom: "sizes" | "doors" | "guess";
}

/** A UK internal door with its frame. */
const USUAL_DOOR_MM = 800;
const USUAL_HOME_MM = 9000;
/** Plain gaps wider than this are open-plan space, not an opening in a wall. */
const WIDEST_ARCH_MM = 3200;
const WALL_SIZES = [3, 4, 6, 9, 13];
const DARKNESS = [100, 150, 195];

interface Gap { x0: number; y0: number; x1: number; y1: number; upright: boolean }
interface Marked extends Gap { kind: OpeningKind; arc: { hinge: "start" | "end"; side: -1 | 1; double: boolean; leaf: boolean } | null }
interface Attempt { rooms: Region[]; labels: Int32Array; gaps: Marked[]; walls: Mask; wall: number; area: number; footprint: number; signs: number }

/** Above zero if `a` is the better reading. Both are held to the same area, so losing half the house doesn't look tidy. */
function compare(a: Attempt, b: Attempt): number {
  const footprint = Math.min(a.footprint, b.footprint);
  const score = (t: Attempt) => Math.min(t.area / footprint, 0.85) * 2 + t.signs;
  return score(a) - score(b);
}

/** Finds breaks in level walls: white runs with wall at both ends that last for about one wall's thickness. */
function gapsAlongRows({ width, height, data }: Mask, narrowest: number, widest: number, thinnest: number, thickest: number, slack: number) {
  interface Run { x0: number; x1: number; from: number; last: number }
  const found: { x0: number; x1: number; y0: number; y1: number }[] = [];
  let active: Run[] = [];
  const finish = (r: Run) => {
    const thickness = r.last - r.from + 1;
    if (thickness >= thinnest && thickness <= thickest) found.push({ x0: r.x0, x1: r.x1, y0: r.from, y1: r.last });
  };
  for (let y = 0; y < height; y++) {
    const next: Run[] = [];
    let wallAt = -1;
    for (let x = 0; x < width; x++) {
      if (!data[y * width + x]) continue;
      const length = x - wallAt - 1;
      if (wallAt >= 0 && length >= narrowest && length <= widest) {
        const [x0, x1] = [wallAt + 1, x - 1];
        const same = active.find((r) => r.last === y - 1 && Math.abs(r.x0 - x0) <= slack && Math.abs(r.x1 - x1) <= slack);
        if (same) {
          same.last = y;
          same.x0 = Math.max(same.x0, x0);
          same.x1 = Math.min(same.x1, x1);
          next.push(same);
        } else {
          next.push({ x0, x1, from: y, last: y });
        }
      }
      wallAt = x;
    }
    for (const r of active) if (r.last !== y) finish(r);
    active = next;
  }
  active.forEach(finish);
  return found;
}

/**
 * How sure we can be, from the walls alone, that something is a gap in a wall. At least one end has to be the end of a
 * wall, and the other has to be one too or meet a wall square on. Otherwise any stretch of corridor between two doors
 * would look like a gap.
 */
function isBetweenEnds(gap: Gap, walls: Mask): { ended: boolean; clear: boolean } {
  const [u0, u1, v0, v1] = gap.upright ? [gap.y0, gap.y1, gap.x0, gap.x1] : [gap.x0, gap.x1, gap.y0, gap.y1];
  const isWall = (u: number, v: number) => {
    const [x, y] = gap.upright ? [v, u] : [u, v];
    return x >= 0 && y >= 0 && x < walls.width && y < walls.height && walls.data[y * walls.width + x] === 1;
  };
  // Just far enough in to be past any soft edge, without coming out of the other side of a thin wall.
  const sides = [u0 - 3, u1 + 3].map((u) => Number(isWall(u, v0 - 3)) + Number(isWall(u, v1 + 3)));
  const ended = sides.includes(0);
  return { ended, clear: ended && !sides.includes(1) };
}

interface Lines { ink: Mask; inkSpread: Mask }

/** Looks at the thin lines in and around a gap to tell windows, doors and plain openings apart. */
function classify(gap: Gap, { ink, inkSpread }: Lines, nearWalls: Mask): Marked {
  // Work as if the wall were level, whichever way it runs.
  const [u0, u1, v0, v1] = gap.upright ? [gap.y0, gap.y1, gap.x0, gap.x1] : [gap.x0, gap.x1, gap.y0, gap.y1];
  const at = (mask: Mask, u: number, v: number) => {
    const [x, y] = gap.upright ? [Math.round(v), Math.round(u)] : [Math.round(u), Math.round(v)];
    if (x < 0 || y < 0 || x >= mask.width || y >= mask.height) return false;
    // The soft edges of the walls themselves aren't lines.
    const i = y * mask.width + x;
    return mask.data[i] === 1 && nearWalls.data[i] === 0;
  };
  const isNearWall = (u: number, v: number) => {
    const [x, y] = gap.upright ? [Math.round(v), Math.round(u)] : [Math.round(u), Math.round(v)];
    return x >= 0 && y >= 0 && x < nearWalls.width && y < nearWalls.height && nearWalls.data[y * nearWalls.width + x] === 1;
  };
  const length = u1 - u0 + 1;

  // A door swing is a quarter circle about one end, or two half-width ones for double doors.
  const swept = (hinge: number, towards: 1 | -1, face: number, side: 1 | -1, radius: number) => {
    let [hits, stray] = [0, 0];
    const steps = 22;
    for (let i = 1; i <= steps; i++) {
      const angle = ((8 + (74 * i) / steps) * Math.PI) / 180;
      const near = (r: number) => (at(inkSpread, hinge + towards * r * Math.cos(angle), face + side * r * Math.sin(angle)) ? 1 : 0);
      hits += near(radius);
      if (i === 8 && hits < 5) return 0;
      stray += near(radius * 0.8) + near(radius * 0.62) + near(radius * 0.45);
    }
    // Tiles and hatching have lines everywhere, not just along the curve.
    return hits / steps - 0.9 * (stray / steps / 3);
  };
  const hasLeaf = (hinge: number, towards: 1 | -1, face: number, side: 1 | -1, radius: number) => {
    let hits = 0;
    for (let i = 2; i <= 9; i++) {
      if ([0, 3, 6].some((d) => at(inkSpread, hinge + towards * d, face + side * radius * (i / 10)))) hits++;
    }
    return hits >= 6;
  };
  let best = { score: 0, hinge: "start" as "start" | "end", side: 1 as 1 | -1, double: false, face: v0 };
  for (const side of [-1, 1] as const) {
    for (const face of side < 0 ? [v0, (v0 + v1) / 2, v1] : [v1, (v0 + v1) / 2, v0]) {
      for (const share of [1, 0.95, 0.9, 1.05, 1.1]) {
        const single = length * share;
        for (const [hinge, score, double] of [
          ["start", swept(u0, 1, face, side, single), false],
          ["end", swept(u1, -1, face, side, single), false],
          ["start", hasLeaf(u0, 1, face, side, single / 2) && hasLeaf(u1, -1, face, side, single / 2) ? Math.min(swept(u0, 1, face, side, single / 2), swept(u1, -1, face, side, single / 2)) - 0.1 : 0, true],
        ] as const) {
          if (score > best.score) best = { score, hinge, side, double, face };
        }
      }
    }
  }
  if (best.score > 0.55) {
    const { score, hinge, side, double, face } = best;
    const [end, towards] = hinge === "start" ? ([u0, 1] as const) : ([u1, -1] as const);
    // A door that opens flat against a side wall has its leaf lost in that wall, so a good curve is enough.
    const isAgainstWall = () => [0.3, 0.5, 0.7].every((share) => [0, 3, 6].some((d) => isNearWall(end - towards * d, face + side * length * share)));
    const leaf = double || hasLeaf(end, towards, face, side, length) || (score > 0.7 && isAgainstWall());
    return { ...gap, kind: "door", arc: { hinge, side, double, leaf } };
  }

  // Glass is drawn as lines running the whole way along the gap.
  let lines = 0;
  for (let v = v0; v <= v1; v++) {
    let filled = 0;
    for (let u = u0; u <= u1; u++) if (at(ink, u, v)) filled++;
    if (filled >= length * 0.85) lines++;
  }
  return { ...gap, kind: lines > 0 ? "window" : "opening", arc: null };
}

function paint(mask: Mask, { x0, y0, x1, y1 }: Gap, value: 0 | 1) {
  for (let y = y0; y <= y1; y++) mask.data.fill(value, y * mask.width + x0, y * mask.width + x1 + 1);
}

/** Which region lies just past each face of a gap. 0 means none. */
function sidesOf(gap: Gap, labels: Int32Array, { width, height }: Mask, wall: number): [number, number] {
  // Not far enough to see through a wall: with a wall right behind it, it isn't a gap.
  const reach = Math.max(4, Math.round(Math.min(gap.x1 - gap.x0, gap.y1 - gap.y0, wall * 0.7)));
  const look = (sign: -1 | 1) => {
    const votes = new Map<number, number>();
    for (const along of [0.25, 0.4, 0.5, 0.6, 0.75]) {
      for (let d = 1; d <= reach; d++) {
        const x = Math.round(gap.upright ? (sign < 0 ? gap.x0 - d : gap.x1 + d) : gap.x0 + (gap.x1 - gap.x0) * along);
        const y = Math.round(gap.upright ? gap.y0 + (gap.y1 - gap.y0) * along : sign < 0 ? gap.y0 - d : gap.y1 + d);
        const id = x >= 0 && y >= 0 && x < width && y < height ? labels[y * width + x]! : 0;
        if (!id) continue;
        votes.set(id, (votes.get(id) ?? 0) + 1);
        break;
      }
    }
    return [...votes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
  };
  return [look(-1), look(1)];
}

/** One go at finding rooms, for one idea of how dark and how thick the walls are. */
function attempt(walls: Mask, lines: Lines[], size: number, mmPerPixel: number | null): Attempt | null {
  const { width, height } = walls;
  const pieces = regionsOf(walls, 1);
  const biggest = pieces.regions.reduce((max, r) => Math.max(max, r.x1 - r.x0, r.y1 - r.y0), 0);
  const main = pieces.regions.filter((r) => Math.max(r.x1 - r.x0, r.y1 - r.y0) > biggest * 0.2);
  const across = Math.max(...main.map((r) => r.x1), 0) - Math.min(...main.map((r) => r.x0), width);
  // Solid symbols and bold letters are far smaller than any run of wall.
  const thick = thicknesses(walls);
  const wall = thick[thick.length >> 1] ?? size;
  const isFitting = (r: Region) => {
    const [long, short] = [Math.max(r.x1 - r.x0, r.y1 - r.y0) + 1, Math.min(r.x1 - r.x0, r.y1 - r.y0) + 1];
    if (long < Math.max(size * 3, biggest * 0.035)) return true;
    // Longer pieces that are square or have gaps in them are lamps and cookers. Piers between windows are solid blocks.
    return long < across * 0.08 && (long < short * 1.5 || r.area < long * short * 0.8);
  };
  const small = new Set(pieces.regions.filter(isFitting).map((r) => r.id));
  for (let i = 0; i < walls.data.length; i++) if (small.has(pieces.labels[i]!)) walls.data[i] = 0;
  const kept = pieces.regions.filter((r) => !small.has(r.id));
  if (kept.length === 0) return null;
  const [left, top, right, bottom] = [Math.min(...kept.map((r) => r.x0)), Math.min(...kept.map((r) => r.y0)), Math.max(...kept.map((r) => r.x1)), Math.max(...kept.map((r) => r.y1))];
  const span = Math.max(right - left, bottom - top);
  const footprint = (right - left) * (bottom - top);
  if (span < 60) return null;

  const thickest = (thick[Math.floor(thick.length * 0.92)] ?? wall) * 1.7;
  const slack = Math.max(3, Math.round(wall * 0.4));
  const limits = [Math.max(5, span * 0.025), span * 0.45, Math.max(2, (thick[Math.floor(thick.length * 0.08)] ?? size) * 0.6), thickest, slack] as const;
  const gaps = [
    ...gapsAlongRows(walls, ...limits).map((g): Gap => ({ ...g, upright: false })),
    ...gapsAlongRows(transpose(walls), ...limits).map((g): Gap => ({ x0: g.y0, x1: g.y1, y0: g.x0, y1: g.x1, upright: true })),
  ];
  const archLimit = mmPerPixel ? WIDEST_ARCH_MM / mmPerPixel : span * 0.24;
  // A block standing by itself may be a pier between windows, or part of a cooker. Alone, it doesn't prove there's a gap.
  const loose = new Set(kept.filter((r) => Math.max(r.x1 - r.x0, r.y1 - r.y0) < across * 0.1).map((r) => r.id));
  const isLoose = (g: Gap) => {
    const [mx, my] = [Math.round((g.x0 + g.x1) / 2), Math.round((g.y0 + g.y1) / 2)];
    const ends = g.upright ? [[mx, g.y0 - 2], [mx, g.y1 + 2]] : [[g.x0 - 2, my], [g.x1 + 2, my]];
    return ends.some(([x, y]) => loose.has(pieces.labels[y! * width + x!] ?? 0));
  };
  const nearWalls = grow(walls, 2);
  const look = (g: Gap) => {
    const found = lines.map((l) => classify(g, l, nearWalls));
    return found.find((m) => m.kind === "door") ?? found[0]!;
  };
  let marked = gaps
    .map((g) => ({ g: look(g), ends: isBetweenEnds(g, walls) }))
    .map(({ g, ends }) => ({ ...g, ...(g.kind !== "door" && isLoose(g) ? { ended: false, clear: false } : ends) }))
    .filter((g) => g.clear || g.kind === "window" || g.arc?.leaf)
    .filter((g) => g.kind !== "opening" || Math.max(g.x1 - g.x0, g.y1 - g.y0) <= archLimit)
    .filter((g) => g.kind !== "door" || Math.max(g.x1 - g.x0, g.y1 - g.y0) <= span * 0.25);
  // Doors in one home are much the same width, so a far wider one is a chance curve.
  const leaf = (g: Marked) => Math.max(g.x1 - g.x0, g.y1 - g.y0) / (g.arc?.double ? 2 : 1);
  const leaves = marked.filter((g) => g.kind === "door" && g.ended).map(leaf);
  if (leaves.length > 0) marked = marked.filter((g) => g.kind !== "door" || leaf(g) < middle(leaves) * 1.6);

  let found: { labels: Int32Array; regions: Region[] } = { labels: new Int32Array(0), regions: [] };
  let rooms: Region[] = [];
  // A gap with the same room on both sides closes nothing, so take it away and look again.
  for (let round = 0; round < 6; round++) {
    const closed: Mask = { width, height, data: walls.data.slice() };
    for (const g of marked) paint(closed, g, 1);
    found = regionsOf(closed, 0);
    const outside = new Set(found.regions.filter((r) => r.x0 === 0 || r.y0 === 0 || r.x1 === width - 1 || r.y1 === height - 1).map((r) => r.id));
    addLeakedRooms(found, outside, closed, lines[0]!.ink, walls, footprint);
    rooms = found.regions.filter((r) => !outside.has(r.id) && r.area > footprint * 0.004 && r.area < footprint * 0.9 && Math.min(r.x1 - r.x0, r.y1 - r.y0) > wall * 1.5);
    const isRoom = new Set(rooms.map((r) => r.id));
    const sides = new Map(marked.map((g) => [g, sidesOf(g, found.labels, walls, wall)]));
    // Lines of tiles or furniture that only cut a sliver off a room. These go first, because they can make the real
    // window behind them look as if it leads nowhere.
    const real = marked.filter((g) => {
      const [a, b] = sides.get(g)!;
      if (a === b || outside.has(a) || outside.has(b)) return true;
      // A drawn door may lead to a cupboard too small to count as a room.
      if (isRoom.has(a) !== isRoom.has(b)) return g.arc !== null && !g.arc.double && g.arc.leaf;
      // Glass between two rooms is more likely to be floor tiles, so it has to pass as an archway.
      return g.kind !== "window" || (g.clear && Math.max(g.x1 - g.x0, g.y1 - g.y0) <= archLimit);
    });
    if (real.length < marked.length) {
      marked = real;
      continue;
    }
    const useful = marked.filter((g) => {
      const [a, b] = sides.get(g)!;
      return a !== b && (isRoom.has(a) || isRoom.has(b));
    });
    if (useful.length === marked.length) break;
    marked = useful;
  }
  if (rooms.length === 0) return null;

  const area = rooms.reduce((sum, r) => sum + r.area, 0);
  const doors = marked.filter((g) => g.kind === "door").length;
  const windows = marked.filter((g) => g.kind === "window").length;
  const reachable = new Set(marked.flatMap((g) => sidesOf(g, found.labels, walls, wall)));
  const cutOff = rooms.filter((r) => !reachable.has(r.id)).length;
  // Plain gaps prove little, and a lot of them means that rooms have been split.
  const archways = marked.length - doors - windows;
  const signs = Math.min(doors, 12) * 0.08 + Math.min(windows, 10) * 0.03 + Math.min(rooms.length, 12) * 0.03 - archways * 0.04 - cutOff * 0.12;
  return { rooms, labels: found.labels, gaps: marked, walls, wall, area, footprint, signs };
}

/**
 * Bay windows and thin outside doors can leave a room open to the outside. Here the thin lines count as walls too, and
 * any enclosed space that is mostly edged by real wall is added as a room.
 */
function addLeakedRooms(found: { labels: Int32Array; regions: Region[] }, outside: Set<number>, closed: Mask, fine: Mask, walls: Mask, footprint: number) {
  const { width, height } = closed;
  const open = maskOf(width, height);
  for (let i = 0; i < open.data.length; i++) open.data[i] = outside.has(found.labels[i]!) && !fine.data[i] ? 1 : 0;
  const pockets = regionsOf(open, 1);
  for (const pocket of pockets.regions) {
    const big = pocket.area > footprint * 0.012 && pocket.area < footprint * 0.7;
    if (!big || pocket.x0 === 0 || pocket.y0 === 0 || pocket.x1 === width - 1 || pocket.y1 === height - 1) continue;
    const outline = outlineOf(pockets.labels, width, height, pocket);
    let [edge, solid] = [0, 0];
    outline.forEach((p, i) => {
      const q = outline[(i + 1) % outline.length]!;
      const length = Math.abs(q.x - p.x) + Math.abs(q.y - p.y);
      edge += length;
      for (let t = 0.5; t < length; t++) {
        const [x, y] = [p.x + (Math.sign(q.x - p.x) * t), p.y + (Math.sign(q.y - p.y) * t)];
        for (let d = -5; d <= 5; d++) {
          const [px, py] = q.x === p.x ? [Math.floor(x) + d, Math.floor(y)] : [Math.floor(x), Math.floor(y) + d];
          if (px >= 0 && py >= 0 && px < width && py < height && walls.data[py * width + px]) {
            solid++;
            break;
          }
        }
      }
    });
    if (solid < edge * 0.55) continue;
    const id = found.regions.length + 1;
    found.regions.push({ ...pocket, id });
    for (let i = 0; i < open.data.length; i++) if (pockets.labels[i] === pocket.id) found.labels[i] = id;
  }
}

/** Turns a ragged pixel edge into a few straight walls. */
function tidy(points: Point[], wall: number): Point[] {
  let outline = straighten(simplify(points, Math.max(2, wall * 0.45)));
  const shortest = Math.max(3, wall * 0.8);
  for (let changed = true; changed && outline.length > 4; ) {
    changed = false;
    const n = outline.length;
    for (let i = 0; i < n; i++) {
      const [before, a, b, after] = [outline[(i + n - 1) % n]!, outline[i]!, outline[(i + 1) % n]!, outline[(i + 2) % n]!];
      const cross = (b.x - a.x) * (after.y - b.y) - (b.y - a.y) * (after.x - b.x);
      const isStraight = Math.abs(cross) < 0.02 * Math.hypot(b.x - a.x, b.y - a.y) * Math.hypot(after.x - b.x, after.y - b.y);
      if (isStraight) {
        outline = straighten(outline.filter((p) => p !== b));
      } else if (Math.hypot(b.x - a.x, b.y - a.y) < shortest) {
        // A small step or a cut corner: carry the longer neighbour through.
        const beforeLonger = Math.hypot(a.x - before.x, a.y - before.y) > Math.hypot(after.x - b.x, after.y - b.y);
        outline = straighten(outline.filter((p) => p !== (beforeLonger ? b : a)));
      } else continue;
      changed = true;
      break;
    }
  }
  return outline;
}

const middle = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!;

/** Compares printed sizes with drawn ones. Room sizes can be printed either way round. */
function scaleFromSizes(rooms: { box: { width: number; height: number }; stated: PlanRoom["stated"] }[]): number | null {
  const options = rooms.flatMap(({ box, stated }) => {
    if (!stated) return [];
    const ways = [
      [stated.a / box.width, stated.b / box.height],
      [stated.b / box.width, stated.a / box.height],
    ].map(([p, q]) => ({ scale: Math.sqrt(p! * q!), mismatch: Math.abs(Math.log(p! / q!)) }));
    return [ways[0]!.mismatch <= ways[1]!.mismatch ? ways[0]! : ways[1]!];
  });
  const good = options.filter((o) => o.mismatch < 0.12);
  if (good.length > 0) {
    const centre = middle(good.map((o) => o.scale));
    const agreeing = good.filter((o) => Math.abs(o.scale / centre - 1) < 0.1).map((o) => o.scale);
    return agreeing.reduce((a, b) => a + b, 0) / agreeing.length;
  }
  return options.length >= 2 ? middle(options.map((o) => o.scale)) : null;
}

const wordsIn = (words: PlanWord[], { labels, regions }: { labels: Int32Array; regions: Region[] }, width: number) => {
  const byRoom = new Map<number, PlanWord[]>(regions.map((r) => [r.id, []]));
  for (const word of words) {
    const at = labels[Math.round(word.y + word.height / 2) * width + Math.round(word.x + word.width / 2)];
    // Letters aren't in the walls, but the middle of a word can fall on a stray mark.
    byRoom.get(at ?? 0)?.push(word);
  }
  return byRoom;
};

/**
 * Joins bay windows onto their rooms. A bay is a small space drawn in thin lines just outside a gap in the outer wall.
 * Returns the sides of each bay as windows, in place of the gap.
 */
function joinBays({ labels, rooms, gaps, walls, wall }: Attempt, fine: Mask): { gaps: Marked[]; bays: { room: number; box: Gap }[] } {
  const { width, height } = walls;
  const open = maskOf(width, height);
  const roomIds = new Set(rooms.map((r) => r.id));
  for (let i = 0; i < open.data.length; i++) open.data[i] = walls.data[i] || fine.data[i] || roomIds.has(labels[i]!) ? 0 : 1;
  for (const g of gaps) paint(open, g, 0);
  const pockets = regionsOf(open, 1);
  const bays: { room: number; box: Gap }[] = [];
  const left = gaps.filter((g) => {
    const [a, b] = sidesOf(g, labels, walls, wall);
    const room = roomIds.has(a) ? a : b;
    const length = Math.max(g.x1 - g.x0, g.y1 - g.y0) + 1;
    if (g.kind === "door" && !g.arc?.double) return true;
    if (roomIds.has(a) === roomIds.has(b)) return true;
    const pocket = pockets.regions[(sidesOf(g, pockets.labels, walls, wall)[roomIds.has(a) ? 1 : 0] || 0) - 1];
    if (!pocket || pocket.x0 === 0 || pocket.y0 === 0 || pocket.x1 === width - 1 || pocket.y1 === height - 1) return true;
    const [along, deep] = g.upright ? [pocket.y1 - pocket.y0, pocket.x1 - pocket.x0] : [pocket.x1 - pocket.x0, pocket.y1 - pocket.y0];
    if (along < length * 0.6 || along > length * 1.5 || deep < length * 0.12 || deep > length * 0.8) return true;
    // Fill the bay, the gap and any thin line between them.
    for (let i = 0; i < labels.length; i++) if (pockets.labels[i] === pocket.id) labels[i] = room;
    const reach = {
      ...g,
      ...(g.upright ? { x0: Math.min(g.x0, pocket.x1), x1: Math.max(g.x1, pocket.x0) } : { y0: Math.min(g.y0, pocket.y1), y1: Math.max(g.y1, pocket.y0) }),
    };
    for (let y = reach.y0; y <= reach.y1; y++) labels.fill(room, y * width + reach.x0, y * width + reach.x1 + 1);
    const region = rooms.find((r) => r.id === room)!;
    const box = { x0: Math.min(pocket.x0, reach.x0), y0: Math.min(pocket.y0, reach.y0), x1: Math.max(pocket.x1, reach.x1), y1: Math.max(pocket.y1, reach.y1), upright: g.upright };
    if (pocket.first < region.first) region.first = pocket.first;
    bays.push({ room, box });
    return false;
  });
  return { gaps: left, bays };
}

/** Finds the rooms, doors, windows and scale of a floor plan. Returns null when it can't make out any rooms. */
export function readPlan(image: GrayImage, words: PlanWord[] = []): PlanReading | null {
  const fine = darkerThan(image, 205);
  // Doors can be drawn faintly, or in dark lines over faint tiles.
  const lines = [fine, darkerThan(image, 130)].map((ink): Lines => ({ ink, inkSpread: grow(ink, Math.max(2, Math.round(image.width / 600))) }));
  let best: (Attempt & { text: Map<number, RoomText> }) | null = null;
  const consider = (walls: Mask, size: number, mmPerPixel: number | null) => {
    const result = attempt(walls, lines, size, mmPerPixel);
    if (!result) return -Infinity;
    const text = new Map([...wordsIn(words, { labels: result.labels, regions: result.rooms }, image.width)].map(([id, w]) => [id, describeRoom(w)]));
    // Finding each printed room name in a space of its own is the best sign of a good reading.
    const found = { ...result, text, signs: result.signs + [...text.values()].filter((t) => t.name).length * 0.15 };
    const gain = best ? compare(found, best) : Infinity;
    if (gain > 0) best = found;
    return gain;
  };
  let choice = { limit: DARKNESS[0]!, size: WALL_SIZES[0]! };
  const tried: number[] = [];
  for (const limit of DARKNESS) {
    const ink = darkerThan(image, limit);
    let worse = 0;
    for (const size of WALL_SIZES) {
      const walls = keepThick(ink, size);
      const amount = walls.data.reduce((sum, v) => sum + v, 0);
      // Clear plans give the same walls whatever the settings.
      if (tried.some((t) => Math.abs(t - amount) < amount * 0.02)) continue;
      tried.push(amount);
      const gain = consider(walls, size, null);
      if (gain > 0) [choice, worse] = [{ limit, size }, 0];
      // Once the walls start to vanish, asking for thicker ones only makes it worse.
      else if (gain < -0.25 && ++worse === 2) break;
    }
  }
  if (!best) return null;

  const measure = ({ rooms, gaps, text }: Attempt & { text: Map<number, RoomText> }) => {
    const sized = scaleFromSizes(rooms.map((r) => ({ box: { width: r.x1 - r.x0 + 1, height: r.y1 - r.y0 + 1 }, stated: text.get(r.id)?.stated ?? null })));
    if (sized) return { mmPerPixel: sized, scaleFrom: "sizes" as const };
    const doors = gaps.filter((g) => g.kind === "door").map((g) => Math.max(g.x1 - g.x0, g.y1 - g.y0) + 1);
    if (doors.length > 0) return { mmPerPixel: USUAL_DOOR_MM / middle(doors), scaleFrom: "doors" as const };
    return { mmPerPixel: USUAL_HOME_MM / Math.max(...rooms.map((r) => r.x1), ...rooms.map((r) => r.y1)), scaleFrom: "guess" as const };
  };
  // Knowing the scale says how wide an archway can be, so look once more.
  const first = measure(best);
  if (first.scaleFrom !== "guess") {
    const before = best as Attempt & { text: Map<number, RoomText> };
    best = null;
    consider(keepThick(darkerThan(image, choice.limit), choice.size), choice.size, first.mmPerPixel);
    if (!best || compare(best, before) < -0.4) best = before;
  }
  const chosen = best as Attempt & { text: Map<number, RoomText> };
  const size = measure(chosen);
  const { gaps, bays } = joinBays(chosen, fine);
  const indexOf = new Map(chosen.rooms.map((r, i) => [r.id, i]));
  const rooms = chosen.rooms.map((r): PlanRoom => {
    const text = chosen.text.get(r.id)!;
    return { outline: tidy(outlineOf(chosen.labels, image.width, image.height, r), chosen.wall), ...text };
  });
  const openings = gaps.flatMap((g): PlanOpening[] => {
    const [a, b] = sidesOf(g, chosen.labels, fine, chosen.wall).map((id) => indexOf.get(id) ?? null) as [number | null, number | null];
    if (a === null && b === null) return [];
    const [cx, cy] = [(g.x0 + g.x1 + 1) / 2, (g.y0 + g.y1 + 1) / 2];
    const line = g.upright ? { x1: cx, y1: g.y0, x2: cx, y2: g.y1 + 1 } : { x1: g.x0, y1: cy, x2: g.x1 + 1, y2: cy };
    // A plain gap to the outside is the way in, and lines across an inside gap are a sliding door or a threshold.
    const wide = Math.max(g.x1 - g.x0, g.y1 - g.y0) * size.mmPerPixel > 1500;
    const kind = g.kind === "opening" && (a === null || b === null) ? (wide ? "window" : "door") : g.kind === "window" && a !== null && b !== null ? "opening" : g.kind;
    const rooms: [number, number | null] = a === null ? [b!, null] : [a, b];
    return [{
      kind,
      ...line,
      thickness: g.upright ? g.x1 - g.x0 + 1 : g.y1 - g.y0 + 1,
      rooms,
      swing: g.arc && kind === "door" ? { hinge: g.arc.hinge, into: g.arc.side < 0 ? a : b } : null,
    }];
  });
  for (const { room, box } of bays) {
    const index = indexOf.get(room)!;
    const { outline } = rooms[index]!;
    const edge = 2 + chosen.wall * 0.3;
    const inBay = (p: Point) => p.x > box.x0 - edge && p.x < box.x1 + edge && p.y > box.y0 - edge && p.y < box.y1 + edge;
    outline.forEach((p, i) => {
      const q = outline[(i + 1) % outline.length]!;
      const length = Math.hypot(q.x - p.x, q.y - p.y);
      if (!inBay(p) || !inBay(q) || length * size.mmPerPixel < 350) return;
      // Leave a post at each corner of the bay.
      const post = Math.min(0.12, 70 / size.mmPerPixel / length);
      const at = (t: number) => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
      const [from, to] = [at(post), at(1 - post)];
      openings.push({ kind: "window", x1: from.x, y1: from.y, x2: to.x, y2: to.y, thickness: 100 / size.mmPerPixel, rooms: [index, null], swing: null });
    });
  }
  return { rooms, openings, ...size };
}

