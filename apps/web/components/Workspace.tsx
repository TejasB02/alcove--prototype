"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { formatPounds, products, roomIn } from "@alcove/core";
import { extent, fitOf, productOf, useRoom } from "@alcove/core/store";
import { redo, undo, useUndo } from "@alcove/core/undo";
import { closeOverlay, openOverlay, useOverlay } from "@/lib/overlay";
import { useIsWide, useMedia } from "@/lib/useMedia";
import { cm } from "@/lib/words";
import { Adviser } from "./Adviser";
import { AppHeader } from "./AppHeader";
import { useShell } from "./AppShell";
import { Catalogue } from "./Catalogue";
import { Finishes } from "./Finishes";
import { Icon, type IconName } from "./Icon";
import { PieceList } from "./PieceList";
import type { ViewMode } from "./RoomScene";
import type { OrbitHandle } from "./scene/Orbit";
import { ViewButtons } from "./ViewButtons";

// These need browser canvas APIs, so they never render on the server.
const FloorPlan = dynamic(() => import("./FloorPlan"), { ssr: false });
const RoomScene = dynamic(() => import("./RoomScene"), { ssr: false });
const ProductPreview = dynamic(() => import("./ProductPreview"), { ssr: false });

const views: { mode: ViewMode; name: string; help: string }[] = [
  { mode: "room", name: "Room", help: "Drag to look around" },
  { mode: "floor", name: "Whole floor", help: "Drag to look around" },
  { mode: "walk", name: "Walk through", help: "Drag to look, tap the floor to walk" },
];

/** The width at which the plan and the 3D view are both big enough side by side. */
const SPLIT_PX = 900;

type Pane = "room" | "furniture" | "adviser";
const panes: { pane: Pane; name: string; icon: IconName }[] = [
  { pane: "room", name: "Room", icon: "room" },
  { pane: "furniture", name: "Furniture", icon: "sofa" },
  { pane: "adviser", name: "Adviser", icon: "chat" },
];

