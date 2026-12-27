"use client";

import { useRoom } from "@alcove/core/store";
import { floorFinish, floorFinishes, wallFinish, wallFinishes } from "@/lib/finishes";

interface SwatchesProps { label: string; name: string; choices: { id: string; name: string; colour: string }[]; chosen: string; onChoose: (id: string) => void }

function Swatches({ label, name, choices, chosen, onChoose }: SwatchesProps) {
  return (
    <fieldset>
      <legend>{label}: {choices.find((c) => c.id === chosen)?.name}</legend>
      {choices.map((c) => (
        <input key={c.id} type="radio" name={name} aria-label={c.name} title={c.name} style={{ backgroundColor: c.colour }} checked={c.id === chosen} onChange={() => onChoose(c.id)} />
      ))}
    </fieldset>
  );
}

/** Makes the 3D view look like the shopper's own room. */
export function Finishes() {
  const { finish, setFinish } = useRoom();
  return (
    <div className="finishes">
      <Swatches label="Walls" name="walls" choices={wallFinishes} chosen={wallFinish(finish.walls).id} onChoose={(walls) => setFinish({ walls })} />
      <Swatches label="Floor" name="floor" choices={floorFinishes.map((f) => ({ ...f, colour: f.shades[0]! }))} chosen={floorFinish(finish.floor).id} onChoose={(floor) => setFinish({ floor })} />
    </div>
  );
}
