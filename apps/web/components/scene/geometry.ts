import { BufferGeometry, Float32BufferAttribute, ShapeUtils, Vector2 } from "three";
import { openingOnWall, signedArea, type Home, type HomeRoom, type Opening, type Point, type RoomKind } from "@alcove/core";

type Spot = [x: number, y: number, z: number];
type Pair = [u: number, v: number];

const metres = (mm: number) => mm / 1000;
/** How far the soft shading in corners reaches. */
const CORNER = 0.5;

/** Collects flat faces into one geometry. `uv` is in metres, and `uv1` places the soft shading. */
export class Mesher {
  private position: number[] = [];
  private normal: number[] = [];
  private uv: number[] = [];
  private uv1: number[] = [];
  private index: number[] = [];

  /** Corners go anticlockwise as seen from the front. */
  quad(corners: [Spot, Spot, Spot, Spot], uv: Pair[], uv1: Pair[] = [[0.5, 0.5], [0.5, 0.5], [0.5, 0.5], [0.5, 0.5]]) {
    const [a, b, , d] = corners;
    const [e, f] = [b.map((v, i) => v - a[i]!), d.map((v, i) => v - a[i]!)] as [Spot, Spot];
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    const size = Math.hypot(...n) || 1;
    const from = this.position.length / 3;
    corners.forEach((c, i) => {
      this.position.push(...c);
      this.normal.push(...n.map((v) => v / size));
      this.uv.push(...uv[i]!);
      this.uv1.push(...uv1[i]!);
    });
    this.index.push(from, from + 1, from + 2, from, from + 2, from + 3);
  }

  /** A level surface, facing up or down. */
  level(outline: Point[], holes: Point[][], height: number, facing: "up" | "down") {
    const flat = (path: Point[]) => path.map((p) => new Vector2(metres(p.x), metres(p.y)));
    const [shape, gaps] = [flat(outline), holes.map(flat)];
    const all = [...shape, ...gaps.flat()];
    const [xs, ys] = [shape.map((p) => p.x), shape.map((p) => p.y)];
    const [left, top] = [Math.min(...xs), Math.min(...ys)];
    const [width, depth] = [Math.max(...xs) - left, Math.max(...ys) - top];
    const from = this.position.length / 3;
    for (const p of all) {
      this.position.push(p.x, height, p.y);
      this.normal.push(0, facing === "up" ? 1 : -1, 0);
      this.uv.push(p.x, p.y);
      this.uv1.push((p.x - left) / width, (p.y - top) / depth);
    }
    for (const [i, j, k] of ShapeUtils.triangulateShape(shape, gaps) as [number, number, number][]) {
      const [a, b, c] = [all[i]!, all[j]!, all[k]!];
      const turn = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
      // Plan y runs down the page, so a clockwise triangle on the plan faces up.
      const order = turn < 0 === (facing === "up") ? [i, j, k] : [i, k, j];
      this.index.push(...order.map((v) => from + v));
    }
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(this.position, 3));
    geometry.setAttribute("normal", new Float32BufferAttribute(this.normal, 3));
    geometry.setAttribute("uv", new Float32BufferAttribute(this.uv, 2));
    geometry.setAttribute("uv1", new Float32BufferAttribute(this.uv1, 2));
    geometry.setIndex(this.index);
    return geometry;
  }
}

/** Part of a wall that an opening takes up. Distances are metres along the wall and up from the floor. */
export interface Gap { opening: Opening; a: number; b: number; low: number; high: number; depth: number }

/** One straight wall, seen from inside its room: `at` takes metres along it, up it, and out into the room. */
export interface Wall {
  length: number;
  gaps: Gap[];
  at: (along: number, up: number, out: number) => Spot;
  /** Whether each end is an outside corner, such as on a chimney breast. */
  juts: [boolean, boolean];
}

/** Heights the plan can't show, at the sizes usual in UK homes. */
export function heightsOf(o: Opening, home: Home): { low: number; high: number } {
  const top = metres(home.height) - 0.12;
  if (o.kind === "door") return { low: 0, high: Math.min(top, 2.02) };
  if (o.kind === "opening") return { low: 0, high: Math.min(top, 2.12) };
  const kind: RoomKind = home.rooms.find((r) => r.id === o.rooms[0])?.kind ?? "other";
  const sills: Partial<Record<RoomKind, number>> = { bathroom: 1.1, kitchen: 1.05, utility: 1.05, hall: 1, living: 0.62, dining: 0.62 };
  return { low: sills[kind] ?? 0.85, high: Math.min(top, 2.12) };
}

