import { describeRoom, type GrayImage, type PlanReading, type PlanWord, type Point } from "@alcove/core";

export interface PlanImage { url: string; width: number; height: number }
export type ReadingStage = "words" | "rooms" | "names";

/** Big enough to tell walls from lines, small enough to be quick. */
const PLAN_PX = { least: 1100, most: 1400 };
/** Small print needs more detail than walls do. */
const WORDS_PX = 2600;
const SUREST = 30;

async function drawn(image: PlanImage, scale: number): Promise<HTMLCanvasElement> {
  const picture = new Image();
  picture.src = image.url;
  await picture.decode();
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const g = canvas.getContext("2d", { willReadFrequently: true })!;
  // Transparent plans are drawn to be seen on white.
  g.fillStyle = "#fff";
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.imageSmoothingQuality = "high";
  g.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function greyOf(canvas: HTMLCanvasElement): GrayImage {
  const { width, height } = canvas;
  const { data } = canvas.getContext("2d")!.getImageData(0, 0, width, height);
  const grey = new Uint8Array(width * height);
  for (let i = 0; i < grey.length; i++) grey[i] = 0.299 * data[i * 4]! + 0.587 * data[i * 4 + 1]! + 0.114 * data[i * 4 + 2]!;
  return { width, height, data: grey };
}

type Reader = Awaited<ReturnType<typeof startReader>>;

async function startReader() {
  const { createWorker, PSM } = await import("tesseract.js");
  const reader = await createWorker("eng", 1, { workerPath: "/ocr/worker.min.js", corePath: "/ocr", langPath: "/ocr", workerBlobURL: false });
  await reader.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
  return reader;
}

/** Reads the printed words. Positions are in pixels of the canvas. */
async function wordsOn(canvas: HTMLCanvasElement, reader: Reader): Promise<PlanWord[]> {
  const { data } = await reader.recognize(canvas, {}, { blocks: true, text: false });
  const words = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words)));
  return words.filter((w) => w.confidence > SUREST).map(({ text, bbox: { x0, y0, x1, y1 } }) => ({ text, x: x0, y: y0, width: x1 - x0, height: y1 - y0 }));
}

/** Different plans need different sizes and strengths of print, so these are tried in turn. */
const LOOKS = [{ zoom: 1, contrast: 2.1, black: 60 }, { zoom: 0.7, contrast: 4, black: 70 }];

/** One room by itself, with pale tiles and shading turned white so that only print is left. */
function closeUp(plan: HTMLCanvasElement, outline: Point[], { zoom, contrast, black }: (typeof LOOKS)[number]): HTMLCanvasElement {
  const [xs, ys] = [outline.map((p) => p.x), outline.map((p) => p.y)];
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  const [width, height] = [Math.max(...xs) - left, Math.max(...ys) - top];
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [Math.round(width * zoom), Math.round(height * zoom)];
  const g = canvas.getContext("2d", { willReadFrequently: true })!;
  g.imageSmoothingQuality = "high";
  g.drawImage(plan, left, top, width, height, 0, 0, canvas.width, canvas.height);
  const picture = g.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < picture.data.length; i += 4) {
    const grey = 0.299 * picture.data[i]! + 0.587 * picture.data[i + 1]! + 0.114 * picture.data[i + 2]!;
    picture.data.fill(Math.max(0, Math.min(255, (grey - black) * contrast)), i, i + 3);
  }
  g.putImageData(picture, 0, 0);
  return canvas;
}

function findRooms(image: GrayImage, words: PlanWord[], signal: AbortSignal): Promise<PlanReading | null> {
  const worker = new Worker(new URL("./plan.worker.ts", import.meta.url), { type: "module" });
  return new Promise<PlanReading | null>((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<PlanReading | null>) => resolve(data);
    worker.onerror = () => reject(new Error("The plan reader stopped."));
    signal.addEventListener("abort", () => reject(signal.reason));
    worker.postMessage({ image, words }, [image.data.buffer as ArrayBuffer]);
  }).finally(() => worker.terminate());
}

/** Finds the rooms in a floor plan. Everything happens in this browser. Resolves to null when no rooms can be made out. */
export async function readPlanImage(image: PlanImage, onStage: (stage: ReadingStage) => void, signal: AbortSignal): Promise<PlanReading | null> {
  onStage("words");
  const longest = Math.max(image.width, image.height);
  const large = Math.min(3, WORDS_PX / longest);
  const canvas = await drawn(image, large);
  // The rooms can still be found when the words can't.
  const reader = await startReader().catch(() => null);
  try {
    const words = reader ? await wordsOn(canvas, reader).catch(() => []) : [];
    signal.throwIfAborted();
    onStage("rooms");
    const small = longest > PLAN_PX.most ? PLAN_PX.most / longest : longest < PLAN_PX.least ? Math.min(2, PLAN_PX.least / longest) : 1;
    const by = small / large;
    const onPlan = words.map((w) => ({ text: w.text, x: w.x * by, y: w.y * by, width: w.width * by, height: w.height * by }));
    const reading = await findRooms(greyOf(await drawn(image, small)), onPlan, signal);
    if (!reading) return null;

    // Back to pixels of the original image.
    const back = (v: number) => v / small;
    const rooms = reading.rooms.map((r) => ({ ...r, outline: r.outline.map((p) => ({ x: back(p.x), y: back(p.y) })) }));
    if (reader && rooms.some((r) => !r.name)) onStage("names");
    for (const room of rooms) {
      if (room.name || !reader) continue;
      const outline = room.outline.map((p) => ({ x: p.x * large, y: p.y * large }));
      for (const look of LOOKS) {
        const { name, kind } = describeRoom(await wordsOn(closeUp(canvas, outline, look), reader).catch(() => []));
        signal.throwIfAborted();
        if (!name) continue;
        Object.assign(room, { name, kind });
        break;
      }
    }
    return {
      ...reading,
      mmPerPixel: reading.mmPerPixel * small,
      rooms,
      openings: reading.openings.map((o) => ({ ...o, x1: back(o.x1), y1: back(o.y1), x2: back(o.x2), y2: back(o.y2), thickness: back(o.thickness) })),
    };
  } finally {
    await reader?.terminate();
  }
}
