"use client";

import { useState, type MouseEvent } from "react";
import { parseCm, roomCm, type Room } from "@alcove/core";
import { planSteps, usePlanTrace } from "@alcove/core/plan-trace";

export interface PlanImage { url: string; width: number; height: number }

export function PlanTracer({ image, onRoom, onCancel }: { image: PlanImage; onRoom: (room: Room) => void; onCancel: () => void }) {
  const trace = usePlanTrace();
  const [length, setLength] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  // Keeps marks the same size on screen whatever the image's resolution.
  const unit = Math.max(image.width, image.height) / 100;
  const { title, help } = planSteps[trace.step];

  function tap(e: MouseEvent<SVGSVGElement>) {
    const matrix = e.currentTarget.getScreenCTM();
    if (!matrix) return;
    const { x, y } = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
    if (x >= 0 && y >= 0 && x <= image.width && y <= image.height) trace.tap({ x, y });
  }

  function finish() {
    const mm = parseCm(length, roomCm);
    if (mm === null) {
      setProblem(`Enter a length between ${roomCm.min} and ${roomCm.max} cm.`);
      return;
    }
    const result = trace.finish(mm);
    if ("room" in result) onRoom(result.room);
    else setProblem(result.problem);
  }

  return (
    <main className="tracer">
      <div className="toolbar">
        <h1>{title}</h1>
        <span>{help}</span>
        {trace.step === "length" ? (
          <>
            <input aria-label="Length of the highlighted wall in centimetres" placeholder="Length, cm" inputMode="decimal" value={length} onChange={(e) => setLength(e.target.value)} />
            <button className="primary" onClick={finish}>Use this room</button>
          </>
        ) : (
          <>
            <button onClick={trace.undo} disabled={!trace.canUndo}>Undo</button>
            <button className="primary" onClick={trace.next} disabled={!trace.canContinue}>Next</button>
          </>
        )}
        <button onClick={() => { trace.startAgain(); setProblem(null); }}>Start again</button>
        <button onClick={onCancel}>Cancel</button>
        {problem && <span role="alert" className="warning">{problem}</span>}
      </div>
      <svg data-testid="plan" viewBox={`0 0 ${image.width} ${image.height}`} onClick={tap} className={trace.step === "length" ? undefined : "marking"}>
        <image href={image.url} width={image.width} height={image.height} />
        <polygon points={trace.corners.map((c) => `${c.x},${c.y}`).join(" ")} fill="#2b74d1" fillOpacity={0.15} stroke="#2b74d1" strokeWidth={unit / 3} />
        {trace.corners.map((c, i) => <circle key={i} cx={c.x} cy={c.y} r={unit * 0.7} fill="#2b74d1" />)}
        {trace.doors.map((d, i) => <line key={i} {...d} stroke="#c23616" strokeWidth={unit} />)}
        {trace.halfDoor && <circle cx={trace.halfDoor.x} cy={trace.halfDoor.y} r={unit * 0.7} fill="#c23616" />}
        {trace.scaleWall && <line {...trace.scaleWall} stroke="#e08a00" strokeWidth={unit} />}
      </svg>
    </main>
  );
}
