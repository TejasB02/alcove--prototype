"use client";

import { useMemo } from "react";
import type { WebGLRenderer } from "three";
import { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import { useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import type { Size } from "@alcove/core";

let ktx2: KTX2Loader | undefined;
function ktx2Loader(renderer: WebGLRenderer) {
  ktx2 ??= new KTX2Loader().setTranscoderPath("/basis/").detectSupport(renderer);
  return ktx2;
}

export function FurnitureModel({ id, detail }: { id: string; detail: "light" | "full" }) {
  const renderer = useThree((s) => s.gl);
  const { scene } = useGLTF(`/models/${id}/${detail}.glb`, false, true, (loader) => {
    loader.setKTX2Loader(ktx2Loader(renderer) as never);
  });
  // Cloned so the same product can stand in the room more than once.
  const object = useMemo(() => {
    const copy = scene.clone();
    copy.traverse((node) => {
      node.castShadow = true;
    });
    return copy;
  }, [scene]);
  return <primitive object={object} />;
}

export function PlaceholderBox({ size }: { size: Size }) {
  const [w, h, d] = [size.width / 1000, size.height / 1000, size.depth / 1000];
  return (
    <mesh position-y={h / 2} castShadow>
      <boxGeometry args={[w, h, d]} />
      <meshStandardMaterial color="#8fb0d6" />
    </mesh>
  );
}
