import { useRef, type ReactNode } from "react";
import type { Group } from "three";
import { useFrame } from "@react-three/fiber";

type Spot = [x: number, y: number, z: number];

/** Hides what is fixed to a wall while the camera is behind that wall, so nothing hangs in mid-air. */
export function Sided({ at, inwards, always, children }: { at: Spot; inwards: Spot; always: boolean; children: ReactNode }) {
  const group = useRef<Group>(null);
  useFrame(({ camera }) => {
    const { x, z } = camera.position;
    group.current!.visible = always || (x - at[0]) * (inwards[0] - at[0]) + (z - at[2]) * (inwards[2] - at[2]) > 0;
  });
  return <group ref={group}>{children}</group>;
}
