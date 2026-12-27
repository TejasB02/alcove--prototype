import { useMemo } from "react";
import { BoxGeometry, ExtrudeGeometry, LatheGeometry, Path, Shape, Vector2, type BufferGeometry } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Fitting } from "@alcove/core";
import { useSharedMaterials } from "./materials";

type Box = [x: number, y: number, z: number, width: number, height: number, depth: number];
const joined = (boxes: Box[]): BufferGeometry => mergeGeometries(boxes.map(([x, y, z, w, h, d]) => new BoxGeometry(w, h, d).translate(x, y, z)));

function rounded<T extends Path>(path: T, width: number, depth: number, corner: number): T {
  const [w, d] = [width / 2, depth / 2];
  path.moveTo(-w + corner, -d);
  path.lineTo(w - corner, -d).absarc(w - corner, -d + corner, corner, -Math.PI / 2, 0, false);
  path.lineTo(w, d - corner).absarc(w - corner, d - corner, corner, 0, Math.PI / 2, false);
  path.lineTo(-w + corner, d).absarc(-w + corner, d - corner, corner, Math.PI / 2, Math.PI, false);
  path.lineTo(-w, -d + corner).absarc(-w + corner, -d + corner, corner, Math.PI, 1.5 * Math.PI, false);
  return path;
}

/** Shaker units with a stone worktop, an oven and hob, and a sink. The back is at the wall. */
function Units({ width, depth }: { width: number; depth: number }) {
  const { cabinet, worktop, brass, steel, blackGlass } = useSharedMaterials();
  const count = Math.round(width / 0.6);
  const [oven, sink] = [count - 1, Math.max(0, Math.floor((count - 1) / 2) - (count > 3 ? 1 : 0))];
  const middle = (i: number) => (i + 0.5) * 0.6 - width / 2;
  const parts = useMemo(() => {
    const face = depth / 2 - 0.02;
    const fronts: Box[] = [[0, 0.5, -0.03, width, 0.74, depth - 0.08], [0, 0.065, -0.06, width, 0.13, depth - 0.14]];
    const pulls: Box[] = [];
    for (let i = 0; i < count; i++) {
      if (i === oven) continue;
      const x = middle(i);
      const [w, h, y] = [0.594, 0.73, 0.5];
      const rail = 0.075;
      fronts.push(
        [x, y, face - 0.008, w, h, 0.012],
        [x, y + (h - rail) / 2, face, w, rail, 0.022], [x, y - (h - rail) / 2, face, w, rail, 0.022],
        [x - (w - rail) / 2, y, face, rail, h, 0.022], [x + (w - rail) / 2, y, face, rail, h, 0.022],
      );
      pulls.push([x + (i % 2 ? -1 : 1) * 0.255, 0.72, face + 0.03, 0.012, 0.13, 0.012]);
    }
    return { fronts: joined(fronts), pulls: pulls.length > 0 ? joined(pulls) : null };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, depth, count, oven]);
  return (
    <>
      <mesh geometry={parts.fronts} material={cabinet} castShadow receiveShadow />
      {parts.pulls && <mesh geometry={parts.pulls} material={brass} castShadow />}
      <mesh position={[0, 0.89, 0.005]} material={worktop} castShadow receiveShadow><boxGeometry args={[width, 0.04, depth + 0.01]} /></mesh>
      <mesh position={[0, 0.96, -depth / 2 + 0.01]} material={worktop} receiveShadow><boxGeometry args={[width, 0.1, 0.02]} /></mesh>
      <group position-x={middle(oven)}>
        <mesh position={[0, 0.5, depth / 2 - 0.02]} material={blackGlass}><boxGeometry args={[0.59, 0.58, 0.02]} /></mesh>
        <mesh position={[0, 0.83, depth / 2 - 0.02]} material={steel}><boxGeometry args={[0.59, 0.07, 0.02]} /></mesh>
        <mesh position={[0, 0.75, depth / 2 + 0.03]} rotation-z={Math.PI / 2} material={steel} castShadow><cylinderGeometry args={[0.009, 0.009, 0.5, 14]} /></mesh>
        <mesh position={[0, 0.914, 0]} material={blackGlass}><boxGeometry args={[0.56, 0.008, 0.5]} /></mesh>
      </group>
      <group position-x={middle(sink)}>
        <mesh position={[0, 0.9115, 0.02]} rotation-x={-Math.PI / 2} material={steel}><planeGeometry args={[0.52, 0.4]} /></mesh>
        <mesh position={[0, 0.913, 0.02]} rotation-x={-Math.PI / 2} material={blackGlass}><circleGeometry args={[0.03, 24]} /></mesh>
        <mesh position={[0, 1.05, -0.22]} material={brass} castShadow><cylinderGeometry args={[0.013, 0.016, 0.28, 18]} /></mesh>
        <mesh position={[0, 1.19, -0.13]} rotation-y={-Math.PI / 2} material={brass} castShadow><torusGeometry args={[0.09, 0.012, 12, 28, Math.PI]} /></mesh>
      </group>
    </>
  );
}

