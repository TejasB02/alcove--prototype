import { products, seatOf, type Product } from "@alcove/core";

const widest = Math.max(...products.map((p) => p.size.width));
const deepest = Math.max(...products.map((p) => p.size.depth));

/** The piece seen from above. All of them share one scale, so their sizes can be compared at a glance. */
export function ProductSymbol({ product }: { product: Product }) {
  const { width, depth } = product.size;
  const seat = seatOf(product);
  return (
    <svg className="symbol" viewBox={`-20 -20 ${widest + 40} ${deepest + 40}`} aria-hidden="true">
      <g transform={`translate(${(widest - width) / 2} ${(deepest - depth) / 2})`}>
        <rect width={width} height={depth} rx={50} />
        {seat && <rect x={seat.x} y={seat.y} width={seat.width} height={seat.depth} rx={30} />}
      </g>
    </svg>
  );
}
