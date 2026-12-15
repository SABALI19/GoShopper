const assert = require("node:assert/strict");
const { test } = require("node:test");
const { resolveMapKeys, requiredKeysForBuild } = require("./app.config.js");

test("map config reads the Android, iOS and web key variables", () => {
  const keys = resolveMapKeys({
    GOOGLE_MAPS_ANDROID_MAPS_KEY: "android-key",
    GOOGLE_MAPS_IOS_MAPS_KEY: "ios-key",
    EXPO_PUBLIC_GOOGLE_MAPS_WEB_KEY: "web-key",
  }, ["GOOGLE_MAPS_ANDROID_MAPS_KEY", "GOOGLE_MAPS_IOS_MAPS_KEY", "EXPO_PUBLIC_GOOGLE_MAPS_WEB_KEY"]);
  assert.deepEqual(keys, {
    GOOGLE_MAPS_ANDROID_MAPS_KEY: "android-key",
    GOOGLE_MAPS_IOS_MAPS_KEY: "ios-key",
    EXPO_PUBLIC_GOOGLE_MAPS_WEB_KEY: "web-key",
  });
});

test("native and web builds fail with the missing map key names instead of emitting blank values", () => {
  const nativeRequired = requiredKeysForBuild([], { EAS_BUILD: "true" });
  assert.throws(() => resolveMapKeys({}, nativeRequired), /GOOGLE_MAPS_ANDROID_MAPS_KEY, GOOGLE_MAPS_IOS_MAPS_KEY, EXPO_PUBLIC_GOOGLE_MAPS_WEB_KEY/);
  const webRequired = requiredKeysForBuild(["expo", "export", "--platform", "web"], {});
  assert.deepEqual(webRequired, ["EXPO_PUBLIC_GOOGLE_MAPS_WEB_KEY"]);
  assert.throws(() => resolveMapKeys({}, webRequired), /EXPO_PUBLIC_GOOGLE_MAPS_WEB_KEY/);
  assert.doesNotThrow(() => resolveMapKeys({}));
});
