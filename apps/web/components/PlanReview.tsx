"use client";

import { useEffect, useMemo, useState } from "react";
import { describeRoom, homeFromPlan, joinRooms, parseCm, removeRoom, roomCm, roomIn, type Home, type PlanReading, type RoomKind } from "@alcove/core";
import { extent } from "@alcove/core/store";
import { readPlanImage, type ReadingStage } from "@/lib/readPlan";
import { cm } from "@/lib/words";
import { useShell, type PlanDraft } from "./AppShell";
import { Icon } from "./Icon";

const stages: Record<ReadingStage, string> = { words: "Reading the room names and sizes", rooms: "Finding the walls, doors and windows", names: "Taking a closer look at each room" };
const scaleNotes: Record<PlanReading["scaleFrom"], string> = {
  sizes: "Sizes come from the measurements printed on your plan.",
  doors: "No sizes were printed on this plan, so we judged them from the doors, which are usually 76 cm wide. Check one room below.",
  guess: "We couldn't tell how big this home is. Type the width of one room below and the rest will follow.",
};
const openingNames = { door: "Doors", window: "Windows", opening: "Archways" };

const kindOf = (name: string, before: RoomKind): RoomKind => {
  const { kind } = describeRoom([{ text: name, x: 0, y: 0, width: 1, height: 1 }]);
  return kind === "other" ? before : kind;
};

interface Props { draft: PlanDraft; onHome: (home: Home) => void; onTrace: () => void; onCancel: () => void }

