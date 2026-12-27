import adaSofa from "../../web/public/models/ada-sofa/model.usdz";
import elmSofa from "../../web/public/models/elm-sofa/model.usdz";
import hazelTable from "../../web/public/models/hazel-table/model.usdz";
import mossChair from "../../web/public/models/moss-chair/model.usdz";
import wrenChair from "../../web/public/models/wren-chair/model.usdz";

/** Models bundled with the app, by product id. Keep in step with models.android.ts. */
export const models: Record<string, number | undefined> = {
  "ada-sofa": adaSofa,
  "elm-sofa": elmSofa,
  "hazel-table": hazelTable,
  "moss-chair": mossChair,
  "wren-chair": wrenChair,
};
