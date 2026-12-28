"use client";

import { useState } from "react";
import { checkDoorway, formatPounds, products, roomIn } from "@alcove/core";
import { useRoom } from "@alcove/core/store";
import { categoryName, sizeText } from "@/lib/words";
import { Icon } from "./Icon";
import { ProductPhoto } from "./ProductPhoto";

const categories = [...new Set(products.map((p) => p.category))];

export function Catalogue({ onView, onAdd }: { onView: (id: string) => void; onAdd: (id: string) => void }) {
  const { home, activeRoom, room, placements, accessWidth } = useRoom();
  const [category, setCategory] = useState<string | null>(null);
  const [words, setWords] = useState("");
  const wanted = words.trim().toLowerCase();
  const shown = products.filter((p) => (category === null || p.category === category) && `${p.name} ${categoryName(p.category)}`.toLowerCase().includes(wanted));
  const roomName = roomIn(home, activeRoom).name.toLowerCase();

  return (
    <section className="catalogue" aria-labelledby="catalogue-title">
      <div className="catalogue-head">
        <h2 id="catalogue-title">Furniture</h2>
        <label className="search">
          <Icon name="search" size={18} />
          <input id="furniture-search" type="search" aria-label="Search furniture" placeholder="Search" value={words} onChange={(e) => setWords(e.target.value)} />
        </label>
        <div className="chips" role="group" aria-label="Type of furniture">
          {[null, ...categories].map((c) => (
            <button key={c ?? "all"} aria-pressed={c === category} onClick={() => setCategory(c)}>{c === null ? "All" : categoryName(c)}</button>
          ))}
        </div>
      </div>
      {shown.length === 0 ? (
        <div className="empty">
          <p>Nothing matches your search.</p>
          <button onClick={() => { setWords(""); setCategory(null); }}>Show all furniture</button>
        </div>
      ) : (
        <ul className="cards">
          {shown.map((p) => {
            const count = placements.filter((placed) => placed.productId === p.id).length;
            const tooBig = checkDoorway(p, room, accessWidth)?.verdict === "too-big";
            return (
              <li key={p.id} className="card">
                <button className="card-view" aria-label={`View ${p.name} in 3D`} onClick={() => onView(p.id)}>
                  <span className="card-picture">
                    <ProductPhoto product={p} />
                    <span className="badge"><Icon name="cube" size={14} /> 3D</span>
                    {count > 0 && <span className="badge in-room">{count} in room</span>}
                  </span>
                  <span className="card-name">{p.name}</span>
                  <span className="card-size">{sizeText(p)}</span>
                  {tooBig && <span className="card-warning">Too big for your doorway</span>}
                </button>
                <div className="card-foot">
                  <span className="card-price">{formatPounds(p.pricePence)}</span>
                  <button className="card-add" aria-label={`Add ${p.name} to the ${roomName}`} title={`Add to the ${roomName}`} onClick={() => onAdd(p.id)}><Icon name="plus" /></button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
