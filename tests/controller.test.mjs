import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { HeaderController } from "../src/controller.mjs";

const CDN = "https://shared.steamstatic.com/community_assets/images/";
const settleMutations = () => new Promise(resolve => setImmediate(resolve));

function fixture() {
  const dom = new JSDOM("<!doctype html><html><head></head><body></body></html>", {
    url: "https://steamloopback.host/", pretendToBeVisual: true,
  });
  const ui = dom.window;
  const frames = new Map(), timers = new Map(), observers = new Set(), listeners = new Set();
  let nextId = 0;
  let hidden = false;
  Object.defineProperty(ui.document, "hidden", { configurable: true, get: () => hidden });
  const media = new ui.EventTarget();
  media.matches = false;
  ui.matchMedia = () => media;
  const OriginalObserver = ui.MutationObserver;
  ui.MutationObserver = class extends OriginalObserver {
    observe(...args) { super.observe(...args); observers.add(this); }
    disconnect() { super.disconnect(); observers.delete(this); }
  };
  for (const target of [ui, ui.document, media]) {
    const add = target.addEventListener.bind(target), remove = target.removeEventListener.bind(target);
    target.addEventListener = (name, callback, options) => {
      if (["online", "pagehide", "pageshow", "visibilitychange", "change"].includes(name))
        listeners.add({ target, name, callback });
      return add(name, callback, options);
    };
    target.removeEventListener = (name, callback, options) => {
      for (const item of listeners) if (item.target === target && item.name === name && item.callback === callback) listeners.delete(item);
      return remove(name, callback, options);
    };
  }
  let currentWindow = ui;
  const errors = [];
  const options = { getWindow: () => currentWindow, getHeaderClasses: () => ["dashboard-avatar"],
    storage: ui.localStorage, reportError: error => errors.push(error),
    requestFrame: callback => { const id = ++nextId; frames.set(id, callback); return id; },
    cancelFrame: id => frames.delete(id),
    setTimer: callback => { const id = ++nextId; timers.set(id, callback); return id; },
    clearTimer: id => timers.delete(id) };
  function header(name = "one", modern = false) {
    const outer = ui.document.createElement("section");
    outer.innerHTML = `<div ${modern ? 'class="dashboard-avatar"' : 'id="header_profile"'}><div class="avatarHolder"><div class="avatarStatus right"></div><img class="avatar" src="${CDN}avatar-still.png"><div class="avatarFrame"><img src="${CDN}${name}-still.png"></div></div></div>`;
    const root = outer.firstElementChild;
    root.__reactFiber$test = { memoizedProps: {
      avatarFrame: { image_small: `${name}-animated.png` }, animatedAvatar: { image_small: "avatar-animated.gif" },
    } };
    ui.document.body.appendChild(outer);
    return { outer, root, frame: root.querySelector(".avatarFrame img"), picture: root.querySelector("img.avatar") };
  }
  async function flush() {
    for (let n = 0; n < 8; n++) {
      await settleMutations();
      if (!frames.size) return;
      const batch = [...frames.values()]; frames.clear(); batch.forEach(callback => callback());
    }
    throw new Error("Animation-frame work did not settle; possible observer feedback loop");
  }
  function runTimer() { const batch = [...timers.values()]; timers.clear(); batch.forEach(callback => callback()); }
  function assertClean(controller) {
    assert.equal(controller.getDiagnostics().retainedImages, 0);
    assert.equal(controller.binding, undefined);
    assert.equal(observers.size, 0);
    assert.equal(listeners.size, 0);
    assert.equal(frames.size, 0);
    assert.equal(timers.size, 0);
    assert.equal(ui.document.querySelectorAll("style[data-animated-header-avatar]").length, 0);
  }
  return { ui, media, options, frames, timers, observers, listeners, errors, header, flush, runTimer, assertClean,
    setHidden(value) { hidden = value; ui.document.dispatchEvent(new ui.Event("visibilitychange")); },
    setWindow(value) { currentWindow = value; }, close() { dom.window.close(); } };
}

