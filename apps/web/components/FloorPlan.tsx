"use client";

import { useEffect, useRef, useState } from "react";
import { Group, Layer, Line, Rect, Stage, Text } from "react-konva";
import { labelNeedsFlip, palette, seatOf } from "@alcove/core";
import { extent, fitOf, productOf, useRoom } from "@alcove/core/store";

/** Space round the room for its dimensions, in screen pixels. */
const MARGIN = 56;
const FONT = "Cabin Variable";

/** A dimension line ending in the same brass crosses as the logo. */
function Dimension({ length, label, vertical = false }: { length: number; label: string; vertical?: boolean }) {
  const cross = (at: number) => [
    <Line key={`${at}a`} points={[at - 7, 0, at + 7, 0]} stroke={palette.brass} strokeWidth={1.5} />,
    <Line key={`${at}b`} points={[at, -7, at, 7]} stroke={palette.brass} strokeWidth={1.5} />,
  ];
  return (
    <Group rotation={vertical ? -90 : 0} listening={false}>
      <Line points={[0, 0, length / 2 - 34, 0]} stroke={palette.brass} strokeWidth={1} />
      <Line points={[length / 2 + 34, 0, length, 0]} stroke={palette.brass} strokeWidth={1} />
      {cross(0)}
      {cross(length)}
      <Text text={label} width={length} align="center" y={-7} fontSize={14} fontFamily={FONT} fill={palette.navy} />
    </Group>
  );
}

/** Drag to move, double-click to turn, right-click to remove. */
export default function FloorPlan() {
  const { room, placements, move, rotate, remove } = useRoom();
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

  const { width, depth } = extent(room);
  const scale = Math.max(0.001, Math.min((view.width - 2 * MARGIN) / width, (view.height - 2 * MARGIN) / depth));
  const [left, top] = [(view.width - width * scale) / 2, (view.height - depth * scale) / 2];
  // A steady size on screen, but never too big for a small chair.
  const fontSize = Math.min(13 / scale, 165);
  const cm = (mm: number) => `${Math.round(mm / 10)} cm`;

  return (
    <div ref={container} className="canvas" data-testid="floor-plan">
      <Stage width={view.width} height={view.height}>
        <Layer x={left} y={top}>
          <Group y={-28}><Dimension length={width * scale} label={cm(width)} /></Group>
          <Group x={-28} y={depth * scale}><Dimension vertical length={depth * scale} label={cm(depth)} /></Group>
        </Layer>
        <Layer x={left} y={top} scaleX={scale} scaleY={scale}>
          <Line points={room.outline.flatMap((p) => [p.x, p.y])} closed listening={false} fill={palette.paper} stroke={palette.navy} strokeWidth={70} />
          {room.keepClear.map((k) => (
            <Group key={k.id} x={k.x} y={k.y} listening={false}>
              <Rect width={k.width} height={k.depth} fill={palette.ivory} dash={[70, 50]} stroke={palette.brass} strokeWidth={14} />
              <Text text="Door" width={k.width} height={k.depth} align="center" verticalAlign="middle" fontSize={fontSize} fontFamily={FONT} fill={palette.muted} />
            </Group>
          ))}
          {placements.map((placement) => {
            const product = productOf(placement);
            const { name, size } = product;
            const { fits } = fitOf(room, placement, placements);
            const seat = seatOf(product);
            const edge = fits ? palette.brass : palette.ivory;
            return (
              <Group
                key={placement.id}
                x={placement.x}
                y={placement.y}
                offsetX={size.width / 2}
                offsetY={size.depth / 2}
                rotation={placement.rotation}
                draggable
                onDragMove={(e) => move(placement.id, e.target.x(), e.target.y())}
                onDblClick={() => rotate(placement.id)}
                onDblTap={() => rotate(placement.id)}
                onContextMenu={(e) => {
                  e.evt.preventDefault();
                  remove(placement.id);
                }}
                onMouseEnter={() => { container.current!.style.cursor = "grab"; }}
                onMouseLeave={() => { container.current!.style.cursor = ""; }}
              >
                <Rect width={size.width} height={size.depth} cornerRadius={50} fill={fits ? palette.navy : palette.warning} stroke={palette.paper} strokeWidth={16} />
                {seat && <Rect x={seat.x} y={seat.y} width={seat.width} height={seat.depth} cornerRadius={[30, 30, 50, 50]} stroke={edge} strokeWidth={12} />}
                <Text text={name} x={size.width / 2} y={(size.depth + (seat?.y ?? 0)) / 2} offsetX={size.width / 2} offsetY={(seat?.depth ?? size.depth) / 2} rotation={labelNeedsFlip(placement.rotation) ? 180 : 0} width={size.width} height={seat?.depth ?? size.depth} padding={seat ? seat.x : 0} align="center" verticalAlign="middle" fontSize={fontSize} fontFamily={FONT} fill={palette.ivory} />
              </Group>
            );
          })}
        </Layer>
      </Stage>
    </div>
  );
}
