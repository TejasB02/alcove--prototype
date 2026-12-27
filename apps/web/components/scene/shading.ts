import { CanvasTexture, SRGBColorSpace } from "three";
import type { Point } from "@alcove/core";

/**
 * Soft shading where light can't easily reach: into corners and under furniture. It is worked out per room instead of
 * for every frame, so it costs phones nothing.
 */
function shadingTexture(width: number, height: number, draw: (g: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(8, Math.round(width));
  canvas.height = Math.max(8, Math.round(height));
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, canvas.width, canvas.height);
  draw(g);
  const texture = new CanvasTexture(canvas);
  texture.channel = 1;
  texture.flipY = false;
  return texture;
}

/** Many thin layers build up a smooth edge. */
function softEdge(g: CanvasRenderingContext2D, path: () => void, reach: number, strength: number) {
  const layers = 16;
  g.lineJoin = "round";
  g.strokeStyle = `rgba(0, 0, 0, ${strength / layers})`;
  for (let i = 1; i <= layers; i++) {
    g.lineWidth = 2 * reach * (i / layers) ** 1.6;
    path();
    g.stroke();
  }
}

export function wallShading() {
  return shadingTexture(128, 128, (g) => {
    softEdge(g, () => { g.beginPath(); g.rect(0, 0, 128, 128); }, 58, 0.62);
  });
}

/** `outline` and `furniture` share the same corner. Heights up to a sofa's shade the floor most. */
export function floorShading(outline: Point[], furniture: Point[][]) {
  const [xs, ys] = [outline.map((p) => p.x), outline.map((p) => p.y)];
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  const [width, depth] = [Math.max(...xs) - left, Math.max(...ys) - top];
  const scale = 512 / Math.max(width, depth);
  const trace = (g: CanvasRenderingContext2D, path: Point[]) => {
    g.beginPath();
    path.forEach((p) => g.lineTo((p.x - left) * scale, (p.y - top) * scale));
    g.closePath();
  };
  return shadingTexture(width * scale, depth * scale, (g) => {
    softEdge(g, () => trace(g, outline), 700 * scale, 0.6);
    for (const piece of furniture) {
      softEdge(g, () => trace(g, piece), 320 * scale, 0.85);
      trace(g, piece);
      g.fillStyle = "rgba(0, 0, 0, 0.6)";
      g.fill();
    }
  });
}

/** What shows through a window: bright sky over soft, out-of-focus trees. */
export function outlook() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const g = canvas.getContext("2d")!;
  const sky = g.createLinearGradient(0, 0, 0, 256);
  sky.addColorStop(0, "#dbe8f4");
  sky.addColorStop(0.6, "#f7f9f8");
  sky.addColorStop(1, "#dfe6d2");
  g.fillStyle = sky;
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) {
    // Scattered, but the same every time.
    const [a, b, c] = [(i * 0.618) % 1, (i * 0.414) % 1, (i * 0.732) % 1];
    const [x, y, r] = [a * 280 - 12, 168 + b * 90 - c * 26, 14 + c * 30];
    const leaf = g.createRadialGradient(x, y, 0, x, y, r);
    leaf.addColorStop(0, `hsla(${88 + b * 30}, ${22 + c * 16}%, ${62 + a * 18}%, 0.55)`);
    leaf.addColorStop(1, "hsla(95, 25%, 75%, 0)");
    g.fillStyle = leaf;
    g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
