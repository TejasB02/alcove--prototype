import type { RoomKind } from "../types";

/** A word read from the image, with the box it was found in. */
export interface PlanWord { text: string; x: number; y: number; width: number; height: number }

export interface RoomText { name: string | null; kind: RoomKind; stated: { a: number; b: number } | null }

/** Checked in order, so "Kitchen / Living Room" counts as a living room and "Bathroom" is never a bedroom. */
const KINDS: [RoomKind, RegExp][] = [
  ["living", /\b(living|lounge|sitting|reception|family|drawing|snug)\b/i],
  ["bathroom", /\b(bath|bathroom|shower|en-?\s?suite|wc|w\.c\.?|toilet|cloak(room|s)?)\b/i],
  ["kitchen", /\b(kitchen(ette)?|kit)\b/i],
  ["dining", /\b(dining|diner|breakfast)\b/i],
  ["bedroom", /\b(bed(room)?s?|master|nursery)\b/i],
  ["study", /\b(study|office|library)\b/i],
  ["utility", /\b(utility|laundry|boot\s?room)\b/i],
  ["storage", /\b(store(room)?|storage|cupboard|cpd|cup|wardrobe|larder|pantry|airing|closet)\b/i],
  ["hall", /\b(hall(way)?|landing|corridor|lobby|entrance|porch|vestibule)\b/i],
  ["outside", /\b(balcony|terrace|garden|patio|garage|parking|deck|roof)\b/i],
];

const FOOT = "['’‘′`]";
const INCH = "(?:[\"”“″]|['’‘′`]{2})?";
const BY = "\\s*[xX×*]\\s*";
const METRES = new RegExp(`(\\d{1,2}[.,]\\d{1,2})\\s*m?${BY}(\\d{1,2}[.,]\\d{1,2})\\s*m?`);
const FEET = new RegExp(`(\\d{1,2})\\s*${FOOT}\\s*-?\\s*(\\d{1,2})?\\s*${INCH}${BY}(\\d{1,2})\\s*${FOOT}\\s*-?\\s*(\\d{1,2})?`);
const MILLIMETRES = new RegExp(`\\b(\\d{4,5})\\s*(?:mm)?${BY}(\\d{4,5})\\b`);
/** Also catches metres whose decimal point was too faint to read, such as "340m x 180m". */
const CENTIMETRES = new RegExp(`\\b(\\d{3})\\s*(?:cm|m)?${BY}(\\d{3})(?:\\b|m)`);

const believable = (a: number, b: number) => (Math.min(a, b) >= 500 && Math.max(a, b) <= 20_000 ? { a, b } : null);

/** Reads "4.27m x 3.66m", "14'0" x 12'0"", "4270 x 3660" and similar. Returns millimetres. */
export function readSize(printed: string): { a: number; b: number } | null {
  // "340m x 1.80m" has lost a decimal point.
  const text = printed.replace(/\b(\d)(\d\d)m\b/g, "$1.$2m");
  const metres = METRES.exec(text);
  if (metres) return believable(...([metres[1]!, metres[2]!].map((v) => Math.round(Number(v.replace(",", ".")) * 1000)) as [number, number]));
  const feet = FEET.exec(text);
  if (feet) {
    const mm = (ft: string, inches = "0") => Math.round((Number(ft) * 12 + Number(inches)) * 25.4);
    return believable(mm(feet[1]!, feet[2]), mm(feet[3]!, feet[4]));
  }
  const mm = MILLIMETRES.exec(text);
  if (mm) return believable(Number(mm[1]), Number(mm[2]));
  const cm = CENTIMETRES.exec(text);
  return cm ? believable(Number(cm[1]) * 10, Number(cm[2]) * 10) : null;
}

/** Puts words into the lines they were printed on, top to bottom. */
export function linesOf(words: PlanWord[]): string[] {
  const lines: { y: number; height: number; words: PlanWord[] }[] = [];
  for (const word of [...words].sort((a, b) => a.y + a.height / 2 - b.y - b.height / 2)) {
    const middle = word.y + word.height / 2;
    const line = lines.find((l) => Math.abs(l.y - middle) < Math.max(l.height, word.height) * 0.6);
    if (line) line.words.push(word);
    else lines.push({ y: middle, height: word.height, words: [word] });
  }
  return lines.map((l) => l.words.sort((a, b) => a.x - b.x).map((w) => w.text).join(" "));
}

const asTitle = (name: string) => (name === name.toUpperCase() && name.length > 3 ? name.charAt(0) + name.slice(1).toLowerCase() : name);

/** "BED ROOM 2", "Bed 2" and a badly read "Bed aoom" are all bedrooms. "Master bedroom" keeps its name. */
function bedroomName(name: string, lines: string[]): string {
  if (!/^bed/i.test(name)) return asTitle(name);
  const number = lines.map((l) => /\bbed(?:\s?\w?oom)?\s*(\d)\b(?!['’.,])/i.exec(l)?.[1] ?? /^\s*(\d)\s*$/.exec(l)?.[1]).find(Boolean);
  return number ? `Bedroom ${number}` : "Bedroom";
}

/** Makes sense of everything printed inside one room. */
export function describeRoom(words: PlanWord[]): RoomText {
  const lines = linesOf(words);
  const all = lines.join(" ");
  const stated = lines.map(readSize).find((s) => s !== null) ?? readSize(all);
  for (const [kind, pattern] of KINDS) {
    const line = lines.find((l) => pattern.test(l)) ?? (pattern.test(all) ? all : undefined);
    if (!line) continue;
    const beforeSize = line.replace(/\d+\s*['’‘′.,].*$/, "").replace(/[^\p{L}\d/&.\s-]/gu, " ").replace(/\s+/g, " ").trim();
    const name = (pattern.test(beforeSize) ? beforeSize : (pattern.exec(line)?.[0] ?? "")).slice(0, 32);
    return { name: kind === "bedroom" ? bedroomName(name, lines) : asTitle(name), kind, stated };
  }
  return { name: null, kind: "other", stated };
}
