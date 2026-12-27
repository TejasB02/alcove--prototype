"use client";

import { Suspense, useEffect, useMemo } from "react";
import { NeutralToneMapping, Plane, Vector3, type PerspectiveCamera } from "three";
import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { footprint, originOf, roomIn, roomOf, walkMap, wallsPlan, type Home, type Placement, type Point } from "@alcove/core";
import { extent, layoutOf, productOf, useRoom } from "@alcove/core/store";
import { FurnitureModel, Placeholder } from "./Furniture";
import { outerWalls, wallFaces, wallTops } from "./scene/geometry";
import { Lighting, type Bounds } from "./scene/Lighting";
import { SharedMaterials, useSharedMaterials } from "./scene/materials";
import { OpeningFitting } from "./scene/Openings";
import { RoomShell } from "./scene/RoomShell";
import { Walker } from "./scene/Walker";

export type ViewMode = "room" | "floor" | "walk";

/** Where the camera looks from, before it is moved back far enough to see everything. */
const VIEW_FROM: Record<Exclude<ViewMode, "walk">, Vector3> = {
  room: new Vector3(0.42, 0.85, 1.3).normalize(),
  floor: new Vector3(0.25, 1.9, 1.15).normalize(),
};
/** Walls are cut off here in the view of the whole floor, so every room can be seen. */
const CUT_HEIGHT = 1.45;
const nothing: Point[][] = [];

/** Moves the camera back until everything is in view, whatever the shape of the screen. */
function Overview({ bounds, height, from }: { bounds: Bounds; height: number; from: Vector3 }) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const { x, z, width, depth } = bounds;
  useEffect(() => {
    const middle = new Vector3(x + width / 2, height * 0.35, z + depth / 2);
    camera.fov = 36;
    camera.near = 0.1;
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
    camera.position.copy(middle).addScaledVector(from, distance * 1.04);
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, size, x, z, width, depth, height, from, invalidate]);
  return <OrbitControls target={[x + width / 2, height * 0.35, z + depth / 2]} maxPolarAngle={Math.PI / 2.1} enableZoom={size.width > 500} />;
}

/** Cuts everything off at a height, like the lid of a doll's house coming off. */
function CutAt({ height }: { height: number }) {
  const { gl, invalidate } = useThree();
  useEffect(() => {
    gl.clippingPlanes = [new Plane(new Vector3(0, -1, 0), height)];
    invalidate();
    return () => { gl.clippingPlanes = []; };
  }, [gl, height, invalidate]);
  return null;
}

/** The thickness of the walls, which only shows when looking down on the whole floor. */
function CutWalls({ home }: { home: Home }) {
  const { cut, render } = useSharedMaterials();
  const parts = useMemo(() => {
    const { walls, outside } = wallsPlan(home);
    return { tops: wallTops(walls, CUT_HEIGHT - 0.004), faces: wallFaces(outerWalls(outside, home), home.height / 1000) };
  }, [home]);
  useEffect(() => () => Object.values(parts).forEach((g) => g.dispose()), [parts]);
  return (
    <>
      <mesh geometry={parts.tops} material={cut} />
      <mesh geometry={parts.faces} material={render} receiveShadow />
    </>
  );
}

function Piece({ placement }: { placement: Placement }) {
  const product = productOf(placement);
  const box = <Placeholder product={product} />;
  return (
    <group position={[placement.x / 1000, 0, placement.y / 1000]} rotation-y={(-placement.rotation * Math.PI) / 180}>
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
}

export default function RoomScene({ mode }: { mode: ViewMode }) {
  const state = useRoom();
  const { home, activeRoom, enterRoom } = state;
  const { layouts, placements, finish } = state;

  const fittings = useMemo(() => Object.fromEntries(home.rooms.map((r) => [r.id, roomOf(home, r.id).fittings ?? []])), [home]);
  const rooms = useMemo(() => {
    const now = { home, activeRoom, layouts, placements, finish };
    return home.rooms.map((room) => {
      const layout = layoutOf(now, room.id);
      const origin = originOf(room);
      const inHome = (p: Point) => ({ x: p.x + origin.x, y: p.y + origin.y });
      const shapes = [
        ...layout.placements.map((p) => footprint(p, productOf(p).size)),
        ...fittings[room.id]!.map((f) => footprint(f.placement, f.size)),
      ].map((shape) => shape.map(inHome));
      return { room, origin, ...layout, furniture: shapes.length > 0 ? shapes : nothing, fittings: fittings[room.id]! };
    });
  }, [home, activeRoom, layouts, placements, finish, fittings]);
  const map = useMemo(() => (mode === "walk" ? walkMap(home, rooms.flatMap((r) => r.furniture)) : null), [mode, home, rooms]);

  const shown = mode === "room" ? rooms.filter((r) => r.room.id === activeRoom) : rooms;
  const boundsOf = (outline: Point[]): Bounds => {
    const { x, y } = originOf({ outline } as Parameters<typeof originOf>[0]);
    const { width, depth } = extent({ outline });
    return { x: x / 1000, z: y / 1000, width: width / 1000, depth: depth / 1000 };
  };
  const everything = useMemo(() => boundsOf(home.rooms.flatMap((r) => r.outline)), [home]);
  const inView = useMemo(() => (mode === "room" ? boundsOf(roomIn(home, activeRoom).outline) : everything), [mode, home, activeRoom, everything]);
  const openings = mode === "room" ? home.openings.filter((o) => o.rooms.includes(activeRoom)) : home.openings;

  return (
    <div className={`canvas ${mode === "walk" ? "walking" : ""}`} data-testid="room-view">
      <Canvas shadows="percentage" frameloop="demand" dpr={[1, 2]} gl={{ toneMapping: NeutralToneMapping, toneMappingExposure: 1 }}>
        {mode === "walk" && <color attach="background" args={["#e8eef2"]} />}
        <Lighting home={home} roomId={activeRoom} bounds={inView} fromAbove={mode === "floor"} />
        <SharedMaterials>
          {shown.map(({ room, finish: chosen, furniture, fittings: inRoom, origin, placements: pieces }) => (
            <group key={room.id}>
              <RoomShell room={room} home={home} finish={chosen} furniture={furniture} fittings={inRoom} roofed={mode !== "floor"} seeThrough={mode === "room"} />
              <group position={[origin.x / 1000, 0, origin.y / 1000]}>
                {pieces.map((p) => <Piece key={p.id} placement={p} />)}
              </group>
            </group>
          ))}
          {openings.map((o) => <OpeningFitting key={o.id} opening={o} home={home} seenFrom={mode === "room" ? activeRoom : null} />)}
          {mode === "floor" && <CutWalls home={home} />}
        </SharedMaterials>
        {mode === "floor" && <CutAt height={CUT_HEIGHT} />}
        {mode === "walk" && map ? (
          <Walker home={home} map={map} roomId={activeRoom} onRoom={enterRoom} />
        ) : (
          <Overview key={mode} bounds={inView} height={mode === "floor" ? CUT_HEIGHT : home.height / 1000} from={VIEW_FROM[mode === "floor" ? "floor" : "room"]} />
        )}
      </Canvas>
    </div>
  );
}
