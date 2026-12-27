import adaSofa from "../../web/public/models/ada-sofa/full.glb";
import elmSofa from "../../web/public/models/elm-sofa/full.glb";
import hazelTable from "../../web/public/models/hazel-table/full.glb";
import mossChair from "../../web/public/models/moss-chair/full.glb";
import wrenChair from "../../web/public/models/wren-chair/full.glb";

/** Models bundled with the app, by product id. Keep in step with models.ios.ts. */
export const models: Record<string, number | undefined> = {
  "ada-sofa": adaSofa,
  "elm-sofa": elmSofa,
  "hazel-table": hazelTable,
  "moss-chair": mossChair,
  "wren-chair": wrenChair,
};
