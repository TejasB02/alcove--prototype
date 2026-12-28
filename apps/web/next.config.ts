import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@alcove/core"],
  // iPhones only open a model in AR when it has this type.
  headers: async () => [{ source: "/models/:path*.usdz", headers: [{ key: "Content-Type", value: "model/vnd.usdz+zip" }] }],
};

export default config;
