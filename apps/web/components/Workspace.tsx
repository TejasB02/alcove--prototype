"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { checkDoorway, describeFit, doorwayCm, doorwayWidth, formatPounds, parseCm, products, type Product } from "@alcove/core";
import { extent, fitOf, productOf, useRoom } from "@alcove/core/store";
import { canViewInRoom, viewInRoom } from "@/lib/ar";
import { keepRoomSaved } from "@/lib/savedRoom";
import { suggestLayout } from "@/lib/suggestLayout";
import { Finishes } from "./Finishes";
import { Logo } from "./Logo";
import { ProductSymbol } from "./ProductSymbol";
import { RoomSetup } from "./RoomSetup";

// Both views need browser canvas APIs, so they never render on the server.
const FloorPlan = dynamic(() => import("./FloorPlan"), { ssr: false });
const RoomScene = dynamic(() => import("./RoomScene"), { ssr: false });

const BUDGET_PENCE = 200_000;

const cm = (mm: number) => Math.round(mm / 10);
const sizeText = ({ size }: Product) => `${cm(size.width)} × ${cm(size.depth)} × ${cm(size.height)} cm`;

export function Workspace() {
  const { room, isOwnRoom, placements, accessWidth, setAccessWidth, setRoom, add, rotate, remove, replaceAll } = useRoom();
  const [settingUp, setSettingUp] = useState(false);
  const [doorwayText, setDoorwayText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [bigView, setBigView] = useState(false);
  const [canView, setCanView] = useState(false);
  const { width, depth } = extent(room);
  const doorway = doorwayWidth(room, null);

  // Only the browser knows, so the button appears just after the page loads.
  useEffect(() => setCanView(canViewInRoom()), []);

  useEffect(() => {
    const stopSaving = keepRoomSaved();
    const saved = useRoom.getState().accessWidth;
    if (saved) setDoorwayText(String(saved / 10));
    return stopSaving;
  }, []);

  useEffect(() => {
    if (!bigView) return;
    const close = (e: KeyboardEvent) => e.key === "Escape" && setBigView(false);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [bigView]);

  function showSetup(show: boolean) {
    setSettingUp(show);
    window.scrollTo(0, 0);
  }

  const pieces = placements.map((placement) => {
    const product = productOf(placement);
    return { placement, product, fit: fitOf(room, placement, placements), door: checkDoorway(product, room, accessWidth) };
  });
  const allFit = pieces.every((p) => p.fit.fits);
  const total = pieces.reduce((sum, p) => sum + p.product.pricePence, 0);

  async function suggest() {
    setError(null);
    const deliverable = products.filter((p) => checkDoorway(p, room, accessWidth)?.verdict !== "too-big");
    try {
      replaceAll(await suggestLayout(room, deliverable, BUDGET_PENCE));
    } catch {
      setError("Couldn't get a layout. The layout service must be running, and the room must be a rectangle.");
    }
  }

  if (settingUp) {
    return (
      <RoomSetup
        onCancel={() => showSetup(false)}
        onRoom={(next) => {
          setRoom(next);
          showSetup(false);
        }}
      />
    );
  }

  return (
    <div className="workspace">
      <header className="rail">
        <h1><Logo /></h1>
        <section className="rail-room">
          <h2>{isOwnRoom ? "Your room" : "Sample room"}</h2>
          <p className="room-size">{cm(width)} × {cm(depth)} cm</p>
          {isOwnRoom ? (
            <button onClick={() => showSetup(true)}>Change room</button>
          ) : (
            <button className="primary" onClick={() => showSetup(true)}>Set up your room</button>
          )}
          {isOwnRoom && <p className="saved">Saved on this device</p>}
        </section>
        <section className="collection">
          <h2>The collection</h2>
          <ul>
            {products.map((p) => (
              <li key={p.id}>
                <button aria-label={`Add ${p.name}, ${formatPounds(p.pricePence)}`} onClick={() => add(p.id)}>
                  <ProductSymbol product={p} />
                  <span className="piece-name">{p.name}</span>
                  <span className="piece-detail">{sizeText(p)}</span>
                  <span className="piece-price">{formatPounds(p.pricePence)}</span>
                  <span className="plus" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </section>
        <section className="suggest">
          <button className={isOwnRoom ? "primary" : undefined} onClick={suggest}>Suggest a layout under {formatPounds(BUDGET_PENCE)}</button>
          {error && <p role="alert">{error}</p>}
        </section>
      </header>

      <main className="sheet">
        <div className="views">
          <figure>
            <figcaption><strong>Floor plan</strong> Drag to move, double-click to turn</figcaption>
            <FloorPlan />
          </figure>
          <figure className={bigView ? "big" : undefined}>
            <figcaption>
              <strong>Room view</strong> Drag to look around
              <button className="quiet" onClick={() => setBigView(!bigView)}>{bigView ? "Close" : "View larger"}</button>
            </figcaption>
            <RoomScene />
            <Finishes />
          </figure>
        </div>

        <section className="schedule">
          <div className="schedule-head">
            <h2>In your room</h2>
            <p role="status" className={allFit ? "fits" : "warning"}>
              {pieces.length > 0 && (allFit ? "Everything fits the room." : "Something doesn't fit the room.")}
            </p>
            <label>
              Narrowest doorway on the way in
              <span className="measure">
                <input
                  inputMode="decimal"
                  placeholder={doorway ? String(cm(doorway)) : ""}
                  value={doorwayText}
                  onChange={(e) => {
                    setDoorwayText(e.target.value);
                    setAccessWidth(parseCm(e.target.value, doorwayCm));
                  }}
                />
                cm
              </span>
            </label>
          </div>
          {pieces.length === 0 ? (
            <p className="empty">Nothing here yet. Add a piece from the collection to see if it fits.</p>
          ) : (
            <ul>
              {pieces.map(({ placement, product, fit, door }) => (
                <li key={placement.id}>
                  <div>
                    <span className="piece-name">{product.name}</span>
                    <span className="piece-detail">{sizeText(product)}</span>
                  </div>
                  <p className={`verdict ${fit.fits ? "fits" : "warning"}`}>{describeFit(fit)}</p>
                  {door ? (
                    <p className={`verdict ${door.verdict === "fits" ? "fits" : "warning"} ${door.verdict}`}>{door.message}</p>
                  ) : (
                    <p>Type your narrowest doorway to check delivery.</p>
                  )}
                  <span className="piece-price">{formatPounds(product.pricePence)}</span>
                  <div className="row">
                    {canView && product.hasModel && (
                      <button className="primary" aria-label={`See ${product.name} in your room`} onClick={() => viewInRoom(product.id)}>See it in your room</button>
                    )}
                    <button aria-label={`Turn ${product.name}`} onClick={() => rotate(placement.id)}>Turn</button>
                    <button aria-label={`Remove ${product.name}`} onClick={() => remove(placement.id)}>Remove</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {pieces.length > 0 && <p className="total">Total <strong>{formatPounds(total)}</strong></p>}
        </section>
      </main>
    </div>
  );
}
