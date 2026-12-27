import type { Point } from "../types";

/** Brightness of each pixel, 0 (black) to 255 (white). */
export interface GrayImage { width: number; height: number; data: Uint8Array | Uint8ClampedArray }

/** 1 where something is, 0 where it isn't. */
export interface Mask { width: number; height: number; data: Uint8Array }

export const maskOf = (width: number, height: number): Mask => ({ width, height, data: new Uint8Array(width * height) });

export function darkerThan({ width, height, data }: GrayImage, limit: number): Mask {
  const mask = maskOf(width, height);
  for (let i = 0; i < data.length; i++) mask.data[i] = data[i]! < limit ? 1 : 0;
  return mask;
}

export function transpose({ width, height, data }: Mask): Mask {
  const out = maskOf(height, width);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) out.data[x * height + y] = data[y * width + x]!;
  return out;
}

/** Spreads whatever is in the mask outwards by `by` pixels in every direction. */
export function grow(mask: Mask, by: number): Mask {
  const alongRows = (m: Mask) => {
    const out = maskOf(m.width, m.height);
    for (let y = 0; y < m.height; y++) {
      let until = -1;
      const row = y * m.width;
      for (let x = 0; x < m.width + by; x++) {
        if (x < m.width && m.data[row + x]) until = x + 2 * by;
        if (x >= by && x <= until) out.data[row + x - by] = 1;
      }
    }
    return out;
  };
  return transpose(alongRows(transpose(alongRows(mask))));
}

/** Removes everything too thin to hold a `size` by `size` square: text, furniture and door swings go, walls stay. */
export function keepThick(mask: Mask, size: number): Mask {
  const { width, height, data } = mask;
  const out = maskOf(width, height);
  // Row by row, `down` counts how many rows up each pixel's column has been filled.
  const down = new Int32Array(width);
  const add = new Int32Array((width + 1) * (height + 1));
  for (let y = 0; y < height; y++) {
    let across = 0;
    for (let x = 0; x < width; x++) {
      down[x] = data[y * width + x] ? down[x]! + 1 : 0;
      across = down[x]! >= size ? across + 1 : 0;
      if (across >= size) {
        // The square ending here is full, so mark it using corner counts.
        const [x0, y0] = [x - size + 1, y - size + 1];
        add[y0 * (width + 1) + x0]!++;
        add[y0 * (width + 1) + x + 1]!--;
        add[(y + 1) * (width + 1) + x0]!--;
        add[(y + 1) * (width + 1) + x + 1]!++;
      }
    }
  }
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += add[y * (width + 1) + x]!;
      const total = row + (y > 0 ? add[(y - 1) * (width + 1) + x]! : 0);
      add[y * (width + 1) + x] = total;
      out.data[y * width + x] = total > 0 ? 1 : 0;
    }
  }
  return out;
}

export interface Region { id: number; area: number; x0: number; y0: number; x1: number; y1: number; first: number }

/** Finds each separate area where the mask equals `value`. Ids start at 1; 0 in `labels` means none. */
export function regionsOf({ width, height, data }: Mask, value: 0 | 1): { labels: Int32Array; regions: Region[] } {
  // Each row is cut into runs, and runs that touch the row above join its group.
  const starts: number[] = [];
  const ends: number[] = [];
  const parent: number[] = [];
  const root = (i: number) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!;
    return i;
  };
  let [above, aboveEnd] = [0, 0];
  for (let y = 0; y < height; y++) {
    const row = y * width;
    const from = starts.length;
    for (let x = 0; x < width; x++) {
      if (data[row + x] !== value) continue;
      const x0 = x;
      while (x < width && data[row + x] === value) x++;
      const run = starts.length;
      starts.push(row + x0);
      ends.push(row + x - 1);
      parent.push(run);
      while (above < aboveEnd && ends[above]! + width < row + x0) above++;
      for (let j = above; j < aboveEnd && starts[j]! + width < row + x; j++) {
        const [p, q] = [root(j), root(run)];
        if (p !== q) parent[Math.max(p, q)] = Math.min(p, q);
      }
    }
    [above, aboveEnd] = [from, starts.length];
  }
  const labels = new Int32Array(width * height);
  const regions: Region[] = [];
  const idOf = new Int32Array(starts.length);
  for (let i = 0; i < starts.length; i++) {
    const r = root(i);
    const [from, to] = [starts[i]!, ends[i]!];
    if (r === i) {
      idOf[i] = regions.length + 1;
      regions.push({ id: regions.length + 1, area: 0, x0: width, y0: height, x1: 0, y1: 0, first: from });
    }
    const region = regions[idOf[r]! - 1]!;
    const y = Math.floor(from / width);
    region.area += to - from + 1;
    region.x0 = Math.min(region.x0, from - y * width);
    region.x1 = Math.max(region.x1, to - y * width);
    region.y0 = Math.min(region.y0, y);
    region.y1 = Math.max(region.y1, y);
    labels.fill(region.id, from, to + 1);
  }
  return { labels, regions };
}

