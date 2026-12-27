const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
// Bundle 3D models as files instead of trying to read them as code.
config.resolver.assetExts.push("glb", "usdz");

module.exports = config;
