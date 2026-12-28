"use client";

import { useState, type PointerEvent } from "react";
import { palette, parseCm, roomCm, type Point, type Room } from "@alcove/core";
import { planSteps, type PlanStep } from "@alcove/core/plan-trace";
import type { PlanImage } from "@/lib/readPlan";
import { useShell } from "./AppShell";
import { Icon } from "./Icon";

/** How close a press must be to pick up a corner, in screen pixels. */
const GRAB_PX = 22;

/** A mark being placed, or a corner being moved, while the finger or mouse is still down. */
interface Mark { at: Point; corner: number | null; from: Point; onLeft: boolean }

const steps = Object.keys(planSteps) as PlanStep[];

export function PlanTracer({ image, onRoom, onCancel }: { image: PlanImage; onRoom: (room: Room) => void; onCancel: () => void }) {
  const { trace } = useShell();
  const [length, setLength] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [mark, setMark] = useState<Mark | null>(null);
  // Keeps marks the same size on screen whatever the image's resolution.
  const unit = Math.max(image.width, image.height) / 100;
  const { title, help } = planSteps[trace.step];

  function pointAt(e: PointerEvent<SVGSVGElement>): Point {
    const { x, y } = new DOMPoint(e.clientX, e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse());
    return { x: Math.min(image.width, Math.max(0, x)), y: Math.min(image.height, Math.max(0, y)) };
  }

  /** Pressing near a corner picks it up; pressing anywhere else starts a new mark. */
  function press(e: PointerEvent<SVGSVGElement>) {
    if (trace.step === "length" || !e.isPrimary || e.button !== 0) return;
    const at = pointAt(e);
    const reach = GRAB_PX / e.currentTarget.getScreenCTM()!.a;
    const near = trace.corners.findIndex((c) => Math.hypot(c.x - at.x, c.y - at.y) < reach);
    const corner = trace.step === "corners" && near >= 0 ? near : null;
    e.currentTarget.setPointerCapture(e.pointerId);
    setMark({ at: corner === null ? at : trace.corners[corner]!, corner, from: at, onLeft: e.clientX < window.innerWidth / 2 });
  }

  function drag(e: PointerEvent<SVGSVGElement>) {
    if (!mark) return;
    const at = pointAt(e);
    // A picked-up corner keeps its distance from the finger, so it doesn't jump.
    const start = mark.corner === null ? mark.from : trace.corners[mark.corner]!;
    setMark({ ...mark, at: { x: start.x + at.x - mark.from.x, y: start.y + at.y - mark.from.y }, onLeft: e.clientX < window.innerWidth / 2 });
  }

  function release() {
    if (!mark) return;
    if (mark.corner === null) trace.tap(mark.at);
    else trace.moveCorner(mark.corner, mark.at);
    setMark(null);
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

  const corners = mark?.corner == null ? trace.corners : trace.corners.map((c, i) => (i === mark.corner ? mark.at : c));
  // Amber marks what's being worked on now.
  const drawing = (
    <>
      <image href={image.url} width={image.width} height={image.height} />
      <polygon points={corners.map((c) => `${c.x},${c.y}`).join(" ")} fill={palette.brass} fillOpacity={0.22} stroke={palette.coral} strokeWidth={unit / 3} />
      {corners.map((c, i) => <circle key={i} cx={c.x} cy={c.y} r={unit * 0.7} fill={palette.coral} />)}
      {trace.doors.map((d, i) => <line key={i} {...d} stroke={trace.step === "length" ? palette.ivory : palette.amber} strokeWidth={unit} />)}
      {trace.halfDoor && <circle cx={trace.halfDoor.x} cy={trace.halfDoor.y} r={unit * 0.7} fill={palette.amber} />}
      {trace.scaleWall && <line {...trace.scaleWall} stroke={palette.amber} strokeWidth={unit} />}
      {mark && mark.corner === null && <circle cx={mark.at.x} cy={mark.at.y} r={unit * 0.7} fill={palette.amber} />}
    </>
  );

  return (
    <main className="tracer">
      <header className="tracer-head">
        <button className="icon-button" aria-label="Back" title="Back" onClick={onCancel}><Icon name="back" /></button>
        <div className="tracer-title">
          <p>Step {steps.indexOf(trace.step) + 1} of {steps.length}</p>
          <h1>{title}</h1>
          <p>{help}{trace.step === "corners" && " Hold and slide to place one exactly, or drag a corner to move it."}</p>
        </div>
        <div className="row">
          {trace.step === "length" ? (
            <>
              <input className="wide" aria-label="Length of the highlighted wall in centimetres" placeholder="Length, cm" inputMode="decimal" value={length} onChange={(e) => setLength(e.target.value)} />
              <button className="primary" onClick={finish}>Use this room</button>
            </>
          ) : (
            <>
              <button onClick={trace.undo} disabled={!trace.canUndo}><Icon name="undo" size={18} /> Undo</button>
              <button className="primary" onClick={trace.next} disabled={!trace.canContinue}>Next</button>
            </>
          )}
          <button onClick={() => { trace.startAgain(); setProblem(null); }}>Start again</button>
        </div>
        {problem && <p role="alert">{problem}</p>}
      </header>
      <div className="tracer-plan">
        <svg
          data-testid="plan"
          viewBox={`0 0 ${image.width} ${image.height}`}
          className={trace.step === "length" ? undefined : "marking"}
          onPointerDown={press}
          onPointerMove={drag}
          onPointerUp={release}
          onPointerCancel={() => setMark(null)}
        >
          {drawing}
        </svg>
        {mark && (
          // Shows what is under the fingertip.
          <svg className={`loupe ${mark.onLeft ? "right" : "left"}`} viewBox={`${mark.at.x - 6 * unit} ${mark.at.y - 6 * unit} ${12 * unit} ${12 * unit}`} aria-hidden="true">
            {drawing}
            <path d={`M${mark.at.x - 6 * unit} ${mark.at.y}h${12 * unit}M${mark.at.x} ${mark.at.y - 6 * unit}v${12 * unit}`} stroke={palette.claret} strokeWidth={unit / 12} />
          </svg>
        )}
      </div>
    </main>
  );
}