function Bath({ width, depth, height }: { width: number; depth: number; height: number }) {
  const { ceramic, brass } = useSharedMaterials();
  const parts = useMemo(() => {
    const tub = rounded(new Shape(), width, depth, 0.05);
    tub.holes.push(rounded(new Path(), width - 0.14, depth - 0.14, 0.24));
    const bevel = { bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 4, curveSegments: 24 };
    return {
      tub: new ExtrudeGeometry(tub, { depth: height - 0.024, ...bevel }).rotateX(-Math.PI / 2).translate(0, 0.012, 0),
      base: new ExtrudeGeometry(rounded(new Shape(), width - 0.1, depth - 0.1, 0.24), { depth: 0.12, bevelEnabled: false }).rotateX(-Math.PI / 2),
    };
  }, [width, depth, height]);
  return (
    <>
      <mesh geometry={parts.tub} material={ceramic} castShadow receiveShadow />
      <mesh geometry={parts.base} material={ceramic} receiveShadow />
      <mesh position={[-width / 2 + 0.05, height + 0.07, 0]} material={brass} castShadow><cylinderGeometry args={[0.013, 0.016, 0.16, 18]} /></mesh>
      <mesh position={[-width / 2 + 0.11, height + 0.14, 0]} rotation-z={Math.PI / 2} material={brass} castShadow><cylinderGeometry args={[0.012, 0.012, 0.13, 18]} /></mesh>
    </>
  );
}

function Shower({ width, depth }: { width: number; depth: number }) {
  const { ceramic, brass, glass, steel } = useSharedMaterials();
  return (
    <>
      <mesh position-y={0.03} material={ceramic} receiveShadow><boxGeometry args={[width, 0.06, depth]} /></mesh>
      <mesh position={[0, 1.03, depth / 2 - 0.02]} material={glass}><boxGeometry args={[width, 1.94, 0.008]} /></mesh>
      <mesh position={[width / 2 - 0.01, 1.03, depth / 2 - 0.02]} material={steel}><boxGeometry args={[0.02, 1.94, 0.025]} /></mesh>
      <mesh position={[0, 1.55, -depth / 2 + 0.05]} material={brass} castShadow><cylinderGeometry args={[0.011, 0.011, 1.1, 16]} /></mesh>
      <mesh position={[0, 2.08, -depth / 2 + 0.2]} material={brass} castShadow><cylinderGeometry args={[0.1, 0.1, 0.015, 32]} /></mesh>
    </>
  );
}

