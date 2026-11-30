const { getDefaultConfig } = require("expo/metro-config");
const path = require("node:path");
const config = getDefaultConfig(__dirname);
config.watchFolders = [
  path.resolve(__dirname, "../packages"),
  path.resolve(__dirname, "../src"),
  path.resolve(__dirname, "../shared"),
];
config.resolver.nodeModulesPaths = [path.resolve(__dirname, "node_modules")];
config.resolver.extraNodeModules = {
  react: path.resolve(__dirname, "node_modules/react"),
  "react-native": path.resolve(__dirname, "node_modules/react-native"),
};
// Keep shared UI on the native app's React version, never the web app's.
config.resolver.resolveRequest = (context, name, platform) => {
  if (name === "react" || name.startsWith("react/"))
    return {
      type: "sourceFile",
      filePath: require.resolve(name, { paths: [__dirname] }),
    };
  return context.resolveRequest(context, name, platform);
};
module.exports = config;
