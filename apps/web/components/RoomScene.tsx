"use client";

import { Suspense, useMemo } from "react";
import { CanvasTexture, DoubleSide, RepeatWrapping, Shape, SRGBColorSpace } from "three";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { palette, type Room } from "@alcove/core";
import { extent, productOf, useRoom } from "@alcove/core/store";
import { FurnitureModel, Placeholder } from "./Furniture";

const SKIRTING = 0.14;
const BOARDS = 8;
const TILE_METRES = 1.2;

const metres = (mm: number) => mm / 1000;

/** Oak floorboards, drawn once and tiled across the floor. */
function oakTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const g = canvas.getContext("2d")!;
  const board = canvas.width / BOARDS;
  const shades = ["#b98d5c", "#c29767", "#b28553", "#bd9160", "#c69c6d", "#b58a58", "#c09463", "#ae8250"];
  shades.forEach((shade, i) => {
    g.fillStyle = shade;
    g.fillRect(i * board, 0, board, canvas.height);
    g.fillStyle = "rgba(60, 32, 12, 0.45)";
    g.fillRect(i * board, 0, 1.5, canvas.height);
    g.fillRect(i * board, (i * 197) % canvas.height, board, 1.5);
  });
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.setScalar(1 / TILE_METRES);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Walls face into the room and are only drawn from that side, so the near ones never hide the furniture. */
function Walls({ room }: { room: Room }) {
  const corners = room.outline;
  const next = (i: number) => corners[(i + 1) % corners.length]!;
  const clockwise = corners.reduce((sum, p, i) => sum + p.x * next(i).y - next(i).x * p.y, 0) > 0;
  const height = metres(room.height);
  return corners.map((corner, i) => {
    const [from, to] = clockwise ? [corner, next(i)] : [next(i), corner];
    const [dx, dz] = [metres(to.x - from.x), metres(to.y - from.y)];
    const length = Math.hypot(dx, dz);
    return (
      <group key={i} position={[metres(from.x) + dx / 2, 0, metres(from.y) + dz / 2]} rotation-y={-Math.atan2(dz, dx)}>
        <mesh position-y={height / 2} receiveShadow>
          <planeGeometry args={[length, height]} />
          <meshStandardMaterial color="#6b3840" roughness={0.95} />
        </mesh>
        <mesh position={[0, SKIRTING / 2, 0.012]} receiveShadow>
          <planeGeometry args={[length, SKIRTING]} />
          <meshStandardMaterial color={palette.ivory} />
        </mesh>
      </group>
    );
  });
}

export default function RoomScene() {
  const { room, placements } = useRoom();
  const { width, depth } = extent(room);
  const [w, d] = [metres(width), metres(depth)];
  const oak = useMemo(oakTexture, []);
  const floor = useMemo(
    () => new Shape().setFromPoints(room.outline.map((p) => ({ x: metres(p.x), y: metres(p.y) })) as never),
    [room],
  );
  const reach = Math.max(w, d);

  return (
    <div className="canvas">
      <Canvas shadows="percentage" camera={{ position: [w / 2 + reach * 0.55, reach * 1.15, d / 2 + reach * 1.8], fov: 42 }}>
        <hemisphereLight args={["#fff8ec", "#a98c6c", 2]} />
        <directionalLight position={[w * 0.9, 5, d * 1.2]} intensity={2.2} color="#fff1da" castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} />
        <mesh rotation-x={Math.PI / 2} receiveShadow>
          <shapeGeometry args={[floor]} />
          <meshStandardMaterial map={oak} side={DoubleSide} roughness={0.8} />
        </mesh>
        <Walls room={room} />
        {placements.map((placement) => {
          const product = productOf(placement);
          const box = <Placeholder product={product} />;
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
        <OrbitControls target={[w / 2, 0.6, d / 2]} maxPolarAngle={Math.PI / 2.1} />
      </Canvas>
    </div>
  );
}