export function Workspace() {
  const { home, activeRoom, enterRoom, room, isOwnRoom, placements, add, remove } = useRoom();
  const { notify } = useShell();
  const canUndo = useUndo((s) => s.past.length > 0);
  const canRedo = useUndo((s) => s.future.length > 0);
  const [mode, setMode] = useState<ViewMode>(useSearchParams().get("view") === "walk" ? "walk" : "room");
  const [onPlan, setOnPlan] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Phones show one of these at a time.
  const [pane, setPane] = useState<Pane>("room");
  const hasSpaceForAdviser = useMedia("(min-width: 1200px)");
  const [adviserChoice, setAdviserChoice] = useState<boolean | null>(null);
  const adviserOpen = adviserChoice ?? hasSpaceForAdviser;

  const stage = useRef<HTMLElement>(null);
  const view = useRef<OrbitHandle>(null);
  const roomButtons = useRef<HTMLDivElement>(null);
  const isLarge = useOverlay("large") !== null;
  const split = useIsWide(stage, SPLIT_PX) && !isLarge;
  const viewedId = useOverlay("piece");
  const viewed = products.find((p) => p.id === viewedId);

  const planOnly = onPlan && !split;
  const active = roomIn(home, activeRoom);
  const { width, depth } = extent(room);
  const problems = placements.filter((p) => !fitOf(room, p, placements).fits).length;
  const total = placements.reduce((sum, p) => sum + productOf(p).pricePence, 0);

  useEffect(() => {
    if (!isLarge) return;
    const close = (e: KeyboardEvent) => e.key === "Escape" && closeOverlay("large");
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [isLarge]);

  // Keeps the current room's button in sight when there are more rooms than fit across.
  useEffect(() => {
    const bar = roomButtons.current;
    const button = bar?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (bar && button) bar.scrollTo({ left: button.offsetLeft - bar.offsetLeft - (bar.clientWidth - button.offsetWidth) / 2, behavior: "smooth" });
  }, [activeRoom, home, pane]);

  function addPiece(id: string) {
    add(id);
    const now = useRoom.getState();
    const placed = now.placements.at(-1)!;
    const { name } = productOf(placed);
    setSelectedId(placed.id);
    if (fitOf(now.room, placed, now.placements).fits) notify(`${name} added to the ${active.name.toLowerCase()}.`, true);
    else notify(`${name} added, but there's no clear space for it. Move or remove something.`, true);
  }

  function removePiece(id: string) {
    const piece = placements.find((p) => p.id === id);
    if (!piece) return;
    remove(id);
    notify(`${productOf(piece).name} removed.`, true);
  }

  function findOnPlan(id: string) {
    setSelectedId(id);
    setOnPlan(true);
    stage.current?.scrollTo({ top: 0, behavior: "smooth" });
  }

  const tabs = [
    ...(split ? [] : [{ key: "plan", name: "Floor plan", pressed: planOnly, choose: () => setOnPlan(true) }]),
    ...views.filter((v) => v.mode !== "floor" || home.rooms.length > 1).map((v) => ({ key: v.mode, name: v.name, pressed: !planOnly && v.mode === mode, choose: () => { setOnPlan(false); setMode(v.mode); } })),
  ];

  return (
    <div className="screen">
      <AppHeader step={1}>
        <button className="icon-button" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!canUndo} onClick={undo}><Icon name="undo" /></button>
        <button className="icon-button" aria-label="Redo" title="Redo (Ctrl+Y)" disabled={!canRedo} onClick={redo}><Icon name="redo" /></button>
        <button className="adviser-toggle" aria-expanded={adviserOpen} aria-controls="adviser" onClick={() => setAdviserChoice(!adviserOpen)}><Icon name="chat" /> Adviser</button>
      </AppHeader>

      <main className="workspace" data-pane={pane} data-adviser={adviserOpen ? "open" : "closed"}>
        <h1 className="for-screen-readers">Furnish your home</h1>
        <Catalogue onView={(id) => openOverlay("piece", id)} onAdd={addPiece} />

        <section className="stage" aria-labelledby="room-title" ref={stage}>
          <div className={`viewer ${isLarge ? "large" : ""}`}>
            <div className="viewer-head">
              <div className="viewer-title">
                <h2 id="room-title">{active.name}</h2>
                <p className="muted">{cm(width)} × {cm(depth)} cm{isOwnRoom ? "" : ", sample flat"}</p>
              </div>
              <div className="segments" role="group" aria-label="How to see the room">
                {tabs.map((t) => <button key={t.key} aria-pressed={t.pressed} onClick={t.choose}>{t.name}</button>)}
              </div>
              <button className="expand" aria-label={isLarge ? "Close full screen" : "Full screen"} title={isLarge ? "Close full screen (Esc)" : "Full screen"} onClick={() => (isLarge ? closeOverlay("large") : openOverlay("large", "1"))}>
                <Icon name={isLarge ? "close" : "expand"} size={18} /> <span>{isLarge ? "Close" : "Full screen"}</span>
              </button>
            </div>
            {home.rooms.length > 1 && (
              <div className="chips rooms" ref={roomButtons} role="group" aria-label="Rooms">
                {home.rooms.map((r) => <button key={r.id} aria-pressed={r.id === activeRoom} onClick={() => { setSelectedId(null); enterRoom(r.id); }}>{r.name}</button>)}
              </div>
            )}
            <div className="views" data-split={split}>
              <div className="view" hidden={!split && !planOnly}>
                <FloorPlan selectedId={selectedId} onSelect={setSelectedId} onRemove={removePiece} />
                {!placements.some((p) => p.id === selectedId) && <p className="hint">Drag to move, press to select</p>}
              </div>
              <div className="view" hidden={planOnly}>
                <RoomScene mode={mode} wheelZooms={isLarge} handle={view} />
                {mode !== "walk" && <ViewButtons view={view} />}
                <p className="hint">{views.find((v) => v.mode === mode)!.help}</p>
              </div>
            </div>
            <Finishes />
          </div>

          <div className="summary">
            <span>{placements.length === 1 ? "1 piece" : `${placements.length} pieces`}</span>
            {placements.length > 0 && (
              <span role="status" className={`verdict ${problems === 0 ? "fits" : "warning"}`}>{problems === 0 ? "Everything fits" : problems === 1 ? "1 piece doesn't fit" : `${problems} pieces don't fit`}</span>
            )}
            <strong>{formatPounds(total)}</strong>
            <a href="#pieces" onClick={(e) => { e.preventDefault(); document.getElementById("pieces")!.scrollIntoView({ behavior: "smooth" }); }}>See list</a>
          </div>
          <PieceList selectedId={selectedId} onSelect={findOnPlan} onView={(id) => openOverlay("piece", id)} onRemove={removePiece} />
        </section>

        <Adviser onClose={() => { setAdviserChoice(false); setPane("room"); }} />
      </main>

      <nav className="tabs" aria-label="Parts of this page">
        {panes.map((p) => (
          <button key={p.pane} aria-current={p.pane === pane ? "true" : undefined} onClick={() => setPane(p.pane)}>
            <Icon name={p.icon} size={22} />
            {p.name}
            {p.pane === "room" && placements.length > 0 && <span className="count" aria-label={`${placements.length} in the room`}>{placements.length}</span>}
          </button>
        ))}
      </nav>

      {viewed && (
        <ProductPreview
          product={viewed}
          onView={(id) => openOverlay("piece", id)}
          onClose={() => closeOverlay("piece")}
          onAdd={() => {
            addPiece(viewed.id);
            setPane("room");
            closeOverlay("piece");
          }}
        />
      )}
    </div>
  );
}
