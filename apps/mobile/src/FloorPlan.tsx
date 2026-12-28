import { useMemo, useRef, useState } from "react";
import { PanResponder, StyleSheet, Text, View } from "react-native";
import Svg, { Polygon, Rect } from "react-native-svg";
import { extent, fitOf, productOf, useRoom } from "@alcove/core/store";
import { labelNeedsFlip, palette, seatOf, type Placement } from "@alcove/core";
import { fonts } from "./ui";

const MARGIN = 12;
/** Names are left off pieces drawn smaller than this. Pressing the piece shows its name below the plan. */
const NAME_PX = 48;

interface PieceProps { placement: Placement; left: number; top: number; scale: number; fits: boolean; selected: boolean; onSelect: () => void }

function Piece({ placement, left, top, scale, fits, selected, onSelect }: PieceProps) {
  const product = productOf(placement);
  const { name, size } = product;
  const seat = seatOf(product);
  // The pan handlers are made once, so they read the latest props from here.
  const latest = useRef({ placement, scale, onSelect });
  latest.current = { placement, scale, onSelect };
  const pan = useMemo(() => {
    let from = { x: 0, y: 0 };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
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
          left: left + placement.x * scale - width / 2,
          top: top + placement.y * scale - height / 2,
          transform: [{ rotate: `${placement.rotation}deg` }],
          backgroundColor: fits ? palette.navy : palette.warning,
          borderColor: selected ? palette.amber : palette.paper,
          borderWidth: selected ? 3 : 1,
        },
      ]}
    >
      {seat && (
        <Svg width={width} height={height} style={styles.seat} pointerEvents="none">
          <Rect x={seat.x * scale} y={seat.y * scale} width={seat.width * scale} height={seat.depth * scale} rx={3} fill="none" stroke={fits ? palette.brass : palette.ivory} />
        </Svg>
      )}
      {width >= NAME_PX && <Text numberOfLines={2} style={[styles.name, seat && { marginTop: seat.y * scale }, labelNeedsFlip(placement.rotation) && styles.flipped]}>{name}</Text>}
    </View>
  );
}

export function FloorPlan({ selectedId, onSelect }: { selectedId: string | null; onSelect: (id: string) => void }) {
  const { room, placements } = useRoom();
  const [view, setView] = useState({ width: 0, height: 0 });
  const { width, depth } = extent(room);
  const scale = Math.max(0, Math.min((view.width - 2 * MARGIN) / width, (view.height - 2 * MARGIN) / depth));
  const [left, top] = [(view.width - width * scale) / 2, (view.height - depth * scale) / 2];

  return (
    <View style={styles.plan} onLayout={(e) => setView(e.nativeEvent.layout)}>
      {scale > 0 && (
        <>
          <Svg width={view.width} height={view.height}>
            <Polygon points={room.outline.map((p) => `${left + p.x * scale},${top + p.y * scale}`).join(" ")} fill={palette.paper} stroke={palette.navy} strokeWidth={5} />
            {room.keepClear.map((k) => (
              <Rect key={k.id} x={left + k.x * scale} y={top + k.y * scale} width={k.width * scale} height={k.depth * scale} fill={palette.ivory} stroke={palette.brass} strokeDasharray="6 4" />
            ))}
          </Svg>
          {placements.map((p) => (
            <Piece key={p.id} placement={p} left={left} top={top} scale={scale} fits={fitOf(room, p, placements).fits} selected={p.id === selectedId} onSelect={() => onSelect(p.id)} />
          ))}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  plan: { flex: 1, overflow: "hidden" },
  piece: { position: "absolute", borderRadius: 4, justifyContent: "center", alignItems: "center" },
  seat: { position: "absolute", left: 0, top: 0 },
  flipped: { transform: [{ rotate: "180deg" }] },
  name: { fontFamily: fonts.sans, fontSize: 12, color: palette.ivory, textAlign: "center" },
});
