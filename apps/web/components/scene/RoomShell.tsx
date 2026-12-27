import { Suspense, useEffect, useMemo } from "react";
import type { BufferGeometry, Texture } from "three";
import { originOf, type Fitting, type Home, type HomeRoom, type Point } from "@alcove/core";
import type { Finish } from "@alcove/core/store";
import { floorFinish, wallFinish } from "@/lib/finishes";
import { FittingModel } from "./Fittings";
import { levelFace, reveals, wallFaces, wallsOfRoom, woodwork } from "./geometry";
import { useFloorMaterial, useSharedMaterials, useWallMaterial } from "./materials";
import { floorShading } from "./shading";
import { Sided } from "./Sided";

const PLAIN_CEILINGS = new Set(["kitchen", "bathroom", "utility", "storage"]);

function Floor({ geometry, finish, shading }: { geometry: BufferGeometry; finish: string; shading: Texture }) {
  const { id, metres } = floorFinish(finish);
  return <mesh geometry={geometry} material={useFloorMaterial(id, metres, shading)} receiveShadow />;
}

function PlainFloor({ geometry, finish }: { geometry: BufferGeometry; finish: string }) {
  return <mesh geometry={geometry} receiveShadow><meshStandardMaterial color={floorFinish(finish).colour} roughness={0.8} /></mesh>;
}

function PaintedWalls({ geometry, finish }: { geometry: BufferGeometry; finish: string }) {
  return <mesh geometry={geometry} material={useWallMaterial(wallFinish(finish).colour)} castShadow receiveShadow />;
}

interface ShellProps {
  room: HomeRoom;
  home: Home;
  finish: Finish;
  /** Where furniture and fittings stand, for the soft shading round them. */
  furniture: Point[][];
  fittings: Fitting[];
  roofed: boolean;
  /** Hides the woodwork on walls that are seen from behind. */
  seeThrough: boolean;
}

/**
 * Floor, walls, ceiling and woodwork of one room. Every face looks into the room and is only drawn from that side, so
 * from outside you see straight in, while the walls still cast shadows.
 */
export function RoomShell({ room, home, finish, furniture, fittings, roofed, seeThrough }: ShellProps) {
  const { white, plaster, ceiling } = useSharedMaterials();
  const height = home.height / 1000;
  const origin = originOf(room);
  const parts = useMemo(() => {
    const walls = wallsOfRoom(room, home);
    return {
      floor: levelFace(room.outline, 0, "up"),
      ceiling: levelFace(room.outline, height, "down"),
      walls: wallFaces(walls, height),
      details: walls.map((wall) => ({
        at: wall.at(wall.length / 2, 0, 0),
        inwards: wall.at(wall.length / 2, 0, 1),
        reveals: reveals(wall),
        woodwork: woodwork(wall, height, !PLAIN_CEILINGS.has(room.kind)),
      })),
    };
  }, [room, home, height]);
  useEffect(() => () => {
    [parts.floor, parts.ceiling, parts.walls, ...parts.details.flatMap((d) => [d.reveals, d.woodwork])].forEach((g) => g.dispose());
  }, [parts]);
  const shading = useMemo(() => floorShading(room.outline, furniture), [room.outline, furniture]);
  useEffect(() => () => shading.dispose(), [shading]);

  return (
    <group>
      <Suspense fallback={<PlainFloor geometry={parts.floor} finish={finish.floor} />}>
        <Floor geometry={parts.floor} finish={finish.floor} shading={shading} />
      </Suspense>
      <Suspense fallback={null}>
        <PaintedWalls geometry={parts.walls} finish={finish.walls} />
      </Suspense>
      {parts.details.map((d, i) => (
        <Sided key={i} at={d.at} inwards={d.inwards} always={!seeThrough}>
          <mesh geometry={d.reveals} material={plaster} receiveShadow />
          <mesh geometry={d.woodwork} material={white} receiveShadow />
        </Sided>
      ))}
      <group position={[origin.x / 1000, 0, origin.y / 1000]}>
        {fittings.map((f) => <FittingModel key={f.placement.id} fitting={f} />)}
      </group>
      {roofed && <mesh geometry={parts.ceiling} material={ceiling} castShadow receiveShadow />}
    </group>
  );
}
