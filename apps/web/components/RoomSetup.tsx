"use client";

import { useEffect, useState, type ChangeEvent } from "react";
import { cutOutCm, palette, parseCm, roomCm, roomCorners, roomFromMeasurements, type Home, type MissingCorner, type Room } from "@alcove/core";
import { extent } from "@alcove/core/store";
import { Logo, LogoMark } from "./Logo";
import type { PlanImage } from "@/lib/readPlan";
import { PlanReview } from "./PlanReview";
import { PlanTracer } from "./PlanTracer";

/** The narrowest an L-shaped room can be beside its cut-out. */
const NARROWEST_MM = 500;
const cornerNames: Record<MissingCorner["corner"], string> = { "top left": "Top left", "top right": "Top right", "bottom right": "Bottom right", "bottom left": "Bottom left" };

async function readImage(file: File): Promise<PlanImage> {
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
  return { url, width: image.naturalWidth, height: image.naturalHeight };
}

function CmField({ label, name, value, onChange }: { label: string; name: string; value: string; onChange: (value: string) => void }) {
  return (
    <label>
      {label}
      <span className="measure"><input aria-label={`${name} in centimetres`} inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} /> cm</span>
    </label>
  );
}

/** Draws the room as it is typed, so a wrong number is obvious before it is used. */
function Preview({ room }: { room: Room }) {
  const { width, depth } = extent(room);
  const edge = Math.max(width, depth) / 40;
  return (
    <svg className="preview" viewBox={`${-edge} ${-edge} ${width + 2 * edge} ${depth + 2 * edge}`} role="img" aria-label="The shape of your room">
      <polygon points={room.outline.map((p) => `${p.x},${p.y}`).join(" ")} fill={palette.paper} stroke={palette.navy} strokeWidth={edge} />
    </svg>
  );
}

function TypedSize({ onRoom }: { onRoom: (room: Room) => void }) {
  const [lShaped, setLShaped] = useState(false);
  const [width, setWidth] = useState("");
  const [depth, setDepth] = useState("");
  const [corner, setCorner] = useState<MissingCorner["corner"]>("bottom right");
  const [cutWidth, setCutWidth] = useState("");
  const [cutDepth, setCutDepth] = useState("");
  const [tried, setTried] = useState(false);

  function measure(): Room | string {
    const [w, d] = [parseCm(width, roomCm), parseCm(depth, roomCm)];
    if (w === null || d === null) return `Enter a width and length between ${roomCm.min} and ${roomCm.max} cm.`;
    if (!lShaped) return roomFromMeasurements(w, d);
    const [cw, cd] = [parseCm(cutWidth, cutOutCm), parseCm(cutDepth, cutOutCm)];
    if (cw === null || cd === null) return "Enter the width and length of the missing corner.";
    if (cw > w - NARROWEST_MM || cd > d - NARROWEST_MM) return `The missing corner must leave at least ${NARROWEST_MM / 10} cm of room beside it.`;
    return roomFromMeasurements(w, d, { corner, width: cw, depth: cd });
  }

  const result = measure();
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (typeof result === "string") setTried(true);
        else onRoom(result);
      }}
    >
      <fieldset className="choice">
        <legend>Shape</legend>
        <label><input type="radio" name="shape" checked={!lShaped} onChange={() => setLShaped(false)} /> Rectangle</label>
        <label><input type="radio" name="shape" checked={lShaped} onChange={() => setLShaped(true)} /> L-shape</label>
      </fieldset>
      <div className="row">
        <CmField label={lShaped ? "Widest" : "Width"} name="Room width" value={width} onChange={setWidth} />
        <CmField label={lShaped ? "Longest" : "Length"} name="Room length" value={depth} onChange={setDepth} />
      </div>
      {lShaped && (
        <>
          <fieldset className="choice">
            <legend>Missing corner</legend>
            {roomCorners.map((c) => (
              <label key={c}><input type="radio" name="corner" checked={corner === c} onChange={() => setCorner(c)} /> {cornerNames[c]}</label>
            ))}
          </fieldset>
          <div className="row">
            <CmField label="Its width" name="Missing corner width" value={cutWidth} onChange={setCutWidth} />
            <CmField label="Its length" name="Missing corner length" value={cutDepth} onChange={setCutDepth} />
          </div>
        </>
      )}
      {typeof result !== "string" && <Preview room={result} />}
      {tried && typeof result === "string" && <p role="alert" className="warning">{result}</p>}
      <button type="submit">Use this size</button>
    </form>
  );
}

/** The ways to describe a room in a browser. Camera scanning is in the phone app. */
export function RoomSetup({ onHome, onRoom, onCancel }: { onHome: (home: Home) => void; onRoom: (room: Room) => void; onCancel: () => void }) {
  const [plan, setPlan] = useState<PlanImage | null>(null);
  const [byHand, setByHand] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (plan) return () => URL.revokeObjectURL(plan.url);
  }, [plan]);

  async function choosePlan(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      setPlan(await readImage(file));
    } catch {
      setError("That file isn't an image we can open. If it's a PDF, take a screenshot of the plan.");
    }
  }

  function choosePlanAgain() {
    setPlan(null);
    setByHand(false);
  }

  if (plan && byHand) return <PlanTracer image={plan} onRoom={onRoom} onCancel={choosePlanAgain} />;
  if (plan) return <PlanReview image={plan} onHome={onHome} onTrace={() => setByHand(true)} onCancel={choosePlanAgain} />;

  return (
    <div className="setup">
      <div className="setup-brand">
        <LogoMark />
        <Logo />
        <p>Independent furniture, true to scale</p>
      </div>
      <main>
        <h1>Set up your home</h1>
        <section>
          <h2>From a floor plan</h2>
          <p>Choose a picture of the plan, such as the one from the property listing. We find the rooms, doors and windows, and read the sizes. It stays on your device.</p>
          <label className="button primary">
            Choose a floor plan
            <input type="file" accept="image/*" aria-label="Floor plan image" onChange={choosePlan} />
          </label>
          {error && <p role="alert" className="warning">{error}</p>}
        </section>
        <section>
          <h2>One room, from a tape measure</h2>
          <TypedSize onRoom={onRoom} />
        </section>
        <section className="phone-only">
          <h2>With your camera</h2>
          <p>Browsers can't scan rooms. Camera scanning is in the Alcove+ app, on an iPhone Pro, an iPad Pro or an Android phone with AR.</p>
        </section>
        <button className="quiet" onClick={onCancel}>Go back</button>
      </main>
    </div>
  );
}
