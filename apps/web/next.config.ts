import type { NextConfig } from "next";

const layoutService = process.env.LAYOUT_SERVICE_URL ?? "http://127.0.0.1:8000";

const config: NextConfig = {
  transpilePackages: ["@alcove/core"],
  // iPhones only open a model in AR when it has this type.
  headers: async () => [{ source: "/models/:path*.usdz", headers: [{ key: "Content-Type", value: "model/vnd.usdz+zip" }] }],
  rewrites: async () => [{ source: "/api/layout/:path*", destination: `${layoutService}/:path*` }],
};

export default config;
