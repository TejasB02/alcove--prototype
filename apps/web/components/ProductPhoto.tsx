"use client";

import { useState } from "react";
import type { Product } from "@alcove/core";
import { ProductSymbol } from "./ProductSymbol";

/** A picture of the piece, or its outline from above if it has no picture yet. */
export function ProductPhoto({ product }: { product: Product }) {
  const [missing, setMissing] = useState(!product.hasModel);
  if (missing) return <ProductSymbol product={product} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="photo" src={`/models/${product.id}/photo.webp`} width={960} height={720} alt="" loading="lazy" onError={() => setMissing(true)} />;
}
