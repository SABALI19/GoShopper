const app = require("./app.json").expo;

const KEY_NAMES = ["GOOGLE_MAPS_ANDROID_MAPS_KEY", "GOOGLE_MAPS_IOS_MAPS_KEY", "EXPO_PUBLIC_GOOGLE_MAPS_WEB_KEY"];

function resolveMapKeys(env, requiredNames = []) {
  const keys = Object.fromEntries(KEY_NAMES.map((name) => [name, String(env[name] || "").trim()]));
  const missing = requiredNames.filter((name) => !keys[name]);
  if (missing.length) throw new Error(`Missing map key environment variables: ${missing.join(", ")}. Configure them before building.`);
  return keys;
}

function requiredKeysForBuild(argv, env) {
  if (env.EAS_BUILD === "true" || argv.some((arg) => ["run:ios", "run:android", "prebuild"].includes(arg))) return KEY_NAMES;
  if (argv.includes("export")) return ["EXPO_PUBLIC_GOOGLE_MAPS_WEB_KEY"];
  return [];
}

module.exports = ({ config }) => {
  const keys = resolveMapKeys(process.env, requiredKeysForBuild(process.argv, process.env));
  return {
    ...app,
    ...config,
    ios: {
      ...app.ios,
      ...config.ios,
      config: { ...app.ios?.config, ...config.ios?.config, googleMapsApiKey: keys.GOOGLE_MAPS_IOS_MAPS_KEY },
    },
    android: {
      ...app.android,
      ...config.android,
      config: {
        ...app.android?.config,
        ...config.android?.config,
        googleMaps: { ...app.android?.config?.googleMaps, ...config.android?.config?.googleMaps, apiKey: keys.GOOGLE_MAPS_ANDROID_MAPS_KEY },
      },
    },
    extra: { ...app.extra, ...config.extra, googleMapsWebApiKey: keys.EXPO_PUBLIC_GOOGLE_MAPS_WEB_KEY },
  };
};

module.exports.resolveMapKeys = resolveMapKeys;
module.exports.requiredKeysForBuild = requiredKeysForBuild;
