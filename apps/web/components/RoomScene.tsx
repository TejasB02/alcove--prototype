"use client";

import { Suspense, useEffect, useMemo } from "react";
import { CanvasTexture, DoubleSide, RepeatWrapping, Shape, SRGBColorSpace, Vector3, type PerspectiveCamera } from "three";
import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { palette, type Point, type Room } from "@alcove/core";
import { extent, productOf, useRoom } from "@alcove/core/store";
import { floorFinish, wallFinish } from "@/lib/finishes";
import { FurnitureModel, Placeholder } from "./Furniture";

const SKIRTING = 0.14;
const DOOR_HEIGHT = 1.981;
/** A marked door this close to a wall belongs to it. */
const DOOR_REACH_MM = 200;
const TILE_METRES = 1.2;
/** Where the camera looks from, before it is moved back far enough to see the whole room. */
const VIEW_FROM = new Vector3(0.42, 0.85, 1.3).normalize();

const metres = (mm: number) => mm / 1000;

/** Floorboards, or a plain floor when there is only one shade. Drawn once and tiled. */
function floorTexture(shades: string[]) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const g = canvas.getContext("2d")!;
  const board = canvas.width / shades.length;
  shades.forEach((shade, i) => {
    g.fillStyle = shade;
    g.fillRect(i * board, 0, board, canvas.height);
    if (shades.length === 1) return;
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

/** A four-panel door in its frame, standing just proud of the wall. */
function Door({ x, width }: { x: number; width: number }) {
  const panel = { width: width * 0.32, low: DOOR_HEIGHT * 0.3, high: DOOR_HEIGHT * 0.45 };
  return (
    <group position={[x, 0, 0.014]}>
      <mesh position-y={(DOOR_HEIGHT + 0.08) / 2} receiveShadow>
        <planeGeometry args={[width + 0.16, DOOR_HEIGHT + 0.08]} />
        <meshStandardMaterial color="#fffdf8" />
      </mesh>
      <mesh position={[0, DOOR_HEIGHT / 2, 0.004]} receiveShadow>
        <planeGeometry args={[width, DOOR_HEIGHT]} />
        <meshStandardMaterial color="#ded5c4" />
      </mesh>
      {[-1, 1].map((side) =>
        [{ y: 0.42, h: panel.low }, { y: 1.35, h: panel.high }].map(({ y, h }) => (
          <mesh key={`${side}${y}`} position={[side * width * 0.21, y, 0.008]} receiveShadow>
            <planeGeometry args={[panel.width, h]} />
            <meshStandardMaterial color="#cdc3b0" />
          </mesh>
        )),
      )}
      <mesh position={[width * 0.44, 0.95, 0.012]}>
        <circleGeometry args={[0.03, 24]} />
        <meshStandardMaterial color={palette.brass} />
      </mesh>
    </group>
  );
}

/** Walls face into the room and are only drawn from that side, so the near ones never hide the furniture. */
function Walls({ room, colour }: { room: Room; colour: string }) {
  const corners = room.outline;
  const next = (i: number) => corners[(i + 1) % corners.length]!;
  const clockwise = corners.reduce((sum, p, i) => sum + p.x * next(i).y - next(i).x * p.y, 0) > 0;
  const height = metres(room.height);
  return corners.map((corner, i) => {
    const [from, to] = clockwise ? [corner, next(i)] : [next(i), corner];
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const [ux, uy] = [(to.x - from.x) / length, (to.y - from.y) / length];
    const along = (p: Point) => (p.x - from.x) * ux + (p.y - from.y) * uy;
    const off = (p: Point) => Math.abs((p.x - from.x) * uy - (p.y - from.y) * ux);
    const doors = room.keepClear.flatMap(({ id, door }) => {
      if (!door) return [];
      const ends = [{ x: door.x1, y: door.y1 }, { x: door.x2, y: door.y2 }];
      const [a, b] = ends.map(along).sort((p, q) => p - q) as [number, number];
      const onThisWall = ends.every((p) => off(p) < DOOR_REACH_MM) && a > -DOOR_REACH_MM && b < length + DOOR_REACH_MM;
      return onThisWall && b - a > DOOR_REACH_MM ? [{ id, x: metres((a + b - length) / 2), width: metres(b - a) }] : [];
    });
    return (
      <group key={i} position={[metres((from.x + to.x) / 2), 0, metres((from.y + to.y) / 2)]} rotation-y={-Math.atan2(uy, ux)}>
        <mesh position-y={height / 2} receiveShadow>
          <planeGeometry args={[metres(length), height]} />
          <meshStandardMaterial color={colour} roughness={0.95} />
        </mesh>
        <mesh position={[0, SKIRTING / 2, 0.01]} receiveShadow>
          <planeGeometry args={[metres(length), SKIRTING]} />
          <meshStandardMaterial color={palette.ivory} />
        </mesh>
        {doors.map((d) => <Door key={d.id} x={d.x} width={d.width} />)}
      </group>
    );
  });
}

/** Moves the camera back until the whole room is in view, whatever the shape of the screen. */
function FitRoom({ width, depth, height }: { width: number; depth: number; height: number }) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const middle = new Vector3(width / 2, height * 0.35, depth / 2);
    const upright = Math.tan((camera.fov * Math.PI) / 360);
    const sideways = upright * (size.width / size.height);
    const [right, up] = [new Vector3(), new Vector3()];
    camera.position.copy(middle).add(VIEW_FROM);
    camera.lookAt(middle);
    camera.updateMatrixWorld();
    camera.matrixWorld.extractBasis(right, up, new Vector3());
    // Each corner of the room sets a least distance; the furthest one wins.
    let distance = 0;
    for (const x of [0, width]) for (const y of [0, height]) for (const z of [0, depth]) {
      const corner = new Vector3(x, y, z).sub(middle);
      const spread = Math.max(Math.abs(corner.dot(right)) / sideways, Math.abs(corner.dot(up)) / upright);
      distance = Math.max(distance, spread + corner.dot(VIEW_FROM));
    }
    camera.position.copy(middle).addScaledVector(VIEW_FROM, distance * 1.04);
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, size, width, depth, height, invalidate]);
  return <OrbitControls target={[width / 2, height * 0.35, depth / 2]} maxPolarAngle={Math.PI / 2.1} enableZoom={size.width > 500} />;
}

export default function RoomScene() {
  const { room, placements, finish } = useRoom();
  const { width, depth } = extent(room);
  const [w, d] = [metres(width), metres(depth)];
  const boards = useMemo(() => floorTexture(floorFinish(finish.floor).shades), [finish.floor]);
  useEffect(() => () => boards.dispose(), [boards]);
  const floor = useMemo(
    () => new Shape().setFromPoints(room.outline.map((p) => ({ x: metres(p.x), y: metres(p.y) })) as never),
    [room],
  );

  return (
    <div className="canvas">
      <Canvas shadows="percentage" camera={{ fov: 42 }}>
        <hemisphereLight args={["#fff8ec", "#a98c6c", 2]} />
        <directionalLight position={[w * 0.9, 5, d * 1.2]} intensity={2.2} color="#fff1da" castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} />
        <mesh rotation-x={Math.PI / 2} receiveShadow>
          <shapeGeometry args={[floor]} />
          <meshStandardMaterial map={boards} side={DoubleSide} roughness={0.8} />
        </mesh>
        <Walls room={room} colour={wallFinish(finish.walls).colour} />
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
        <FitRoom width={w} depth={d} height={metres(room.height)} />
      </Canvas>
    </div>
  );
}
