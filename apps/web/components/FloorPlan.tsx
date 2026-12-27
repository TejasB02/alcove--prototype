"use client";

import { useEffect, useRef, useState } from "react";
import { Group, Layer, Line, Rect, Stage, Text } from "react-konva";
import { fitOf, productOf, useRoom } from "@alcove/core/store";

const MARGIN = 24;

/** Drag to move, double-click to turn, right-click to remove. */
export default function FloorPlan() {
  const { room, placements, move, rotate, remove } = useRoom();
  const container = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setView({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(container.current!);
    return () => observer.disconnect();
  }, []);

  const roomWidth = Math.max(...room.outline.map((p) => p.x));
  const roomDepth = Math.max(...room.outline.map((p) => p.y));
  const scale = Math.max(
    0.001,
    Math.min((view.width - 2 * MARGIN) / roomWidth, (view.height - 2 * MARGIN) / roomDepth),
  );

  return (
    <div ref={container}>
      <Stage width={view.width} height={view.height}>
        <Layer x={MARGIN} y={MARGIN} scaleX={scale} scaleY={scale}>
          <Line points={room.outline.flatMap((p) => [p.x, p.y])} closed fill="#f6f5f1" stroke="#1a1a1a" strokeWidth={40} />
          {room.keepClear.map((k) => (
            <Rect key={k.id} x={k.x} y={k.y} width={k.width} height={k.depth} fill="#e6e4da" dash={[80, 60]} stroke="#8a8a80" strokeWidth={15} />
          ))}
          {placements.map((placement) => {
            const { name, size } = productOf(placement);
            const { fits } = fitOf(room, placement, placements);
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
              >
                <Rect width={size.width} height={size.depth} cornerRadius={60} fill={fits ? "#cfe0f5" : "#f7d3cb"} stroke={fits ? "#2b74d1" : "#c23616"} strokeWidth={20} />
                <Text text={name} width={size.width} height={size.depth} align="center" verticalAlign="middle" fontSize={130} />
              </Group>
            );
          })}
        </Layer>
      </Stage>
    </div>
  );
}
