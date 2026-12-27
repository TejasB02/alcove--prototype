"use client";

import { Suspense, useMemo } from "react";
import { DoubleSide, Shape } from "three";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { productOf, useRoom } from "@alcove/core/store";
import { FurnitureModel, PlaceholderBox } from "./Furniture";

const metres = (mm: number) => mm / 1000;

export default function RoomScene() {
  const { room, placements } = useRoom();
  const centreX = metres(Math.max(...room.outline.map((p) => p.x)) / 2);
  const centreZ = metres(Math.max(...room.outline.map((p) => p.y)) / 2);
  const floor = useMemo(
    () => new Shape().setFromPoints(room.outline.map((p) => ({ x: metres(p.x), y: metres(p.y) })) as never),
    [room],
  );

  return (
    <Canvas shadows="percentage" camera={{ position: [centreX, 3.6, centreZ * 2 + 3], fov: 45 }}>
      <color attach="background" args={["#eceae4"]} />
      <hemisphereLight intensity={1.6} />
      <directionalLight position={[4, 6, 5]} intensity={2} castShadow />
      <mesh rotation-x={Math.PI / 2} receiveShadow>
        <shapeGeometry args={[floor]} />
        <meshStandardMaterial color="#d8c7a8" side={DoubleSide} />
      </mesh>
      {placements.map((placement) => {
        const product = productOf(placement);
        const box = <PlaceholderBox size={product.size} />;
        return (
          <group
            key={placement.id}
            position={[metres(placement.x), 0, metres(placement.y)]}
            rotation-y={(-placement.rotation * Math.PI) / 180}
          >
            {product.hasModel ? (
              // Box, then light model, then full model: never an empty spinner.
              <Suspense fallback={box}>
                <Suspense fallback={<FurnitureModel id={product.id} detail="light" />}>
                  <FurnitureModel id={product.id} detail="full" />
                </Suspense>
              </Suspense>
            ) : (
              box
            )}
          </group>
        );
      })}
      <OrbitControls target={[centreX, 0.4, centreZ]} maxPolarAngle={Math.PI / 2.1} />
    </Canvas>
  );
}
