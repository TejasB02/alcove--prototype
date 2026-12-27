"use client";

import { useEffect, useState, type ChangeEvent } from "react";
import { parseCm, roomCm, roomFromMeasurements, type Room } from "@alcove/core";
import { Logo, LogoMark } from "./Logo";
import { PlanTracer, type PlanImage } from "./PlanTracer";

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

/** The ways to describe a room in a browser. Camera scanning is in the phone app. */
export function RoomSetup({ onRoom, onCancel }: { onRoom: (room: Room) => void; onCancel: () => void }) {
  const [plan, setPlan] = useState<PlanImage | null>(null);
  const [width, setWidth] = useState("");
  const [depth, setDepth] = useState("");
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

  function useTypedSize() {
    const [w, d] = [parseCm(width, roomCm), parseCm(depth, roomCm)];
    if (w === null || d === null) setError(`Enter a width and length between ${roomCm.min} and ${roomCm.max} cm.`);
    else onRoom(roomFromMeasurements(w, d));
  }

  if (plan) return <PlanTracer image={plan} onRoom={onRoom} onCancel={() => setPlan(null)} />;

  return (
    <div className="setup">
      <div className="setup-brand">
        <LogoMark />
        <Logo />
        <p>Independent furniture, true to scale</p>
      </div>
      <main>
        <h1>Set up your room</h1>
        <section>
          <h2>From a floor plan</h2>
          <p>Choose an image of the plan, such as one from the property listing. It stays on your device.</p>
          <label className="button primary">
            Choose a floor plan
            <input type="file" accept="image/*" aria-label="Floor plan image" onChange={choosePlan} />
          </label>
        </section>
        <section>
          <h2>From a tape measure</h2>
          <p>This works for rectangular rooms.</p>
          <div className="row">
            <label>
              Width
              <span className="measure"><input aria-label="Room width in centimetres" inputMode="decimal" value={width} onChange={(e) => setWidth(e.target.value)} /> cm</span>
            </label>
            <label>
              Length
              <span className="measure"><input aria-label="Room length in centimetres" inputMode="decimal" value={depth} onChange={(e) => setDepth(e.target.value)} /> cm</span>
            </label>
            <button onClick={useTypedSize}>Use this size</button>
          </div>
        </section>
        {error && <p role="alert" className="warning">{error}</p>}
        <button className="quiet" onClick={onCancel}>Back to the room</button>
      </main>
    </div>
  );
}