test("binds to the actual UI document; dispose removes every owned resource", async () => {
  const f = fixture(), h = f.header(); const c = new HeaderController(f.options);
  await f.flush();
  assert.equal(h.frame.src, CDN + "one-animated.png");
  assert.equal(h.picture.src, CDN + "avatar-still.png");
  assert.equal(c.getDiagnostics().retainedImages, 1);
  assert.equal(f.observers.size, 2); assert.equal(f.listeners.size, 5);
  c.dispose(); f.assertClean(c); assert.equal(h.frame.src, CDN + "one-still.png"); f.close();
});
test("removing the whole header ancestor releases detached images even before the next frame", async () => {
  const f = fixture(), h = f.header(), c = new HeaderController(f.options);
  await f.flush(); h.outer.remove(); await settleMutations();
  assert.equal(c.getDiagnostics().retainedImages, 0);
  assert.equal(c.getDiagnostics().headerCount, 0);
  assert.equal(h.frame.src, CDN + "one-still.png");
  assert.equal(f.observers.size, 1);
  await f.flush(); c.dispose(); f.assertClean(c); f.close();
});
test("200 route/header replacements keep resource counts bounded", async () => {
  const f = fixture(); let h = f.header(); const c = new HeaderController(f.options);
  await f.flush();
  for (let i = 0; i < 200; i++) {
    const old = h; old.outer.remove(); h = f.header(String(i), i % 2 === 0); await f.flush();
    assert.equal(c.getDiagnostics().retainedImages, 1);
    assert.equal(c.getDiagnostics().headerCount, 1);
    assert.equal(f.observers.size, 2); assert.equal(f.listeners.size, 5);
    assert.equal(c.binding.cleanups.length, 8);
    assert.equal(old.frame.src, CDN + `${i ? i - 1 : "one"}-still.png`);
  }
  c.dispose(); f.assertClean(c); f.close();
});
test("500 settings toggles do not accumulate styles, callbacks or cleanup closures", async () => {
  const f = fixture(), h = f.header(), c = new HeaderController(f.options); await f.flush();
  for (let i = 0; i < 500; i++) {
    c.update("enabled", false); await f.flush();
    assert.equal(c.getDiagnostics().retainedImages, 0);
    assert.equal(f.ui.document.querySelectorAll("style[data-animated-header-avatar]").length, 0);
    c.update("enabled", true); await f.flush();
    assert.equal(h.frame.src, CDN + "one-animated.png");
    assert.equal(c.binding.cleanups.length, 8);
  }
  assert.equal(f.listeners.size, 5); assert.equal(f.observers.size, 2);
  c.dispose(); f.assertClean(c); f.close();
});
test("visibility/reduced-motion changes restore sources synchronously without waiting for RAF", async () => {
  const f = fixture(), h = f.header(), c = new HeaderController(f.options); await f.flush();
  f.setHidden(true); assert.equal(h.frame.src, CDN + "one-still.png"); assert.equal(f.frames.size, 0);
  f.setHidden(false); await f.flush(); assert.equal(h.frame.src, CDN + "one-animated.png");
  f.media.matches = true; f.media.dispatchEvent(new f.ui.Event("change"));
  assert.equal(h.frame.src, CDN + "one-still.png");
  c.update("respectReducedMotion", false); await f.flush(); assert.equal(h.frame.src, CDN + "one-animated.png");
  c.dispose(); f.assertClean(c); f.close();
});
test("failed images retry after network recovery", async () => {
  const f = fixture(), h = f.header(), c = new HeaderController(f.options); await f.flush();
  h.frame.dispatchEvent(new f.ui.Event("error")); await f.flush(); assert.equal(h.frame.src, CDN + "one-still.png");
  f.ui.dispatchEvent(new f.ui.Event("online")); await f.flush(); assert.equal(h.frame.src, CDN + "one-animated.png");
  c.dispose(); f.assertClean(c); f.close();
});
test("a failed partial setup is rolled back before retry, then binds exactly once", async () => {
  const f = fixture(); f.header(); const originalAdd = f.ui.addEventListener;
  let fail = true;
  f.ui.addEventListener = (...args) => { if (args[0] === "online" && fail) { fail = false; throw new Error("setup failure"); } return originalAdd(...args); };
  const c = new HeaderController(f.options);
  assert.equal(f.observers.size, 0); assert.equal(f.listeners.size, 0); assert.equal(f.timers.size, 1);
  f.runTimer(); await f.flush(); assert.equal(f.observers.size, 2); assert.equal(f.listeners.size, 5);
  assert.equal(f.timers.size, 0); c.dispose(); f.assertClean(c); f.close();
});
test("slow startup recovers beyond the old six-attempt limit without accumulating timers", async () => {
  const f = fixture(); f.header(); f.setWindow(undefined); const c = new HeaderController(f.options);
  for (let i = 0; i < 15; i++) { assert.equal(f.timers.size, 1); f.runTimer(); }
  f.setWindow(f.ui); f.runTimer(); await f.flush(); assert.equal(c.getDiagnostics().bound, true);
  c.dispose(); f.assertClean(c); f.close();
});
test("dispose during a discovery retry cancels it; stale UI callbacks cannot resurrect the plugin", () => {
  const f = fixture(); f.setWindow(undefined); const c = new HeaderController(f.options);
  c.dispose(); c.update("enabled", true); c.discover(); c.subscribe(() => assert.fail("disposed subscription fired"));
  f.assertClean(c); c.dispose(); f.close();
});
test("new account/frame sources and optional picture animation restore the correct originals", async () => {
  const f = fixture(), h = f.header(), c = new HeaderController(f.options); await f.flush();
  h.root.__reactFiber$test.memoizedProps.avatarFrame.image_small = "two-animated.png";
  h.frame.src = CDN + "two-still.png"; await f.flush(); assert.equal(h.frame.src, CDN + "two-animated.png");
  c.update("animatePicture", true); await f.flush(); assert.equal(c.getDiagnostics().retainedImages, 2);
  assert.equal(h.picture.src, CDN + "avatar-animated.gif"); c.dispose();
  assert.equal(h.frame.src, CDN + "two-still.png"); assert.equal(h.picture.src, CDN + "avatar-still.png");
  f.assertClean(c); f.close();
});
test("BFCache pagehide/pageshow pauses and resumes with no listener duplication", async () => {
  const f = fixture(), h = f.header(), c = new HeaderController(f.options); await f.flush();
  f.ui.dispatchEvent(new f.ui.PageTransitionEvent("pagehide", { persisted: true }));
  assert.equal(h.frame.src, CDN + "one-still.png");
  f.ui.dispatchEvent(new f.ui.PageTransitionEvent("pageshow", { persisted: true })); await f.flush();
  assert.equal(h.frame.src, CDN + "one-animated.png"); assert.equal(f.listeners.size, 5);
  c.dispose(); f.assertClean(c); f.close();
});
test("full UI-window replacement cleans the old document and binds to the new one", async () => {
  const old = fixture(), next = fixture(); const oldHeader = old.header(), nextHeader = next.header("next");
  const c = new HeaderController(old.options); await old.flush();
  old.ui.dispatchEvent(new old.ui.PageTransitionEvent("pagehide", { persisted: false }));
  assert.equal(old.observers.size, 0); assert.equal(old.listeners.size, 0);
  assert.equal(oldHeader.frame.src, CDN + "one-still.png");
  old.setWindow(next.ui); old.runTimer(); await old.flush();
  assert.equal(nextHeader.frame.src, CDN + "next-animated.png");
  assert.equal(next.observers.size, 2); assert.equal(next.listeners.size, 5);
  c.dispose(); old.assertClean(c); assert.equal(next.observers.size, 0); assert.equal(next.listeners.size, 0);
  old.close(); next.close();
});
test("replacing the document body releases old roots and discovers the new header", async () => {
  const f = fixture(), old = f.header(), c = new HeaderController(f.options); await f.flush();
  const body = f.ui.document.createElement("body");
  f.ui.document.body.replaceWith(body); const next = f.header("body"); await f.flush();
  assert.equal(old.frame.src, CDN + "one-still.png"); assert.equal(next.frame.src, CDN + "body-animated.png");
  assert.equal(c.getDiagnostics().retainedImages, 1); assert.equal(f.observers.size, 2);
  c.dispose(); f.assertClean(c); f.close();
});
test("unrelated library changes do not cause avatar scans or unbounded frame work", async () => {
  const f = fixture(); f.header(); const c = new HeaderController(f.options); await f.flush();
  const before = c.getDiagnostics().refreshes;
  for (let i = 0; i < 500; i++) {
    const card = f.ui.document.createElement("div"); card.innerHTML = "<img src='https://example.test/cover.png'>";
    f.ui.document.body.appendChild(card); card.remove();
  }
  await f.flush(); assert.equal(c.getDiagnostics().refreshes, before); assert.equal(f.frames.size, 0);
  c.dispose(); f.assertClean(c); f.close();
});
test("friends/profile avatars outside the header are not modified", async () => {
  const f = fixture(); f.header();
  const profile = f.ui.document.createElement("div");
  profile.innerHTML = `<div class="avatarHolder"><div class="avatarStatus right"></div><img class="avatar" src="${CDN}friend.png"><div class="avatarFrame"><img src="${CDN}friend-frame.png"></div></div>`;
  f.ui.document.body.appendChild(profile);
  const c = new HeaderController(f.options); await f.flush();
  assert.equal(profile.querySelector("img.avatar").src, CDN + "friend.png");
  assert.equal(profile.querySelector(".avatarFrame img").src, CDN + "friend-frame.png");
  assert.equal(c.getDiagnostics().retainedImages, 1);
  c.dispose(); f.assertClean(c); f.close();
});
