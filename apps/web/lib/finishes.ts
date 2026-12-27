/** Wall and floor choices for the 3D view. Several shades make floorboards; one makes a plain floor. */
export const wallFinishes = [
  { id: "claret", name: "Claret", colour: "#6b3840" },
  { id: "plaster", name: "Plaster pink", colour: "#d9b3a0" },
  { id: "sage", name: "Sage", colour: "#8e9c84" },
  { id: "ink", name: "Ink blue", colour: "#3a4a5e" },
  { id: "stone", name: "Stone", colour: "#cdc2ae" },
  { id: "chalk", name: "Chalk white", colour: "#f1ede4" },
];

export const floorFinishes = [
  { id: "oak", name: "Oak", shades: ["#b98d5c", "#c29767", "#b28553", "#bd9160", "#c69c6d", "#b58a58", "#c09463", "#ae8250"] },
  { id: "walnut", name: "Walnut", shades: ["#6b4630", "#75503a", "#62402b", "#704a34", "#7a553e", "#664330", "#724d37", "#5f3d29"] },
  { id: "ash", name: "Pale ash", shades: ["#d6c7ae", "#ddcfb8", "#cfbfa5", "#d9cab2", "#e0d3bd", "#d2c3aa", "#dbcdb5", "#ccbca2"] },
  { id: "wool", name: "Wool carpet", shades: ["#bdb3a3"] },
];

const pick = <T extends { id: string }>(finishes: T[], id: string): T => finishes.find((f) => f.id === id) ?? finishes[0]!;
export const wallFinish = (id: string) => pick(wallFinishes, id);
export const floorFinish = (id: string) => pick(floorFinishes, id);
