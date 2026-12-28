"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Arc, Group, Layer, Line, Rect, Shape, Stage, Text } from "react-konva";
import { labelNeedsFlip, originOf, palette, roomAt, roomIn, seatOf, wallsPlan, type Home, type HomeRoom, type Opening, type Placement } from "@alcove/core";
import { extent, fitOf, layoutOf, productOf, useRoom } from "@alcove/core/store";
import { Icon } from "./Icon";

/** Space round the home for its dimensions, in screen pixels. */
const MARGIN = 46;
/** The smallest size text can be on screen and still be read, and the smallest thing a finger can pick up. */
const TEXT_PX = 12;
const TOUCH_PX = 44;
/** How far one press of an arrow key moves a piece, in millimetres. */
const NUDGE_MM = 50;
const NUDGES: Record<string, [x: number, y: number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** True when a name fits inside a box at a readable size. Widths are judged from the number of letters. */
function nameFits(name: string, width: number, height: number, scale: number): boolean {
  const longest = Math.max(...name.split(" ").map((word) => word.length)) * TEXT_PX * 0.56;
  const lines = Math.ceil((name.length * TEXT_PX * 0.56) / (width * scale));
  return longest < width * scale && lines * TEXT_PX * 1.05 < height * scale;
}
const FONT = "Cabin Variable";

/** A dimension line ending in the same brass crosses as the logo. */
function Dimension({ length, label, vertical = false }: { length: number; label: string; vertical?: boolean }) {
  const cross = (at: number) => [
    <Line key={`${at}a`} points={[at - 7, 0, at + 7, 0]} stroke={palette.brass} strokeWidth={1.5} />,
    <Line key={`${at}b`} points={[at, -7, at, 7]} stroke={palette.brass} strokeWidth={1.5} />,
  ];
  // Short lengths have their label beside the line instead of in the middle of it.
  const roomy = length > 90;
  return (
    <Group rotation={vertical ? -90 : 0} listening={false}>
      <Line points={[0, 0, roomy ? length / 2 - 34 : length, 0]} stroke={palette.brass} strokeWidth={1} />
      {roomy && <Line points={[length / 2 + 34, 0, length, 0]} stroke={palette.brass} strokeWidth={1} />}
      {cross(0)}
      {cross(length)}
      <Text text={label} width={120} x={length / 2 - 60} align="center" y={roomy ? -7 : -24} fontSize={14} fontFamily={FONT} fill={palette.navy} />
    </Group>
  );
}

/** Glass is drawn as three lines, and a door as a leaf with the curve it swings through. */
function OpeningMark({ opening, home, thin }: { opening: Opening; home: Home; thin: number }) {
  const { x1, y1, x2, y2, kind, thickness, swing, rooms } = opening;
  if (kind === "opening") return null;
  const length = Math.hypot(x2 - x1, y2 - y1);
  const degrees = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
  if (kind === "window") {
    const half = Math.max(thickness, 120) / 2;
    return (
      <Group x={x1} y={y1} rotation={degrees} listening={false}>
        <Rect y={-half} width={length} height={2 * half} fill={palette.paper} stroke={palette.navy} strokeWidth={thin} />
        <Line points={[0, 0, length, 0]} stroke={palette.navy} strokeWidth={thin} />
      </Group>
    );
  }
  const [nx, ny] = [-(y2 - y1) / length, (x2 - x1) / length];
  const reach = thickness / 2 + 150;
  const side = roomAt(home, { x: (x1 + x2) / 2 + nx * reach, y: (y1 + y2) / 2 + ny * reach })?.id === (swing?.into ?? rooms[0]) ? 1 : -1;
  const fromEnd = swing?.hinge === "end";
  return (
    <Group x={fromEnd ? x2 : x1} y={fromEnd ? y2 : y1} rotation={degrees} scaleX={fromEnd ? -1 : 1} scaleY={side} listening={false}>
      <Line points={[0, 0, 0, length]} stroke={palette.navy} strokeWidth={thin * 2} />
      <Arc innerRadius={length} outerRadius={length} angle={90} stroke={palette.brass} strokeWidth={thin} />
    </Group>
  );
}

interface FloorPlanProps { selectedId: string | null; onSelect: (id: string | null) => void; onRemove: (id: string) => void }

/**
 * Drag to move. Pressing a piece selects it, which shows Turn and Remove and lets the arrow keys move it. Pressing
 * another room goes into it.
 */
export default function FloorPlan({ selectedId, onSelect, onRemove }: FloorPlanProps) {
  const state = useRoom();
  const { home, activeRoom, enterRoom, room, placements, move, rotate } = state;
  const container = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ width: 0, height: 0 });
  const [, setFontReady] = useState(false);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setView({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(container.current!);
    // Canvas text doesn't redraw by itself when a web font arrives.
    document.fonts.load(`16px "${FONT}"`).then(() => setFontReady(true), () => {});
    return () => observer.disconnect();
  }, []);

  const walls = useMemo(() => wallsPlan(home, 180), [home]);
  const all = { outline: walls.outside.flat() };
  const corner = originOf(all as HomeRoom);
  const whole = extent(all);
  const scale = Math.max(0.001, Math.min((view.width - 2 * MARGIN) / whole.width, (view.height - 2 * MARGIN) / whole.depth));
  const [left, top] = [(view.width - whole.width * scale) / 2 - corner.x * scale, (view.height - whole.depth * scale) / 2 - corner.y * scale];
  const active = roomIn(home, activeRoom);
  const origin = originOf(active);
  const { width, depth } = extent(room);
  const fontSize = TEXT_PX / scale;
  const selected = placements.find((p) => p.id === selectedId);
  const thin = Math.min(1.2 / scale, 24);
  const cm = (mm: number) => `${Math.round(mm / 10)} cm`;
  const cursor = (name: string) => { container.current!.style.cursor = name; };

  const pieceShape = (placement: Placement, fits: boolean, number: number) => {
    const product = productOf(placement);
    const { size, name } = product;
    const seat = seatOf(product);
    const isSelected = placement.id === selectedId;
    const label = seat ?? { x: 0, y: 0, width: size.width, depth: size.depth };
    const text = nameFits(name, label.width, label.depth, scale) ? name : String(number);
    const reach = Math.max(0, TOUCH_PX / scale - Math.min(size.width, size.depth));
    return (
      <>
        <Rect width={size.width} height={size.depth} cornerRadius={50} fill={fits ? palette.navy : palette.warning} stroke={isSelected ? palette.amber : palette.paper} strokeWidth={isSelected ? 3 / scale : 16} hitStrokeWidth={reach} />
        {seat && <Rect x={seat.x} y={seat.y} width={seat.width} height={seat.depth} cornerRadius={[30, 30, 50, 50]} stroke={fits ? palette.brass : palette.ivory} strokeWidth={12} />}
        <Text text={text} x={label.x + label.width / 2} y={label.y + label.depth / 2} offsetX={label.width / 2} offsetY={label.depth / 2} rotation={labelNeedsFlip(placement.rotation) ? 180 : 0} width={label.width} height={label.depth} align="center" verticalAlign="middle" fontSize={fontSize} fontFamily={FONT} fontStyle="600" fill={palette.ivory} listening={false} />
      </>
    );
  };
  const spotOf = (placement: Placement) => {
    const { size } = productOf(placement);
    return { x: placement.x, y: placement.y, rotation: placement.rotation, offsetX: size.width / 2, offsetY: size.depth / 2 };
  };

  function pressRoom(id: string) {
    onSelect(null);
    enterRoom(id);
  }

  function press(e: KeyboardEvent) {
    const nudge = NUDGES[e.key];
    if (e.key === "Escape") onSelect(null);
    else if (selected && nudge) move(selected.id, selected.x + nudge[0] * NUDGE_MM, selected.y + nudge[1] * NUDGE_MM);
    else if (selected && (e.key === "Delete" || e.key === "Backspace")) onRemove(selected.id);
    else if (selected && e.key.toLowerCase() === "r" && !e.ctrlKey && !e.metaKey) rotate(selected.id);
    else return;
    e.preventDefault();
  }

  return (
    <div
      ref={container}
      className="canvas"
      data-testid="floor-plan"
      tabIndex={0}
      role="group"
      aria-label={selected ? `Floor plan. ${productOf(selected).name} selected. Arrow keys move it, R turns it, Delete removes it.` : "Floor plan. Choose a piece from the list to move it with the arrow keys."}
      onKeyDown={press}
    >
      <Stage width={view.width} height={view.height}>
        <Layer listening={false}>
          <Group x={left + origin.x * scale} y={top + corner.y * scale - 22}><Dimension length={width * scale} label={cm(width)} /></Group>
          <Group x={left + corner.x * scale - 22} y={top + (origin.y + depth) * scale}><Dimension vertical length={depth * scale} label={cm(depth)} /></Group>
        </Layer>
        <Layer x={left} y={top} scaleX={scale} scaleY={scale}>
          {home.rooms.map((r) => {
            const isActive = r.id === active.id;
            const at = originOf(r);
            const size = extent(r);
            return (
              <Group key={r.id} onClick={() => pressRoom(r.id)} onTap={() => pressRoom(r.id)} onMouseEnter={() => cursor(isActive ? "" : "pointer")} onMouseLeave={() => cursor("")}>
                <Line points={r.outline.flatMap((p) => [p.x, p.y])} closed fill={isActive ? palette.paper : palette.ivory} />
                {!isActive && <Text text={r.name} x={at.x} y={at.y} width={size.width} height={size.depth} align="center" verticalAlign="middle" fontSize={fontSize} fontFamily={FONT} fill={palette.muted} listening={false} />}
              </Group>
            );
          })}
          <Shape
            listening={false}
            fill={palette.navy}
            sceneFunc={(g, shape) => {
              g.beginPath();
              for (const path of walls.walls) {
                path.forEach((p, i) => (i === 0 ? g.moveTo(p.x, p.y) : g.lineTo(p.x, p.y)));
                g.closePath();
              }
              g.fillShape(shape);
            }}
          />
          {home.openings.map((o) => <OpeningMark key={o.id} opening={o} home={home} thin={thin} />)}
          {home.rooms.filter((r) => r.id !== active.id).map((r) => {
            const at = originOf(r);
            return (
              <Group key={r.id} x={at.x} y={at.y} opacity={0.35} listening={false}>
                {layoutOf(state, r.id).placements.map((p) => {
                  const { size } = productOf(p);
                  return <Group key={p.id} {...spotOf(p)}><Rect width={size.width} height={size.depth} cornerRadius={50} fill={palette.navy} /></Group>;
                })}
              </Group>
            );
          })}
          <Group x={origin.x} y={origin.y}>
            {room.keepClear.map((k) => (
              <Rect key={k.id} x={k.x} y={k.y} width={k.width} height={k.depth} listening={false} dash={[70, 50]} stroke={palette.brass} strokeWidth={14} />
            ))}
            {placements.map((placement, i) => {
              return (
                <Group
                  key={placement.id}
                  {...spotOf(placement)}
                  draggable
                  onDragMove={(e) => move(placement.id, e.target.x(), e.target.y())}
                  onDragStart={() => onSelect(placement.id)}
                  onClick={() => onSelect(placement.id)}
                  onTap={() => onSelect(placement.id)}
                  onDblClick={() => rotate(placement.id)}
                  onDblTap={() => rotate(placement.id)}
                  onMouseEnter={() => cursor("grab")}
                  onMouseLeave={() => cursor("")}
                >
                  {pieceShape(placement, fitOf(room, placement, placements).fits, i + 1)}
                </Group>
              );
            })}
          </Group>
        </Layer>
      </Stage>
      {selected && (
        <div className="selected-piece" role="toolbar" aria-label={productOf(selected).name}>
          <strong>{productOf(selected).name}</strong>
          <button onClick={() => rotate(selected.id)}><Icon name="turn" size={18} /> Turn</button>
          <button onClick={() => onRemove(selected.id)}><Icon name="remove" size={18} /> Remove</button>
        </div>
      )}
    </div>
  );
}
