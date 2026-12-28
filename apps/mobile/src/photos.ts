import adaSofa from "../../web/public/models/ada-sofa/photo.webp";
import elmSofa from "../../web/public/models/elm-sofa/photo.webp";
import hazelTable from "../../web/public/models/hazel-table/photo.webp";
import mossChair from "../../web/public/models/moss-chair/photo.webp";
import wrenChair from "../../web/public/models/wren-chair/photo.webp";

/** Catalogue pictures bundled with the app, by product id. */
export const photos: Record<string, number | undefined> = {
  "ada-sofa": adaSofa,
  "elm-sofa": elmSofa,
  "hazel-table": hazelTable,
  "moss-chair": mossChair,
  "wren-chair": wrenChair,
};
