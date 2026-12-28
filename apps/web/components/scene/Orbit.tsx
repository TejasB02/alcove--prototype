import { useCallback, useEffect, useImperativeHandle, useRef, type ComponentRef, type Ref } from "react";
import { Vector3, type PerspectiveCamera } from "three";
import { useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";

/** Lets ordinary buttons and keys do what dragging and scrolling do. */
export interface OrbitHandle {
  /** Below 1 moves closer; above 1 moves away. */
  zoom: (by: number) => void;
  /** Goes round by an angle in radians. */
  turn: (by: number) => void;
  reset: () => void;
}

/** What to look at, in metres. */
export interface Box { x: number; z: number; width: number; depth: number; height: number }

interface OrbitProps {
  box: Box;
  /** The direction to look from, one unit long. */
  from: Vector3;
  /** How far up the box to look, from 0 to 1. */
  aim: number;
  /** Space left round the box: 1 is none. */
  air: number;
  /** Off where the page itself scrolls, so the wheel is never trapped. */
  wheelZooms: boolean;
  handle?: Ref<OrbitHandle>;
}

/** Moves the camera back until everything is in view, whatever the shape of the screen, then lets it go round. */
export function Orbit({ box, from, aim, air, wheelZooms, handle }: OrbitProps) {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const { x, z, width, depth, height } = box;

  const reset = useCallback(() => {
    const middle = new Vector3(x + width / 2, height * aim, z + depth / 2);
    camera.fov = 36;
    camera.near = 0.05;
    const upright = Math.tan((camera.fov * Math.PI) / 360);
    const sideways = upright * (size.width / size.height);
    const [right, up] = [new Vector3(), new Vector3()];
    camera.position.copy(middle).add(from);
    camera.lookAt(middle);
    camera.updateMatrixWorld();
    camera.matrixWorld.extractBasis(right, up, new Vector3());
    // Each corner sets a least distance; the furthest one wins.
    let distance = 0;
    for (const cx of [x, x + width]) for (const cy of [0, height]) for (const cz of [z, z + depth]) {
      const corner = new Vector3(cx, cy, cz).sub(middle);
      const spread = Math.max(Math.abs(corner.dot(right)) / sideways, Math.abs(corner.dot(up)) / upright);
      distance = Math.max(distance, spread + corner.dot(from));
    }
    distance *= air;
    camera.position.copy(middle).addScaledVector(from, distance);
    camera.updateProjectionMatrix();
    const orbit = controls.current;
    if (orbit) {
      orbit.target.copy(middle);
      orbit.minDistance = distance * 0.35;
      orbit.maxDistance = distance * 1.6;
      orbit.update();
    }
    invalidate();
  }, [camera, size, x, z, width, depth, height, from, aim, air, invalidate]);

  useEffect(reset, [reset]);

  useImperativeHandle(handle, () => ({
    zoom(by) {
      const orbit = controls.current;
      if (!orbit) return;
      const away = camera.position.clone().sub(orbit.target);
      away.setLength(Math.min(orbit.maxDistance, Math.max(orbit.minDistance, away.length() * by)));
      camera.position.copy(orbit.target).add(away);
      orbit.update();
      invalidate();
    },
    turn(by) {
      const orbit = controls.current;
      if (!orbit) return;
      camera.position.sub(orbit.target).applyAxisAngle(camera.up, by).add(orbit.target);
      orbit.update();
      invalidate();
    },
    reset,
  }), [camera, invalidate, reset]);

  return <OrbitControls ref={controls} maxPolarAngle={Math.PI / 2.1} enableZoom={wheelZooms} enablePan={false} />;
}
