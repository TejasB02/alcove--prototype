"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { NeutralToneMapping, Vector3 } from "three";
import { Canvas } from "@react-three/fiber";
import { Environment } from "@react-three/drei";
import { checkDoorway, formatPounds, freeSpot, products, roomIn, type Product } from "@alcove/core";
import { productOf, useRoom } from "@alcove/core/store";
import { canViewInRoom, viewInRoom } from "@/lib/ar";
import { cm } from "@/lib/words";
import { FurnitureModel, Placeholder } from "./Furniture";
import { Icon } from "./Icon";
import { Orbit, type OrbitHandle } from "./scene/Orbit";
import { ViewButtons } from "./ViewButtons";

const VIEW_FROM = new Vector3(0.6, 0.42, 1).normalize();
const TURN = Math.PI / 12;

interface Props { product: Product; onAdd: () => void; onView: (id: string) => void; onClose: () => void }

/** One piece by itself in 3D, with everything needed to decide whether it will work in this room. */
export default function ProductPreview({ product, onAdd, onView, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const view = useRef<OrbitHandle>(null);
  const [canView] = useState(canViewInRoom);
  const { room, home, activeRoom, placements, accessWidth } = useRoom();
  const { width, depth, height } = product.size;
  const box = useMemo(() => ({ x: -width / 2000, z: -depth / 2000, width: width / 1000, depth: depth / 1000, height: height / 1000 }), [width, depth, height]);
  const hasSpace = useMemo(() => freeSpot(room, product.size, placements.map((p) => ({ placement: p, size: productOf(p).size }))) !== null, [room, product, placements]);
  const door = checkDoorway(product, room, accessWidth);
  const roomName = roomIn(home, activeRoom).name.toLowerCase();
  const at = products.indexOf(product);
  const neighbour = (step: number) => products[(at + step + products.length) % products.length]!;

  useEffect(() => {
    dialog.current!.showModal();
    addButton.current!.focus({ preventScroll: true });
  }, []);

  const stand = <Placeholder product={product} />;
  return (
    <dialog
      ref={dialog}
      className="preview-dialog"
      aria-labelledby="preview-name"
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClose={onClose}
      onClick={(e) => e.target === dialog.current && onClose()}
    >
      <div className="preview-body">
        <div
          className="turntable"
          data-testid="turntable"
          tabIndex={0}
          role="group"
          aria-label={`${product.name} in 3D. Use the left and right arrow keys to turn it.`}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") view.current?.turn(-TURN);
            else if (e.key === "ArrowRight") view.current?.turn(TURN);
            else return;
            e.preventDefault();
          }}
        >
          <Canvas shadows="percentage" frameloop="demand" dpr={[1, 2]} gl={{ toneMapping: NeutralToneMapping }}>
            <hemisphereLight args={["#ffffff", "#e9e2d6", 1.2]} />
            <directionalLight position={[-1.6, 4, 1.8]} intensity={2.2} color="#fff2df" castShadow shadow-mapSize={[2048, 2048]} shadow-radius={6} shadow-bias={-0.0004} shadow-normalBias={0.02} shadow-camera-left={-2} shadow-camera-right={2} shadow-camera-top={2} shadow-camera-bottom={-2} />
            <Suspense fallback={<ambientLight intensity={1} />}><Environment files="/materials/interior.hdr" environmentIntensity={0.8} /></Suspense>
            {product.hasModel ? (
              <Suspense key={product.id} fallback={stand}>
                <Suspense fallback={<FurnitureModel id={product.id} detail="light" />}><FurnitureModel id={product.id} detail="full" /></Suspense>
              </Suspense>
            ) : stand}
            <mesh rotation-x={-Math.PI / 2} receiveShadow>
              <planeGeometry args={[8, 8]} />
              <shadowMaterial opacity={0.2} />
            </mesh>
            <Orbit box={box} from={VIEW_FROM} aim={0.5} air={1.12} wheelZooms handle={view} />
          </Canvas>
          <ViewButtons view={view} />
          <p className="hint">Drag to turn</p>
        </div>

        <div className="preview-details">
          <h2 id="preview-name">{product.name}</h2>
          <p className="preview-price">{formatPounds(product.pricePence)}</p>
          <dl className="measures">
            <div><dt>Width</dt><dd>{cm(width)} cm</dd></div>
            <div><dt>Depth</dt><dd>{cm(depth)} cm</dd></div>
            <div><dt>Height</dt><dd>{cm(height)} cm</dd></div>
          </dl>
          <p className={`verdict ${hasSpace ? "fits" : "warning"}`}>{hasSpace ? `There's space for it in the ${roomName}.` : `There's no clear space for it in the ${roomName} now.`}</p>
          {door ? (
            <p className={`verdict ${door.verdict === "fits" ? "fits" : "warning"}`}>{door.message}</p>
          ) : (
            <p className="muted">Type your narrowest doorway under the room to check delivery.</p>
          )}
          <button ref={addButton} className="primary" onClick={onAdd}><Icon name="plus" /> Add to {roomName}</button>
          {canView && product.hasModel && <button onClick={() => viewInRoom(product.id)}><Icon name="cube" /> See it in your room</button>}
          <div className="preview-nav">
            <button className="plain" onClick={() => onView(neighbour(-1).id)}><Icon name="back" /> Previous</button>
            <span className="muted">{at + 1} of {products.length}</span>
            <button className="plain" onClick={() => onView(neighbour(1).id)}>Next <Icon name="next" /></button>
          </div>
        </div>
        <button className="icon-button preview-close" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
      </div>
    </dialog>
  );
}
