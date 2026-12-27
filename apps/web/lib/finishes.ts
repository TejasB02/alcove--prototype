/** Wall and floor choices for the 3D view. Floors are photographed materials in public/materials. */
export const wallFinishes = [
  { id: "claret", name: "Claret", colour: "#6b3840" },
  { id: "plaster", name: "Plaster pink", colour: "#d9b3a0" },
  { id: "sage", name: "Sage", colour: "#8e9c84" },
  { id: "ink", name: "Ink blue", colour: "#3a4a5e" },
  { id: "stone", name: "Stone", colour: "#cdc2ae" },
  { id: "chalk", name: "Chalk white", colour: "#f1ede4" },
];

/** `metres` is how much floor one copy of the picture covers. `colour` is for the swatch and while the picture loads. */
export const floorFinishes = [
  { id: "herringbone", name: "Oak herringbone", colour: "#8f6b45", metres: 3.4 },
  { id: "oak", name: "Oak boards", colour: "#b39770", metres: 1.7 },
  { id: "walnut", name: "Walnut boards", colour: "#5a3c28", metres: 1.7 },
  { id: "chequer", name: "Chequered marble", colour: "#77716d", metres: 1.6 },
  { id: "limestone", name: "Limestone", colour: "#cdc6b8", metres: 2 },
  { id: "wool", name: "Wool carpet", colour: "#d8cbb8", metres: 0.5 },
];

const pick = <T extends { id: string }>(finishes: T[], id: string): T => finishes.find((f) => f.id === id) ?? finishes[0]!;
export const wallFinish = (id: string) => pick(wallFinishes, id);
export const floorFinish = (id: string) => pick(floorFinishes, id);
