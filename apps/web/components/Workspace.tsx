"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { checkDoorway, doorwayCm, doorwayWidth, parseCm, products } from "@alcove/core";
import { doorwayChecks, extent, fitOf, useRoom } from "@alcove/core/store";
import { suggestLayout } from "@/lib/suggestLayout";
import { RoomSetup } from "./RoomSetup";

// Both views need browser canvas APIs, so they never render on the server.
const FloorPlan = dynamic(() => import("./FloorPlan"), { ssr: false });
const RoomScene = dynamic(() => import("./RoomScene"), { ssr: false });

const BUDGET_PENCE = 200_000;

export function Workspace() {
  const { room, placements, accessWidth, setAccessWidth, setRoom, add, replaceAll } = useRoom();
  const [settingUp, setSettingUp] = useState(false);
  const [doorwayText, setDoorwayText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const allFit = placements.every((p) => fitOf(room, p, placements).fits);
  const deliveries = doorwayChecks(placements, room, accessWidth);
  const { width, depth } = extent(room);
  const doorway = doorwayWidth(room, null);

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
        onCancel={() => setSettingUp(false)}
        onRoom={(next) => {
          setRoom(next);
          setSettingUp(false);
        }}
      />
    );
  }

  return (
    <main className="workspace">
      <div className="toolbar">
        <button onClick={() => setSettingUp(true)}>
          Room: {Math.round(width / 10)} × {Math.round(depth / 10)} cm · Change
        </button>
        {products.map((p) => (
          <button key={p.id} onClick={() => add(p.id)}>
            {p.name} · £{(p.pricePence / 100).toLocaleString("en-GB")}
          </button>
        ))}
        <button onClick={suggest}>Suggest a layout under £2,000</button>
        <label>
          Narrowest doorway on the way in{" "}
          <input
            className="short"
            inputMode="decimal"
            placeholder={doorway ? `${Math.round(doorway / 10)} cm` : "cm"}
            value={doorwayText}
            onChange={(e) => {
              setDoorwayText(e.target.value);
              setAccessWidth(parseCm(e.target.value, doorwayCm));
            }}
          />
        </label>
        <div role="status" className="checks">
          {placements.length > 0 && (
            <span className={allFit ? "fits" : "warning"}>{allFit ? "Everything fits the room." : "Something doesn't fit the room."}</span>
          )}
          {deliveries.map((d) => (
            <span key={d.productId} className={d.verdict === "fits" ? "fits" : "warning"}>{d.message}</span>
          ))}
          {placements.length > 0 && deliveries.length === 0 && <span>Type your narrowest doorway to check delivery.</span>}
        </div>
        {error && <span role="alert" className="warning">{error}</span>}
      </div>
      <div className="views">
        <FloorPlan />
        <RoomScene />
      </div>
    </main>
  );
}
