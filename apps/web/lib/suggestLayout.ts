import type { Placement, Product, Room } from "@alcove/core";

/** Asks the Python service (OR-Tools) which pieces to buy and where to put them. */
export async function suggestLayout(room: Room, products: Product[], budgetPence: number): Promise<Placement[]> {
  const response = await fetch("/api/layout/optimise", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ room, products, budgetPence }),
  });
  if (!response.ok) throw new Error(`Layout service returned ${response.status}`);
  const body: { placements: Placement[] } = await response.json();
  return body.placements;
}
