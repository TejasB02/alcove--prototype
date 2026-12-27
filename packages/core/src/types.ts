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

export type RoomKind =
  | "living" | "kitchen" | "dining" | "bedroom" | "bathroom" | "hall" | "study" | "utility" | "storage" | "outside" | "other";

/** One room of a home. Unlike a Room, its outline is measured from the home's top left corner. */
export interface HomeRoom {
  id: string;
  name: string;
  kind: RoomKind;
  outline: Point[];
  /** Exact door areas, when the room was scanned or traced by itself. */
  measured?: KeepClear[];
}

/** A door, a window, or an archway with nothing in it. The line runs along the middle of the wall. */
export interface Opening extends Segment {
  id: string;
  kind: "door" | "window" | "opening";
  thickness: number;
  /** The rooms it joins. Null is outside. */
  rooms: [string, string | null];
  /** For a door drawn on a plan: the end it hangs from, and the room it opens into. */
  swing: { hinge: "start" | "end"; into: string | null } | null;
}

/** All the rooms on one floor. */
export interface Home { rooms: HomeRoom[]; openings: Opening[]; height: number }

export interface Room {
  outline: Point[];
  height: number;
  keepClear: KeepClear[];
  /** Kitchen units and bathroom fittings that furniture must stand clear of. */
  fittings?: Fitting[];
}

export type FittingKind = "units" | "bath" | "shower" | "toilet" | "basin";
export interface Fitting { kind: FittingKind; placement: Placement; size: Size }

/** x and y are the centre of the piece; rotation is clockwise on the plan. */
export interface Placement { id: string; productId: string; x: number; y: number; rotation: number }
