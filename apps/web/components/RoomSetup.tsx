"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { cutOutCm, palette, parseCm, roomCm, roomCorners, roomFromMeasurements, type MissingCorner, type Room } from "@alcove/core";
import { extent, sampleSaved, useRoom } from "@alcove/core/store";
import { openOverlay, useOverlay } from "@/lib/overlay";
import type { PlanImage } from "@/lib/readPlan";
import { AppHeader } from "./AppHeader";
import { useShell } from "./AppShell";
import { Icon } from "./Icon";
import { PlanReview } from "./PlanReview";
import { PlanTracer } from "./PlanTracer";

/** The narrowest an L-shaped room can be beside its cut-out. */
const NARROWEST_MM = 500;
const cornerNames: Record<MissingCorner["corner"], string> = { "top left": "Top left", "top right": "Top right", "bottom right": "Bottom right", "bottom left": "Bottom left" };

async function readImage(file: File): Promise<PlanImage> {
  const url = URL.createObjectURL(file);
  const image = new window.Image();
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
  const problem = tried && typeof result === "string" ? result : null;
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
      {problem && <p role="alert" className="warning">{problem}</p>}
      <button type="submit" className="primary">Use this size <Icon name="next" /></button>
    </form>
  );
}

/** Where everyone starts: the ways to describe a home in a browser. Camera scanning is in the phone app. */
export function RoomSetup() {
  const router = useRouter();
  const step = useOverlay("step");
  const { draft, setDraft, trace, notify, ready } = useShell();
  const { home, activeRoom, isOwnRoom, placements, layouts, setHome, setRoom, restore } = useRoom();
  const [error, setError] = useState<string | null>(null);
  const [isOver, setIsOver] = useState(false);

  async function choosePlan(file: File | undefined) {
    if (!file) return;
    setError(null);
    try {
      const image = await readImage(file);
      setDraft(() => ({ image, found: null, checked: "", width: "" }));
      trace.startAgain();
      openOverlay("step", "plan");
    } catch {
      setError("That file isn't an image we can open. If it's a PDF, take a screenshot of the plan.");
    }
  }

  /** Replacing a home can be undone, so nobody loses their furniture by looking at another plan. */
  function moveIn(change: () => void, view = "") {
    const hadHome = isOwnRoom;
    change();
    router.push(`/room${view}`);
    if (hadHome) notify("Your last home was replaced.", true);
  }

  if (draft && step === "trace") {
    return (
      <div className="screen">
        <AppHeader step={0} />
        <PlanTracer image={draft.image} onRoom={(room) => moveIn(() => setRoom(room))} onCancel={() => router.back()} />
      </div>
    );
  }
  if (draft && step === "plan") {
    return (
      <div className="screen">
        <AppHeader step={0} />
        <PlanReview
          key={draft.image.url}
          draft={draft}
          onHome={(next) => moveIn(() => setHome(next), "?view=walk")}
          onTrace={() => router.push("/?step=trace")}
          onCancel={() => router.back()}
        />
      </div>
    );
  }

  const pieces = placements.length + Object.entries(layouts).reduce((sum, [id, layout]) => sum + (id === activeRoom ? 0 : layout.placements.length), 0);
  return (
    <div className="screen">
      <AppHeader step={0} />
      <main className="setup">
        <div className="setup-picture">
          <div><span><Image src="/setup.webp" alt="A living room furnished in Alcove+" fill sizes="(max-width: 1000px) 100vw, 45vw" preload /></span></div>
        </div>
        <div className="setup-choices">
          <div>
            <h1>Set up your home</h1>
            <p className="lead">Then try furniture in it at its real size, before you buy.</p>
          </div>

          {ready && isOwnRoom && (
            <Link className="option continue" href="/room">
              <Icon name="room" size={28} />
              <span>
                <strong>Carry on with your home</strong>
                <span className="muted">{home.rooms.length === 1 ? "1 room" : `${home.rooms.length} rooms`}, {pieces === 1 ? "1 piece" : `${pieces} pieces`} of furniture. Saved on this device.</span>
              </span>
              <Icon name="next" />
            </Link>
          )}

          <section className="option-form">
            <h2>Use a floor plan</h2>
            <p className="muted">We find the rooms, doors and windows, and read the sizes. The picture stays on your device.</p>
            <label
              className={`drop ${isOver ? "is-over" : ""}`}
              onDragOver={(e) => { e.preventDefault(); setIsOver(true); }}
              onDragLeave={() => setIsOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsOver(false);
                choosePlan(e.dataTransfer.files[0]);
              }}
            >
              <Icon name="upload" size={28} />
              <strong>Choose a floor plan</strong>
              <span className="muted">A picture from the property listing works well</span>
              <input
                type="file"
                accept="image/*"
                aria-label="Floor plan image"
                onChange={(e) => {
                  choosePlan(e.target.files?.[0]);
                  // Lets the same picture be chosen again after going back.
                  e.target.value = "";
                }}
              />
            </label>
            {error && <p role="alert" className="warning">{error}</p>}
          </section>

          <section className="option-form">
            <h2>Type the size of one room</h2>
            <TypedSize onRoom={(room) => moveIn(() => setRoom(room))} />
            <p className="muted phone-only">Browsers can't scan rooms. The Alcove+ app can, on an iPhone Pro, an iPad Pro or an Android phone with AR.</p>
          </section>

          <button className="option" onClick={() => (isOwnRoom ? moveIn(() => restore(sampleSaved())) : router.push("/room"))}>
            <Icon name="sofa" size={28} />
            <span>
              <strong>Look round a sample flat</strong>
              <span className="muted">Five rooms, ready to furnish</span>
            </span>
            <Icon name="next" />
          </button>
        </div>
      </main>
    </div>
  );
}
