"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { products } from "@alcove/core";
import { suggestLayout } from "@/lib/suggestLayout";
import { fitOf, useRoom } from "@alcove/core/store";

// Both views need browser canvas APIs, so they never render on the server.
const FloorPlan = dynamic(() => import("./FloorPlan"), { ssr: false });
const RoomScene = dynamic(() => import("./RoomScene"), { ssr: false });

const BUDGET_PENCE = 200_000;

export function Workspace() {
  const { room, placements, add, replaceAll } = useRoom();
  const [error, setError] = useState<string | null>(null);
  const allFit = placements.every((p) => fitOf(room, p, placements).fits);

  async function suggest() {
    setError(null);
    try {
      replaceAll(await suggestLayout(room, products, BUDGET_PENCE));
    } catch {
      setError("Couldn't get a layout. Is the layout service running?");
    }
  }

  return (
    <main className="workspace">
      <div className="toolbar">
        {products.map((p) => (
          <button key={p.id} onClick={() => add(p.id)}>
            {p.name} · £{(p.pricePence / 100).toLocaleString("en-GB")}
          </button>
        ))}
        <button onClick={suggest}>Suggest a layout under £2,000</button>
        <span role="status" className={allFit ? "fits" : "warning"}>
          {allFit ? "Everything fits" : "Something doesn't fit"}
        </span>
        {error && <span role="alert" className="warning">{error}</span>}
      </div>
      <div className="views">
        <FloorPlan />
        <RoomScene />
      </div>
    </main>
  );
}