/** `outline` runs clockwise on the plan for walls that face in, and anticlockwise for walls that face out. */
function wallsAlong(outline: Point[], gapsFor: (from: Point, to: Point, along: (p: Point) => number, off: (p: Point) => number) => Gap[]): Wall[] {
  const n = outline.length;
  const heading = (i: number) => {
    const [p, q] = [outline[(i + n) % n]!, outline[(i + 1 + n) % n]!];
    const length = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    return { p, q, length, ux: (q.x - p.x) / length, uy: (q.y - p.y) / length };
  };
  return outline.map((_, i) => {
    const { p, q, length, ux, uy } = heading(i);
    const [before, after] = [heading(i - 1), heading(i + 1)];
    const along = (s: Point) => (s.x - p.x) * ux + (s.y - p.y) * uy;
    const off = (s: Point) => (s.x - p.x) * -uy + (s.y - p.y) * ux;
    return {
      length: metres(length),
      at: (x, y, out) => [metres(p.x) + ux * x - uy * out, y, metres(p.y) + uy * x + ux * out],
      juts: [before.ux * uy - before.uy * ux < -0.1, ux * after.uy - uy * after.ux < -0.1],
      gaps: gapsFor(p, q, along, off)
        .map((g) => ({ ...g, a: Math.max(0.01, metres(g.a)), b: Math.min(metres(length) - 0.01, metres(g.b)) }))
        .filter((g) => g.b - g.a > 0.2)
        .sort((g, h) => g.a - h.a),
    };
  });
}

const clockwise = (outline: Point[]) => (signedArea(outline) < 0 ? [...outline].reverse() : outline);
const ends = (s: { x1: number; y1: number; x2: number; y2: number }): [Point, Point] => [{ x: s.x1, y: s.y1 }, { x: s.x2, y: s.y2 }];

export function wallsOfRoom(room: HomeRoom, home: Home): Wall[] {
  const openings = home.openings.filter((o) => o.rooms.includes(room.id)).map((o) => ({ o, line: openingOnWall(o, room) }));
  return wallsAlong(clockwise(room.outline), (_, __, along, off) =>
    openings.flatMap(({ o, line }) => {
      if (ends(line).some((p) => Math.abs(off(p)) > 8)) return [];
      const [a, b] = ends(line).map(along).sort((x, y) => x - y) as [number, number];
      const toMiddle = Math.abs(off(ends(o)[0]) + off(ends(o)[1])) / 2;
      const depth = metres(o.rooms[1] === null ? toMiddle + o.thickness / 2 : toMiddle);
      return [{ opening: o, a, b, ...heightsOf(o, home), depth: Math.max(0.05, depth) }];
    }),
  );
}

export function outerWalls(outside: Point[][], home: Home): Wall[] {
  const openings = home.openings.filter((o) => o.rooms[1] === null);
  return outside.flatMap((path) =>
    wallsAlong([...clockwise(path)].reverse(), (_, __, along, off) =>
      openings.flatMap((o) => {
        const [p, q] = ends(o);
        if (Math.abs(off(p)) > 400 || Math.abs(off(p) - off(q)) > 40) return [];
        const [a, b] = [along(p), along(q)].sort((x, y) => x - y) as [number, number];
        return [{ opening: o, a, b, ...heightsOf(o, home), depth: 0 }];
      }),
    ),
  );
}

/** Splits a stretch at the edges of the corner shading, so the shading keeps its size on long walls. */
function stretches(from: number, to: number, whole: number): [number, number][] {
  const near = Math.min(CORNER, whole / 2);
  const cuts = [from, ...[near, whole - near].filter((c) => c > from + 0.001 && c < to - 0.001), to];
  return cuts.slice(1).map((c, i) => [cuts[i]!, c]);
}
const shadeAt = (x: number, whole: number) => {
  const near = Math.min(CORNER, whole / 2);
  if (x < near) return (x / near) * 0.5;
  return x > whole - near ? 1 - ((whole - x) / near) * 0.5 : 0.5;
};

function panel(mesh: Mesher, wall: Wall, height: number, x0: number, x1: number, y0: number, y1: number) {
  if (x1 - x0 < 0.001 || y1 - y0 < 0.001) return;
  for (const [a, b] of stretches(x0, x1, wall.length)) {
    for (const [c, d] of stretches(y0, y1, height)) {
      const corners: Pair[] = [[a, c], [b, c], [b, d], [a, d]];
      mesh.quad(corners.map(([x, y]) => wall.at(x, y, 0)) as [Spot, Spot, Spot, Spot], corners, corners.map(([x, y]) => [shadeAt(x, wall.length), shadeAt(y, height)]));
    }
  }
}

/** The painted face of each wall, with holes for its openings. */
export function wallFaces(walls: Wall[], height: number): BufferGeometry {
  const mesh = new Mesher();
  for (const wall of walls) {
    let x = 0;
    for (const { a, b, low, high } of wall.gaps) {
      panel(mesh, wall, height, x, a, 0, height);
      panel(mesh, wall, height, Math.max(x, a), b, 0, low);
      panel(mesh, wall, height, Math.max(x, a), b, high, height);
      x = Math.max(x, b);
    }
    panel(mesh, wall, height, x, wall.length, 0, height);
  }
  return mesh.build();
}