function Toilet({ depth }: { depth: number }) {
  const { ceramic, steel } = useSharedMaterials();
  const parts = useMemo(() => {
    const bowl = new LatheGeometry([[0.1, 0], [0.105, 0.04], [0.1, 0.14], [0.125, 0.25], [0.17, 0.34], [0.18, 0.4], [0.165, 0.41]].map(([x, y]) => new Vector2(x, y)), 40).scale(1, 1, 1.34);
    return { bowl, cistern: new RoundedBoxGeometry(0.37, 0.38, 0.17, 4, 0.03), lid: new LatheGeometry([[0, 0.035], [0.16, 0.034], [0.182, 0.018], [0.18, 0]].map(([x, y]) => new Vector2(x, y)), 40).scale(1, 1, 1.32) };
  }, []);
  return (
    <>
      <mesh geometry={parts.cistern} position={[0, 0.61, -depth / 2 + 0.09]} material={ceramic} castShadow receiveShadow />
      <mesh position={[0, 0.2, -depth / 2 + 0.12]} material={ceramic}><boxGeometry args={[0.2, 0.4, 0.22]} /></mesh>
      <mesh geometry={parts.bowl} position={[0, 0, depth / 2 - 0.25]} material={ceramic} castShadow receiveShadow />
      <mesh geometry={parts.lid} position={[0, 0.41, depth / 2 - 0.25]} material={ceramic} castShadow receiveShadow />
      <mesh position={[0, 0.805, -depth / 2 + 0.09]} material={steel}><cylinderGeometry args={[0.022, 0.022, 0.012, 24]} /></mesh>
    </>
  );
}

function Basin({ width, depth, height }: { width: number; depth: number; height: number }) {
  const { ceramic, brass, mirror } = useSharedMaterials();
  const parts = useMemo(() => {
    const top = rounded(new Shape(), width, depth, 0.09);
    top.holes.push(rounded(new Path(), width - 0.12, depth - 0.17, 0.12));
    const pedestal = new LatheGeometry([[0.12, 0], [0.11, 0.05], [0.08, 0.25], [0.085, 0.55], [0.14, 0.7]].map(([x, y]) => new Vector2(x, y)), 32);
    return {
      top: new ExtrudeGeometry(top, { depth: 0.13, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 4, curveSegments: 20 }).rotateX(-Math.PI / 2),
      base: new RoundedBoxGeometry(width - 0.08, 0.05, depth - 0.08, 3, 0.02),
      pedestal,
    };
  }, [width, depth]);
  return (
    <>
      <mesh geometry={parts.top} position-y={height - 0.14} material={ceramic} castShadow receiveShadow />
      <mesh geometry={parts.base} position-y={height - 0.13} material={ceramic} receiveShadow />
      <mesh geometry={parts.pedestal} position-z={-0.05} material={ceramic} castShadow receiveShadow />
      <mesh position={[0, height + 0.06, -depth / 2 + 0.05]} material={brass} castShadow><cylinderGeometry args={[0.011, 0.014, 0.12, 18]} /></mesh>
      <mesh position={[0, height + 0.115, -depth / 2 + 0.1]} rotation-x={Math.PI / 2} material={brass} castShadow><cylinderGeometry args={[0.01, 0.01, 0.12, 18]} /></mesh>
      <mesh position={[0, 1.55, -depth / 2 + 0.012]} material={mirror}><boxGeometry args={[0.55, 0.75, 0.02]} /></mesh>
    </>
  );
}

/** A plain model of a kitchen run or a piece of a bathroom suite, standing in its room. */
export function FittingModel({ fitting }: { fitting: Fitting }) {
  const { kind, placement } = fitting;
  const size = { width: fitting.size.width / 1000, depth: fitting.size.depth / 1000, height: fitting.size.height / 1000 };
  const Model = { units: Units, bath: Bath, shower: Shower, toilet: Toilet, basin: Basin }[kind];
  return (
    <group position={[placement.x / 1000, 0, placement.y / 1000]} rotation-y={(-placement.rotation * Math.PI) / 180}>
      <Model {...size} />
    </group>
  );
}
