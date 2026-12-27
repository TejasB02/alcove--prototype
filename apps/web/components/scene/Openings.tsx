import { useMemo } from "react";
import { BoxGeometry, PlaneGeometry, type BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { roomAt, roomIn, type Home, type Opening } from "@alcove/core";
import { heightsOf } from "./geometry";
import { useSharedMaterials } from "./materials";
import { Sided } from "./Sided";

type Spot = [x: number, y: number, z: number];
type Box = [x: number, y: number, z: number, width: number, height: number, depth: number];

const joined = (boxes: Box[]): BufferGeometry =>
  mergeGeometries(boxes.map(([x, y, z, w, h, d]) => new BoxGeometry(w, h, d).translate(x, y, z)));

/** Sash windows when narrow, and side-by-side casements when wide. The origin is the middle of the sill. */
function windowFrame(width: number, height: number) {
  const [frame, bar, deep] = [0.055, 0.035, 0.07];
  const boxes: Box[] = [
    [0, frame / 2, 0, width, frame, deep],
    [0, height - frame / 2, 0, width, frame, deep],
    [(frame - width) / 2, height / 2, 0, frame, height, deep],
    [(width - frame) / 2, height / 2, 0, frame, height, deep],
  ];
  const lights = Math.max(1, Math.round(width / 0.75));
  for (let i = 1; i < lights; i++) boxes.push([(i / lights - 0.5) * width, height / 2, 0, 0.07, height, deep]);
  if (width < 1.3) boxes.push([0, height / 2, 0, width, 0.045, deep]);
  for (let i = 0; i < lights; i++) boxes.push([((i + 0.5) / lights - 0.5) * width, height * (width < 1.3 ? 0.75 : 0.7), 0, width / lights, bar * 0.6, 0.03]);
  return joined(boxes);
}

/** A panelled door with real recesses, hung from its left edge. */
function doorLeaf(width: number, height: number) {
  const [stile, thick] = [0.1, 0.04];
  const rails = [0.1, height * 0.42, height * 0.76, height - 0.055];
  const boxes: Box[] = [
    [stile / 2, height / 2, 0, stile, height, thick],
    [width - stile / 2, height / 2, 0, stile, height, thick],
    [width / 2, height / 2, 0, stile, height, thick],
    ...rails.map((y, i): Box => [width / 2, y, 0, width, i === 0 ? 0.2 : i === 1 ? 0.16 : 0.11, thick]),
    [width / 2, height / 2, 0, width, height, 0.014],
  ];
  // The raised middle of each panel.
  const across = (width - 3 * stile) / 2 - 0.06;
  const spans = [[0.2, height * 0.42 - 0.08], [height * 0.42 + 0.08, height * 0.76 - 0.055], [height * 0.76 + 0.055, height - 0.11]] as const;
  for (const [low, high] of spans) {
    for (const side of [-1, 1]) boxes.push([width / 2 + side * (across + 0.06 + stile) / 2, (low + high) / 2, 0, across, high - low - 0.06, 0.028]);
  }
  return joined(boxes);
}

function Window({ width, height }: { width: number; height: number }) {
  const { white, glass, outside } = useSharedMaterials();
  const frame = useMemo(() => windowFrame(width, height), [width, height]);
  return (
    <>
      <mesh geometry={frame} material={white} castShadow receiveShadow />
      <mesh position-y={height / 2} material={glass}><planeGeometry args={[width, height]} /></mesh>
      <mesh position={[0, height / 2, -0.06]} material={outside}><planeGeometry args={[width, height]} /></mesh>
    </>
  );
}

function Door({ width, height, open, front }: { width: number; height: number; open: number; front: boolean }) {
  const { white, brass, frontDoor } = useSharedMaterials();
  const leaf = useMemo(() => doorLeaf(width - 0.008, height - 0.012), [width, height]);
  return (
    <group rotation-y={open} position-y={0.008}>
      <mesh geometry={leaf} material={front ? frontDoor : white} castShadow receiveShadow />
      {[-1, 1].map((side) => (
        <group key={side} position={[width - 0.06, 0.98, side * 0.02]}>
          <mesh rotation-x={Math.PI / 2} position-z={side * 0.02} material={brass}><cylinderGeometry args={[0.009, 0.009, 0.04, 16]} /></mesh>
          <mesh position-z={side * 0.05} scale-z={0.75} material={brass} castShadow><sphereGeometry args={[0.028, 24, 16]} /></mesh>
        </group>
      ))}
    </group>
  );
}

const CURTAINED = new Set(["living", "bedroom", "dining", "study"]);

/** Linen curtains, drawn back either side of the window and hanging to just above the floor. */
function Curtains({ width, rise, drop, reach }: { width: number; rise: number; drop: number; reach: number }) {
  const { linen, brass } = useSharedMaterials();
  const [spread, top] = [0.34, rise + 0.1];
  const cloth = useMemo(() => {
    const height = top + drop - 0.015;
    const sheet = new PlaneGeometry(spread, height, 72, 1);
    const at = sheet.getAttribute("position");
    for (let i = 0; i < at.count; i++) {
      const along = at.getX(i) / spread;
      // Folds spread out a little towards the hem.
      const loose = at.getY(i) < 0 ? 1.12 : 1;
      at.setXYZ(i, at.getX(i) * loose, at.getY(i), (Math.sin(along * 40) * 0.026 + Math.sin(along * 17 + 1) * 0.012) * loose);
    }
    sheet.computeVertexNormals();
    return sheet.translate(0, top - height / 2, 0);
  }, [top, drop]);
  return (
    <group position-z={reach}>
      {[-1, 1].map((side) => <mesh key={side} geometry={cloth} position-x={side * (width / 2 + spread / 2 - 0.06)} material={linen} castShadow receiveShadow />)}
      <mesh position={[0, top + 0.02, 0]} rotation-z={Math.PI / 2} material={brass} castShadow><cylinderGeometry args={[0.012, 0.012, width + 2 * spread + 0.06, 16]} /></mesh>
      {[-1, 1].map((side) => <mesh key={side} position={[side * (width / 2 + spread + 0.04), top + 0.02, 0]} material={brass}><sphereGeometry args={[0.024, 20, 14]} /></mesh>)}
    </group>
  );
}

const OPEN = (84 * Math.PI) / 180;

/**
 * The window or door that fills an opening. Archways have nothing in them. `seenFrom` is the only room on show, if there
 * is just one: things in the walls nearest the camera are then hidden.
 */
export function OpeningFitting({ opening, home, seenFrom }: { opening: Opening; home: Home; seenFrom: string | null }) {
  const { x1, y1, x2, y2, kind, rooms, swing, thickness } = opening;
  if (kind === "opening") return null;
  const { low, high } = heightsOf(opening, home);
  const width = Math.hypot(x2 - x1, y2 - y1) / 1000;
  const angle = Math.atan2(y2 - y1, x2 - x1);
  // Which side of the line the room is on: 1 when it is on the side local z points to.
  const reach = thickness / 2 + 150;
  const inside = roomIn(home, swing?.into ?? rooms[0]);
  const beside = roomAt(home, { x: (x1 + x2) / 2 - Math.sin(angle) * reach, y: (y1 + y2) / 2 + Math.cos(angle) * reach });
  const side = beside?.id === (swing?.into ?? rooms[0]) ? 1 : -1;
  const [mx, mz] = [(x1 + x2) / 2000, (y1 + y2) / 2000];
  const towards = beside?.id === seenFrom ? 1 : -1;
  const sided = { at: [mx, 0, mz] as Spot, inwards: [mx - Math.sin(angle) * towards, 0, mz + Math.cos(angle) * towards] as Spot, always: seenFrom === null };
  if (kind === "window") {
    // Local z must point into the room, and the frame sits towards the outside of the wall.
    const turn = side > 0 ? 0 : Math.PI;
    return (
      <Sided {...sided}>
        <group position={[mx, low, mz]} rotation-y={-angle + turn}>
          <group position-z={-Math.max(0, thickness / 2000 - 0.09)}><Window width={width} height={high - low} /></group>
          {CURTAINED.has(inside.kind) && <Curtains width={width} rise={high - low} drop={low} reach={thickness / 2000 + 0.09} />}
        </group>
      </Sided>
    );
  }
  const front = rooms[1] === null;
  const fromEnd = swing?.hinge === "end";
  const hinge = fromEnd ? { x: x2, y: y2 } : { x: x1, y: y1 };
  const face = (side * thickness) / 2000 - side * 0.03;
  const closed = -angle + (fromEnd ? Math.PI : 0);
  // Turning about the upright axis is anticlockwise from above, so which way opens inwards depends on both.
  const direction = -side * (fromEnd ? -1 : 1);
  return (
    <Sided {...sided}>
    <group position={[hinge.x / 1000 - Math.sin(angle) * face, 0, hinge.y / 1000 + Math.cos(angle) * face]} rotation-y={closed}>
      <Door width={width} height={high} open={front ? 0 : direction * OPEN} front={front} />
    </group>
    </Sided>
  );
}
