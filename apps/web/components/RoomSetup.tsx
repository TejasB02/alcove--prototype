"use client";

import { useEffect, useState, type ChangeEvent } from "react";
import { parseCm, roomCm, roomFromMeasurements, type Room } from "@alcove/core";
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
    <main className="setup">
      <h1>Set up your room</h1>
      <section>
        <h2>Use a floor plan</h2>
        <p>Choose an image of the plan, such as one from the property listing. It stays on your device.</p>
        <input type="file" accept="image/*" aria-label="Floor plan image" onChange={choosePlan} />
      </section>
      <section>
        <h2>Type the size</h2>
        <div className="row">
          <input aria-label="Room width in centimetres" placeholder="Width, cm" inputMode="decimal" value={width} onChange={(e) => setWidth(e.target.value)} />
          <input aria-label="Room length in centimetres" placeholder="Length, cm" inputMode="decimal" value={depth} onChange={(e) => setDepth(e.target.value)} />
          <button className="primary" onClick={useTypedSize}>Use this size</button>
        </div>
      </section>
      {error && <p role="alert" className="warning">{error}</p>}
      <button onClick={onCancel}>Cancel</button>
    </main>
  );
}
