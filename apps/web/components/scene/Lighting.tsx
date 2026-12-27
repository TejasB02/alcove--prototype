import { Suspense, useEffect, useMemo, useRef } from "react";
import { Object3D, type DirectionalLight } from "three";
import { useThree } from "@react-three/fiber";
import { Environment } from "@react-three/drei";
import { roomAt, type Home } from "@alcove/core";

export interface Bounds { x: number; z: number; width: number; depth: number }

/** The way sunlight should travel to come in through the room's largest window. */
function sunThrough(home: Home, roomId: string): { x: number; z: number } {
  const windows = home.openings
    .filter((o) => o.kind === "window" && o.rooms.includes(roomId))
    .sort((a, b) => Math.hypot(b.x2 - b.x1, b.y2 - b.y1) - Math.hypot(a.x2 - a.x1, a.y2 - a.y1));
  const [w] = windows;
  if (!w) return { x: 0.6, z: 0.8 };
  const length = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
  const normal = { x: -(w.y2 - w.y1) / length, z: (w.x2 - w.x1) / length };
  const reach = w.thickness / 2 + 200;
  const inwards = roomAt(home, { x: (w.x1 + w.x2) / 2 + normal.x * reach, y: (w.y1 + w.y2) / 2 + normal.z * reach })?.id === roomId ? 1 : -1;
  // A little to one side, so the light falls across the floor instead of straight in.
  const [cos, sin] = [Math.cos(0.5), Math.sin(0.5)];
  const [x, z] = [normal.x * inwards, normal.z * inwards];
  return { x: x * cos - z * sin, z: x * sin + z * cos };
}

/** Sun through the windows, with the soft light of a real room (photographed all the way round) filling the rest. */
export function Lighting({ home, roomId, bounds, fromAbove }: { home: Home; roomId: string; bounds: Bounds; fromAbove: boolean }) {
  const sun = useRef<DirectionalLight>(null);
  const target = useMemo(() => new Object3D(), []);
  const invalidate = useThree((s) => s.invalidate);
  const isPhone = useMemo(() => matchMedia("(pointer: coarse)").matches, []);
  const radius = Math.hypot(bounds.width, bounds.depth) / 2 + 1.5;
  const [cx, cz] = [bounds.x + bounds.width / 2, bounds.z + bounds.depth / 2];
  const way = useMemo(() => (fromAbove ? { x: -0.5, z: -0.35 } : sunThrough(home, roomId)), [home, roomId, fromAbove]);
  const height = fromAbove ? 1.5 : 0.62;

  useEffect(() => {
    target.position.set(cx, 0, cz);
    target.updateMatrixWorld();
    sun.current?.shadow.camera.updateProjectionMatrix();
    invalidate();
  }, [target, cx, cz, radius, way, invalidate]);

  return (
    <>
      <hemisphereLight args={["#ffffff", "#efe4d4", fromAbove ? 0.8 : 1.15]} />
      <primitive object={target} />
      <directionalLight
        ref={sun}
        target={target}
        position={[cx - way.x * 2 * radius, height * 2 * radius, cz - way.z * 2 * radius]}
        intensity={fromAbove ? 1.7 : 4.5}
        color="#ffe9cc"
        castShadow
        shadow-mapSize={isPhone ? [2048, 2048] : [4096, 4096]}
        shadow-camera-left={-radius}
        shadow-camera-right={radius}
        shadow-camera-top={radius}
        shadow-camera-bottom={-radius}
        shadow-camera-near={0.1}
        shadow-camera-far={radius * 5}
        shadow-bias={-0.0003}
        shadow-normalBias={0.02}
        shadow-radius={3}
      />
      <Suspense fallback={<ambientLight intensity={1} />}>
        <Environment files="/materials/interior.hdr" environmentIntensity={0.6} />
      </Suspense>
    </>
  );
}
