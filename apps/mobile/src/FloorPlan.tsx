import { useMemo, useRef, useState } from "react";
import { PanResponder, StyleSheet, Text, View } from "react-native";
import Svg, { Polygon, Rect } from "react-native-svg";
import { extent, fitOf, productOf, useRoom } from "@alcove/core/store";
import type { Placement } from "@alcove/core";
import { colours } from "./ui";

const MARGIN = 12;

interface PieceProps { placement: Placement; scale: number; fits: boolean; selected: boolean; onSelect: () => void }

function Piece({ placement, scale, fits, selected, onSelect }: PieceProps) {
  const { name, size } = productOf(placement);
  // The pan handlers are made once, so they read the latest props from here.
  const latest = useRef({ placement, scale, onSelect });
  latest.current = { placement, scale, onSelect };
  const pan = useMemo(() => {
    let from = { x: 0, y: 0 };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        from = latest.current.placement;
        latest.current.onSelect();
      },
      onPanResponderMove: (_, { dx, dy }) => {
        const { placement: current, scale: s } = latest.current;
        useRoom.getState().move(current.id, from.x + dx / s, from.y + dy / s);
      },
    });
  }, []);

  const [width, height] = [size.width * scale, size.depth * scale];
  return (
    <View
      {...pan.panHandlers}
      accessible
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${fits ? "fits" : "doesn't fit"}`}
      accessibilityState={{ selected }}
      onAccessibilityTap={onSelect}
      style={[
        styles.piece,
        {
          width,
          height,
          left: MARGIN + placement.x * scale - width / 2,
          top: MARGIN + placement.y * scale - height / 2,
          transform: [{ rotate: `${placement.rotation}deg` }],
          backgroundColor: fits ? "#cfe0f5" : "#f7d3cb",
          borderColor: fits ? "#2b74d1" : "#c23616",
          borderWidth: selected ? 3 : 1,
        },
      ]}
    >
      <Text numberOfLines={2} style={styles.name}>{name}</Text>
    </View>
  );
}

export function FloorPlan({ selectedId, onSelect }: { selectedId: string | null; onSelect: (id: string) => void }) {
  const { room, placements } = useRoom();
  const [view, setView] = useState({ width: 0, height: 0 });
  const { width, depth } = extent(room);
  const scale = Math.max(0, Math.min((view.width - 2 * MARGIN) / width, (view.height - 2 * MARGIN) / depth));

  return (
    <View style={styles.plan} onLayout={(e) => setView(e.nativeEvent.layout)}>
      {scale > 0 && (
        <>
          <Svg width={view.width} height={view.height}>
            <Polygon points={room.outline.map((p) => `${MARGIN + p.x * scale},${MARGIN + p.y * scale}`).join(" ")} fill={colours.floor} stroke={colours.ink} strokeWidth={3} />
            {room.keepClear.map((k) => (
              <Rect key={k.id} x={MARGIN + k.x * scale} y={MARGIN + k.y * scale} width={k.width * scale} height={k.depth * scale} fill="#e6e4da" stroke="#8a8a80" strokeDasharray="6 4" />
            ))}
          </Svg>
          {placements.map((p) => (
            <Piece key={p.id} placement={p} scale={scale} fits={fitOf(room, p, placements).fits} selected={p.id === selectedId} onSelect={() => onSelect(p.id)} />
          ))}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  plan: { flex: 1, overflow: "hidden" },
  piece: { position: "absolute", borderRadius: 6, justifyContent: "center", alignItems: "center" },
  name: { fontSize: 12, color: colours.ink, textAlign: "center" },
});
