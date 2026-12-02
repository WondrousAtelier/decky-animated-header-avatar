import test from "node:test";
import assert from "node:assert/strict";
import { ImageOverrides, DEFAULT_SETTINGS, readSettings, shouldAnimate, steamAssetURL, statusStripCSS } from "../src/core.mjs";
class Image extends EventTarget {
  isConnected = true;
  constructor(src) { super(); this.src = src; }
  getAttribute() { return this.src; }
  setAttribute(_name, value) { this.src = value; }
  removeAttribute() { this.src = null; }
}
test("uses the equipped animated item on the current Steam CDN", () => {
  assert.equal(steamAssetURL("items/1/animated.png", "https://shared.steamstatic.com/community_assets/images/items/1/still.png"),
    "https://shared.steamstatic.com/community_assets/images/items/1/animated.png");
});
test("rejects external images, credentials, scripts and lookalike domains", () => {
  const base = "https://shared.steamstatic.com/community_assets/images/still.png";
  for (const asset of ["https://evil.example/a.png", "javascript:alert(1)", "http://shared.steamstatic.com/a.png",
    "https://shared.steamstatic.com.evil.example/a.png", "https://user:pass@shared.steamstatic.com/a.png"])
    assert.equal(steamAssetURL(asset, base), null);
});
test("restores the original source when disabled or unloaded", () => {
  const image = new Image("still.png"), overrides = new ImageOverrides();
  overrides.apply(image, "animated.png"); assert.equal(image.src, "animated.png");
  overrides.restoreAll(); assert.equal(image.src, "still.png"); assert.equal(overrides.records.size, 0);
});
test("account/frame switches update the source saved for restoration", () => {
  const image = new Image("old-still.png"), overrides = new ImageOverrides();
  overrides.apply(image, "old-animation.png"); image.src = "new-still.png";
  overrides.apply(image, "new-animation.png"); overrides.restoreAll(); assert.equal(image.src, "new-still.png");
});
test("unload preserves an intervening change made by Steam", () => {
  const image = new Image("still.png"), overrides = new ImageOverrides();
  overrides.apply(image, "animated.png"); image.src = "steam-new.png";
  overrides.restoreAll(); assert.equal(image.src, "steam-new.png");
});
test("failed images revert and are not requested repeatedly", () => {
  let errors = 0; const image = new Image("still.png"), overrides = new ImageOverrides(() => errors++);
  overrides.apply(image, "broken.png"); image.dispatchEvent(new Event("error"));
  assert.equal(image.src, "still.png"); assert.equal(errors, 1);
  assert.equal(overrides.apply(image, "broken.png"), false); assert.equal(image.src, "still.png");
});
test("removed images release records and listeners", () => {
  const image = new Image("still.png"), overrides = new ImageOverrides();
  overrides.apply(image, "animated.png"); image.isConnected = false; overrides.prune();
  assert.equal(overrides.records.size, 0); assert.equal(image.src, "still.png");
});
test("non-header, hidden, disabled and reduced-motion contexts do not animate", () => {
  const context = { isHeader: true, hidden: false, reducedMotion: false };
  assert.equal(shouldAnimate(DEFAULT_SETTINGS, context), true);
  for (const changed of [{ isHeader: false }, { hidden: true }, { reducedMotion: true }])
    assert.equal(shouldAnimate(DEFAULT_SETTINGS, { ...context, ...changed }), false);
  assert.equal(shouldAnimate({ ...DEFAULT_SETTINGS, enabled: false }, context), false);
});
test("bad storage and unexpected settings cannot override defaults", () => {
  assert.deepEqual(readSettings("invalid"), DEFAULT_SETTINGS); assert.deepEqual(readSettings(null), DEFAULT_SETTINGS);
  assert.deepEqual(readSettings('{"enabled":"yes","animatePicture":true,"unknown":true}'), { ...DEFAULT_SETTINGS, animatePicture: true });
});
test("status-strip styling requires a frame and stays scoped to each header selector", () => {
  const css = statusStripCSS("#header_profile,.dashboard-avatar", true);
  assert.equal(css, "#header_profile .avatarHolder:has(.avatarFrame img) > .avatarStatus.right,\n.dashboard-avatar .avatarHolder:has(.avatarFrame img) > .avatarStatus.right { visibility: hidden !important; }");
  assert.equal(statusStripCSS("#header_profile", false), "");
});
test("existing saved settings receive the new status-strip default", () => {
  assert.equal(readSettings('{"enabled":true,"animatePicture":false}').hideStatusStrip, true);
  assert.equal(readSettings('{"hideStatusStrip":false}').hideStatusStrip, false);
});