/** Thickness of what is drawn: for each pixel, the shorter of its row run and its column run. Returned smallest first. */
export function thicknesses(mask: Mask): number[] {
  const { width, height, data } = mask;
  const runs = (m: Mask) => {
    const out = new Uint16Array(m.data.length);
    for (let y = 0; y < m.height; y += 2) {
      let from = 0;
      for (let x = 0; x <= m.width; x++) {
        if (x < m.width && m.data[y * m.width + x]) continue;
        out.fill(x - from, y * m.width + from, y * m.width + x);
        from = x + 1;
      }
    }
    return out;
  };
  const across = runs(mask);
  const downwards = runs(transpose(mask));
  const found: number[] = [];
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      if (data[y * width + x]) found.push(Math.min(across[y * width + x]!, downwards[x * height + y]!));
    }
  }
  return found.sort((a, b) => a - b);
}

/** Walks round the outside of a region along pixel edges, clockwise. Holes inside it are ignored. */
export function outlineOf(labels: Int32Array, width: number, height: number, { id, first }: Region): Point[] {
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < width && y < height && labels[y * width + x] === id;
  const start = { x: first % width, y: Math.floor(first / width) };
  const points: Point[] = [];
  // Headings: 0 right, 1 down, 2 left, 3 up. The region is always on the right-hand side.
  const step = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
  const ahead = [[[0, -1], [0, 0]], [[0, 0], [-1, 0]], [[-1, 0], [-1, -1]], [[-1, -1], [0, -1]]] as const;
  let [x, y, heading] = [start.x, start.y, 0];
  do {
    const [left, right] = ahead[heading]!;
    let turn = 0;
    if (!inside(x + right[0], y + right[1])) turn = 1;
    else if (inside(x + left[0], y + left[1])) turn = 3;
    if (turn) {
      points.push({ x, y });
      heading = (heading + turn) % 4;
      if (turn === 1) continue; // Look again before moving: this may be a hairpin.
    }
    x += step[heading]![0];
    y += step[heading]![1];
  } while (x !== start.x || y !== start.y || heading !== 3);
  points.push({ x, y });
  return points;
}

/** Drops points that sit within `tolerance` of the line between their neighbours. */
export function simplify(points: Point[], tolerance: number): Point[] {
  if (points.length < 4) return points;
  const off = (p: Point, a: Point, b: Point) => {
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    return length === 0 ? Math.hypot(p.x - a.x, p.y - a.y) : Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / length;
  };
  const thin = (part: Point[]): Point[] => {
    const [a, b] = [part[0]!, part.at(-1)!];
    let [worst, at] = [0, 0];
    for (let i = 1; i < part.length - 1; i++) {
      const d = off(part[i]!, a, b);
      if (d > worst) [worst, at] = [d, i];
    }
    return worst <= tolerance ? [a, b] : [...thin(part.slice(0, at + 1)).slice(0, -1), ...thin(part.slice(at))];
  };
  const a = points[0]!;
  const far = points.reduce((best, p, i) => (Math.hypot(p.x - a.x, p.y - a.y) > Math.hypot(points[best]!.x - a.x, points[best]!.y - a.y) ? i : best), 0);
  return [...thin(points.slice(0, far + 1)).slice(0, -1), ...thin([...points.slice(far), a]).slice(0, -1)];
}

