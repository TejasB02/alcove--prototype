/**
 * Units: whole millimetres and degrees everywhere outside the 3D scene.
 * Plan axes: x runs right, y runs down the page. In 3D, plan y becomes z.
 * services/layout/alcove_layout/models.py mirrors the shapes sent to the API.
 */
export interface Point { x: number; y: number }

/** A straight line on the floor, in millimetres, as seen from above. */
export interface Segment { x1: number; y1: number; x2: number; y2: number }

export interface Size { width: number; depth: number; height: number }

export interface Product {
  id: string;
  name: string;
  category: string;
  pricePence: number;
  size: Size;
  /** Size as delivered, when that is smaller: legs off, or in parts. */
  packed?: Size;
  /** True once the pipeline has published models for this product. */
  hasModel: boolean;
}

/** Floor area that must stay clear, such as the swing of a door. */
export interface KeepClear {
  id: string;
  x: number;
  y: number;
  width: number;
  depth: number;
  /** Only set when the door itself was measured, not just marked on a plan. */
  doorWidth?: number;
  /** Where the door sits in its wall, for drawing it. */
  door?: Segment;
}

export interface Room {
  outline: Point[];
  height: number;
  keepClear: KeepClear[];
}

/** x and y are the centre of the piece; rotation is clockwise on the plan. */
export interface Placement { id: string; productId: string; x: number; y: number; rotation: number }
