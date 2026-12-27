import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react";
import { DoubleSide, MeshBasicMaterial, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, type Texture } from "three";
import { useTexture } from "@react-three/drei";
import { palette } from "@alcove/core";
import { outlook, wallShading } from "./shading";

function makeShared() {
  const corners = wallShading();
  return {
    corners,
    white: new MeshStandardMaterial({ color: "#f4f0e8", roughness: 0.42 }),
    plaster: new MeshStandardMaterial({ color: "#f3efe7", roughness: 0.9 }),
    ceiling: new MeshStandardMaterial({ color: "#f6f3ec", roughness: 0.95 }),
    frontDoor: new MeshStandardMaterial({ color: palette.claret, roughness: 0.32 }),
    brass: new MeshStandardMaterial({ color: "#c9a25a", roughness: 0.28, metalness: 1 }),
    glass: new MeshStandardMaterial({ color: "#dfeaf0", roughness: 0.02, transparent: true, opacity: 0.1, depthWrite: false }),
    outside: new MeshBasicMaterial({ map: outlook(), toneMapped: false }),
    linen: new MeshStandardMaterial({ color: "#e4dac8", roughness: 1, side: DoubleSide }),
    ceramic: new MeshStandardMaterial({ color: "#fbfaf6", roughness: 0.08 }),
    steel: new MeshStandardMaterial({ color: "#c9ccce", roughness: 0.25, metalness: 1 }),
    mirror: new MeshStandardMaterial({ color: "#e8eef0", roughness: 0.02, metalness: 1 }),
    blackGlass: new MeshStandardMaterial({ color: "#14161a", roughness: 0.08 }),
    cabinet: new MeshStandardMaterial({ color: "#56665a", roughness: 0.5 }),
    worktop: new MeshStandardMaterial({ color: "#e9e4da", roughness: 0.22 }),
    shade: new MeshStandardMaterial({ color: "#efe3cd", roughness: 1, side: DoubleSide, emissive: "#ffdca8", emissiveIntensity: 0.25 }),
    cut: new MeshStandardMaterial({ color: "#efe9de", roughness: 0.9 }),
    render: new MeshStandardMaterial({ color: "#e6dfd2", roughness: 0.95 }),
  };
}

const Shared = createContext<ReturnType<typeof makeShared> | null>(null);
export const useSharedMaterials = () => useContext(Shared)!;

export function SharedMaterials({ children }: { children: ReactNode }) {
  const shared = useMemo(makeShared, []);
  useEffect(() => () => Object.values(shared).forEach((item) => item.dispose()), [shared]);
  return <Shared value={shared}>{children}</Shared>;
}

function repeat(textures: Texture[], metres: number) {
  return textures.map((original, i) => {
    const texture = original.clone();
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.repeat.setScalar(1 / metres);
    texture.anisotropy = 8;
    if (i === 0) texture.colorSpace = SRGBColorSpace;
    texture.needsUpdate = true;
    return texture;
  });
}

/** Colour, surface relief and shine from photographs of a real material, repeated at its real size. */
export function useFloorMaterial(id: string, metres: number, shading: Texture) {
  const pictures = useTexture([`/materials/${id}/colour.webp`, `/materials/${id}/normal.webp`, `/materials/${id}/rough.webp`]);
  const material = useMemo(() => {
    const [map, normalMap, roughnessMap] = repeat(pictures, metres);
    return new MeshStandardMaterial({ map, normalMap, roughnessMap });
  }, [pictures, metres]);
  material.aoMap = shading;
  useEffect(() => () => {
    material.map?.dispose();
    material.normalMap?.dispose();
    material.roughnessMap?.dispose();
    material.dispose();
  }, [material]);
  return material;
}

/** Painted plaster: one flat colour, with the faint unevenness of a roller. */
export function useWallMaterial(colour: string) {
  const { corners } = useSharedMaterials();
  const pictures = useTexture(["/materials/plaster/normal.webp", "/materials/plaster/rough.webp"]);
  const material = useMemo(() => {
    const [normalMap, roughnessMap] = repeat(pictures, 1.5);
    normalMap!.colorSpace = "";
    const made = new MeshStandardMaterial({ normalMap, roughnessMap, roughness: 1, aoMap: corners, aoMapIntensity: 1 });
    made.normalScale.setScalar(0.5);
    return made;
  }, [pictures, corners]);
  material.color.set(colour);
  useEffect(() => () => {
    material.normalMap?.dispose();
    material.roughnessMap?.dispose();
    material.dispose();
  }, [material]);
  return material;
}
