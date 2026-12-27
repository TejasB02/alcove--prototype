"use client";

import { useMemo } from "react";
import type { WebGLRenderer } from "three";
import { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import { useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { ARM_MM, BACK_MM, seatOf, type Product } from "@alcove/core";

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

type Block = { at: [x: number, y: number, z: number]; size: [width: number, height: number, depth: number] };

/** Stands in for a missing model at the stated size: a plain sofa or chair shape, or a box for anything else. */
export function Placeholder({ product }: { product: Product }) {
  const [w, h, d] = [product.size.width / 1000, product.size.height / 1000, product.size.depth / 1000];
  const [arm, back] = [ARM_MM / 1000, BACK_MM / 1000];
  const blocks: Block[] = seatOf(product)
    ? [
        { at: [0, h / 2, (back - d) / 2], size: [w, h, back] },
        { at: [0, h * 0.26, back / 2], size: [w - 2 * arm, h * 0.52, d - back] },
        { at: [(arm - w) / 2, h * 0.36, back / 2], size: [arm, h * 0.72, d - back] },
        { at: [(w - arm) / 2, h * 0.36, back / 2], size: [arm, h * 0.72, d - back] },
      ]
    : [{ at: [0, h / 2, 0], size: [w, h, d] }];
  return blocks.map(({ at, size }, i) => (
    <mesh key={i} position={at} castShadow receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color="#cbb892" roughness={0.9} />
    </mesh>
  ));
}