/** Reads the plan by itself, then shows what it found so mistakes can be put right before walking in. */
export function PlanReview({ draft, onHome, onTrace, onCancel }: Props) {
  const { setDraft } = useShell();
  const [stage, setStage] = useState<ReadingStage>("words");
  const [failed, setFailed] = useState(false);
  const { image, checked, width } = draft;
  const { reading, home } = draft.found ?? { reading: null, home: null };
  const isRead = draft.found !== null;
  const change = (changes: Partial<PlanDraft>) => setDraft((now) => now && { ...now, ...changes });
  const setHome = (next: Home) => change({ found: { reading: reading!, home: next } });

  useEffect(() => {
    if (isRead) return;
    setFailed(false);
    const stop = new AbortController();
    readPlanImage(image, setStage, stop.signal).then(
      (found) => {
        if (stop.signal.aborted) return;
        const next = found && homeFromPlan(found);
        if (!next || next.rooms.length === 0) return setFailed(true);
        setDraft((now) => now && { ...now, found: { reading: found, home: next }, checked: next.rooms[0]!.id });
      },
      () => { if (!stop.signal.aborted) setFailed(true); },
    );
    return () => stop.abort();
  }, [image, isRead, setDraft]);

  // Where the home sits on the picture.
  const place = useMemo(() => {
    if (!reading) return null;
    const points = reading.rooms.flatMap((r) => r.outline);
    return { left: Math.min(...points.map((p) => p.x)), top: Math.min(...points.map((p) => p.y)), scale: reading.mmPerPixel };
  }, [reading]);

  if (failed) {
    return (
      <main className="reading">
        <h1>We couldn't make out the rooms</h1>
        <p>Plans with solid dark walls work best. A clearer picture of the plan may help, or you can mark one room yourself.</p>
        <div className="row">
          <button className="primary" onClick={onCancel}>Try another picture</button>
          <button onClick={onTrace}>Mark one room by hand</button>
        </div>
      </main>
    );
  }
  if (!home || !reading || !place) {
    return (
      <main className="reading">
        <figure className="scanning">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={image.url} alt="Your floor plan" />
        </figure>
        <h1>Reading your plan</h1>
        <p role="status">{stages[stage]}</p>
        <button onClick={onCancel}>Cancel</button>
      </main>
    );
  }

  const rename = (id: string, name: string) =>
    setHome({ ...home, rooms: home.rooms.map((r) => (r.id === id ? { ...r, name, kind: kindOf(name, r.kind) } : r)) });
  const typed = parseCm(width, roomCm);
  const room = roomIn(home, checked);
  const correction = typed === null ? 1 : typed / extent(room).width;

  function finish() {
    const by = (v: number) => Math.round(v * correction);
    onHome({
      ...home!,
      rooms: home!.rooms.map((r, i) => ({ ...r, name: r.name.trim() || `Room ${i + 1}`, outline: r.outline.map((p) => ({ x: by(p.x), y: by(p.y) })) })),
      openings: home!.openings.map((o) => ({ ...o, x1: by(o.x1), y1: by(o.y1), x2: by(o.x2), y2: by(o.y2), thickness: by(o.thickness) })),
    });
  }

  const toPicture = `translate(${place.left} ${place.top}) scale(${1 / place.scale})`;
  const nameSize = Math.max(image.width, image.height) * place.scale * 0.02;
  const joins = home.openings.filter((o) => o.kind === "opening" && o.rooms[1] !== null);
  const counts = (["door", "window", "opening"] as const).map((kind) => ({ kind, count: home.openings.filter((o) => o.kind === kind).length })).filter((c) => c.count > 0);

  return (
    <main className="review">
      <header className="tracer-head">
        <button className="icon-button" aria-label="Back" title="Back" onClick={onCancel}><Icon name="back" /></button>
        <div className="tracer-title">
          <h1>We found {home.rooms.length === 1 ? "one room" : `${home.rooms.length} rooms`}</h1>
          <p>{scaleNotes[reading.scaleFrom]}</p>
        </div>
        <div className="row">
          <button className="primary" onClick={finish}>Walk in <Icon name="next" /></button>
        </div>
      </header>
      <div className="review-body">
        <figure className="review-plan">
          <svg data-testid="review-plan" viewBox={`0 0 ${image.width} ${image.height}`} role="img" aria-label="Your plan, with the rooms we found">
            <image href={image.url} width={image.width} height={image.height} />
            <g transform={toPicture}>
              {home.rooms.map((r) => (
                <polygon key={r.id} className={`kind-${r.kind}`} points={r.outline.map((p) => `${p.x},${p.y}`).join(" ")} />
              ))}
              {home.openings.map((o) => <line key={o.id} className={`mark-${o.kind}`} x1={o.x1} y1={o.y1} x2={o.x2} y2={o.y2} strokeWidth={nameSize * 0.42} />)}
            </g>
          </svg>
          <figcaption className="key">
            {counts.map(({ kind, count }) => <span key={kind}><i className={`mark-${kind}`} />{openingNames[kind]}: {count}</span>)}
          </figcaption>
        </figure>
        <section className="review-rooms">
          <h2>Rooms</h2>
          <ul>
            {home.rooms.map((r) => {
              const size = extent(r);
              return (
                <li key={r.id}>
                  <i className={`kind-${r.kind}`} />
                  <input aria-label={`Name of ${r.name || "this room"}`} value={r.name} onChange={(e) => rename(r.id, e.target.value)} />
                  <span className="muted">{cm(size.width * correction)} × {cm(size.depth * correction)} cm</span>
                  <button className="plain" aria-label={`Remove ${r.name}`} onClick={() => setHome(removeRoom(home, r.id))} disabled={home.rooms.length === 1}>Remove</button>
                </li>
              );
            })}
          </ul>
          {joins.length > 0 && (
            <>
              <h2>Open plan?</h2>
              <p>Join two rooms that are really one space.</p>
              <div className="row">
                {joins.map((o) => (
                  <button key={o.id} onClick={() => setHome(joinRooms(home, o.id))}>{roomIn(home, o.rooms[0]).name} + {roomIn(home, o.rooms[1]!).name}</button>
                ))}
              </div>
            </>
          )}
          <h2>Correct the size</h2>
          <p>If a size looks wrong, type one real width. Every room changes to match.</p>
          <div className="row check">
            <select aria-label="Room you measured" value={room.id} onChange={(e) => change({ checked: e.target.value })}>
              {home.rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
            <span className="measure">
              <input aria-label="Its real width in centimetres" inputMode="decimal" placeholder={String(cm(extent(room).width))} value={width} onChange={(e) => change({ width: e.target.value })} /> cm wide
            </span>
          </div>
          <p>Not right? <button className="plain" onClick={onTrace}>Mark one room by hand</button></p>
        </section>
      </div>
    </main>
  );
}