/** The inside of each opening: its sides, its top, and the sill or threshold. */
export function reveals({ at, gaps }: Wall): BufferGeometry {
  const mesh = new Mesher();
  for (const { a, b, low, high, depth } of gaps) {
    const uv: Pair[] = [[0, 0], [depth, 0], [depth, high - low], [0, high - low]];
    mesh.quad([at(a, low, 0), at(a, low, -depth), at(a, high, -depth), at(a, high, 0)], uv);
    mesh.quad([at(b, low, 0), at(b, low, -depth), at(b, high, -depth), at(b, high, 0)].reverse() as [Spot, Spot, Spot, Spot], uv);
    mesh.quad([at(a, high, 0), at(a, high, -depth), at(b, high, -depth), at(b, high, 0)], uv);
    mesh.quad([at(a, low, 0), at(b, low, 0), at(b, low, -depth), at(a, low, -depth)], uv);
  }
  return mesh.build();
}

type Profile = [out: number, up: number][];
const SKIRTING: Profile = [[0.02, 0], [0.02, 0.115], [0.014, 0.125], [0.014, 0.135], [0.005, 0.15], [0, 0.15]];
const cornice = (height: number): Profile => {
  const curve: Profile = Array.from({ length: 6 }, (_, i) => {
    const angle = (i / 5) * (Math.PI / 2);
    return [0.085 - 0.07 * Math.cos(angle), height - 0.085 + 0.07 * Math.sin(angle)];
  });
  return [[0, height - 0.1], [0.012, height - 0.1], [0.012, height - 0.085], ...curve, [0.085, height - 0.012], [0.1, height - 0.012], [0.1, height]];
};
const ARCHITRAVE = 0.07;

function moulding(mesh: Mesher, wall: Wall, from: number, to: number, profile: Profile) {
  if (to - from < 0.02) return;
  profile.slice(1).forEach(([out, up], i) => {
    const [out0, up0] = profile[i]!;
    // On an outside corner each length runs on to meet its neighbour.
    const start = (o: number) => (from === 0 && wall.juts[0] ? -o : from);
    const end = (o: number) => (to === wall.length && wall.juts[1] ? to + o : to);
    mesh.quad([wall.at(start(out0), up0, out0), wall.at(end(out0), up0, out0), wall.at(end(out), up, out), wall.at(start(out), up, out)], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  });
}

function block(mesh: Mesher, wall: Wall, x0: number, x1: number, y0: number, y1: number, out: number) {
  const { at } = wall;
  const uv: Pair[] = [[0, 0], [1, 0], [1, 1], [0, 1]];
  mesh.quad([at(x0, y0, out), at(x1, y0, out), at(x1, y1, out), at(x0, y1, out)], uv);
  mesh.quad([at(x1, y0, out), at(x1, y0, 0), at(x1, y1, 0), at(x1, y1, out)], uv);
  mesh.quad([at(x0, y0, 0), at(x0, y0, out), at(x0, y1, out), at(x0, y1, 0)], uv);
  mesh.quad([at(x0, y1, out), at(x1, y1, out), at(x1, y1, 0), at(x0, y1, 0)], uv);
}

/** Skirting boards, door surrounds, window boards and a cornice. */
export function woodwork(wall: Wall, height: number, withCornice: boolean): BufferGeometry {
  const mesh = new Mesher();
  let x = 0;
  for (const { a, b, low, high, opening } of wall.gaps) {
    if (low > 0) {
      block(mesh, wall, a - 0.05, b + 0.05, low - 0.03, low, 0.05);
      continue;
    }
    const edge = opening.kind === "door" ? ARCHITRAVE : 0;
    moulding(mesh, wall, x, a - edge, SKIRTING);
    x = b + edge;
    if (!edge) continue;
    block(mesh, wall, a - edge, a, 0, high + edge, 0.022);
    block(mesh, wall, b, b + edge, 0, high + edge, 0.022);
    block(mesh, wall, a, b, high, high + edge, 0.022);
  }
  moulding(mesh, wall, x, wall.length, SKIRTING);
  if (withCornice) moulding(mesh, wall, 0, wall.length, cornice(height));
  return mesh.build();
}

/** The cut tops of the walls, for looking down on the whole floor. */
export function wallTops(walls: Point[][], height: number): BufferGeometry {
  const mesh = new Mesher();
  const holes = walls.filter((p) => signedArea(p) < 0);
  const isIn = (p: Point, path: Point[]) => {
    let inside = false;
    path.forEach((a, i) => {
      const b = path[(i + 1) % path.length]!;
      if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
    });
    return inside;
  };
  for (const solid of walls.filter((p) => signedArea(p) > 0)) mesh.level(solid, holes.filter((h) => isIn(h[0]!, solid)), height, "up");
  return mesh.build();
}

export function levelFace(outline: Point[], height: number, facing: "up" | "down"): BufferGeometry {
  const mesh = new Mesher();
  mesh.level(outline, [], height, facing);
  return mesh.build();
}
