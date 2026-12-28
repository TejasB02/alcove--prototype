import type { Product } from "@alcove/core";

export const cm = (mm: number) => Math.round(mm / 10);
export const sizeText = ({ size }: Product) => `${cm(size.width)} × ${cm(size.depth)} × ${cm(size.height)} cm`;

const plurals: Record<string, string> = { sofa: "Sofas", armchair: "Armchairs", table: "Tables" };
/** New categories still read well before they are given a plural here. */
export const categoryName = (category: string) => plurals[category] ?? category.charAt(0).toUpperCase() + category.slice(1);
