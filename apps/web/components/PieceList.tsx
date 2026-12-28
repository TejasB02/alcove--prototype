"use client";

import { useEffect, useState } from "react";
import { checkDoorway, describeFit, doorwayCm, doorwayWidth, formatPounds, parseCm, roomIn } from "@alcove/core";
import { fitOf, productOf, useRoom } from "@alcove/core/store";
import { canViewInRoom, viewInRoom } from "@/lib/ar";
import { cm, sizeText } from "@/lib/words";
import { Icon } from "./Icon";
import { ProductPhoto } from "./ProductPhoto";

interface Props { selectedId: string | null; onSelect: (id: string) => void; onView: (id: string) => void; onRemove: (id: string) => void }

/** Every piece in the room, with whether it fits and will go through the door. Numbers match the floor plan. */
export function PieceList({ selectedId, onSelect, onView, onRemove }: Props) {
  const { home, activeRoom, room, placements, accessWidth, setAccessWidth, rotate } = useRoom();
  const [doorwayText, setDoorwayText] = useState("");
  const [canView, setCanView] = useState(false);
  const doorway = doorwayWidth(room, null);
  const total = placements.reduce((sum, p) => sum + productOf(p).pricePence, 0);
  const isWrong = doorwayText.trim() !== "" && parseCm(doorwayText, doorwayCm) === null;

  // Only the browser knows, so the button appears just after the page loads.
  useEffect(() => setCanView(canViewInRoom()), []);
  // Fills the box from the last visit, without fighting with someone who is typing.
  useEffect(() => {
    if (accessWidth !== null) setDoorwayText((text) => (parseCm(text, doorwayCm) === accessWidth ? text : String(accessWidth / 10)));
  }, [accessWidth]);

  return (
    <section className="pieces" id="pieces" aria-labelledby="pieces-title">
      <div className="pieces-head">
        <h2 id="pieces-title">In the {roomIn(home, activeRoom).name.toLowerCase()}</h2>
        <div className="doorway">
          <label htmlFor="doorway">Narrowest doorway on the way in</label>
          <span className="measure">
            <input
              id="doorway"
              inputMode="decimal"
              placeholder={doorway ? String(cm(doorway)) : ""}
              value={doorwayText}
              aria-invalid={isWrong}
              aria-describedby={isWrong ? "doorway-problem" : undefined}
              onChange={(e) => {
                setDoorwayText(e.target.value);
                setAccessWidth(parseCm(e.target.value, doorwayCm));
              }}
            />
            cm
          </span>
          {isWrong && <p id="doorway-problem" className="warning">Enter a width between {doorwayCm.min} and {doorwayCm.max} cm.</p>}
        </div>
      </div>
      {placements.length === 0 ? (
        <p className="empty">Nothing here yet. Add a piece of furniture to see if it fits.</p>
      ) : (
        <ol className="piece-rows">
          {placements.map((placement, i) => {
            const product = productOf(placement);
            const fit = fitOf(room, placement, placements);
            const door = checkDoorway(product, room, accessWidth);
            return (
              <li key={placement.id} className={placement.id === selectedId ? "is-selected" : undefined}>
                <button className="piece-picture" aria-label={`View ${product.name} in 3D`} onClick={() => onView(product.id)}><ProductPhoto product={product} /></button>
                <div className="piece-name">
                  <button className="plain" aria-pressed={placement.id === selectedId} title="Show on the floor plan" onClick={() => onSelect(placement.id)}><span className="piece-number">{i + 1}</span> {product.name}</button>
                  <span className="muted">{sizeText(product)}</span>
                </div>
                <div className="piece-checks">
                  <p className={`verdict ${fit.fits ? "fits" : "warning"}`}>{describeFit(fit)}</p>
                  {door ? <p className={`verdict ${door.verdict === "fits" ? "fits" : "warning"}`}>{door.message}</p> : <p className="muted">Type your narrowest doorway to check delivery.</p>}
                </div>
                <span className="piece-price">{formatPounds(product.pricePence)}</span>
                <div className="piece-actions">
                  {canView && product.hasModel && <button className="primary" aria-label={`See ${product.name} in your room`} onClick={() => viewInRoom(product.id)}>See it in your room</button>}
                  <button aria-label={`Turn ${product.name}`} onClick={() => rotate(placement.id)}><Icon name="turn" size={18} /> Turn</button>
                  <button aria-label={`Remove ${product.name}`} onClick={() => onRemove(placement.id)}><Icon name="remove" size={18} /> Remove</button>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {placements.length > 0 && <p className="total">Total <strong>{formatPounds(total)}</strong></p>}
    </section>
  );
}
