import { ImageOverrides, readSettings, shouldAnimate, steamAssetURL, statusStripCSS } from "./core.mjs";

const STORAGE_KEY = "animated-header-avatar.settings.v1";

// Decky supplies getWindow/getHeaderClasses. Injecting the browser boundaries
// lets lifecycle tests use real DOM observers without starting Steam or Decky.
export class HeaderController {
  settings;
  status = "Looking for the top-bar avatar…";
  alive = true;
  binding;
  listeners = new Set();
  retry;
  frame;
  retryDelay = 250;
  departedDocument;
  lastDiscoveryError;
  stats = { refreshes: 0, mutationBatches: 0, bindings: 0 };

  constructor(options) {
    this.options = {
      getHeaderClasses: () => [],
      requestFrame: callback => globalThis.requestAnimationFrame(callback),
      cancelFrame: id => globalThis.cancelAnimationFrame(id),
      setTimer: (callback, delay) => globalThis.setTimeout(callback, delay),
      clearTimer: id => globalThis.clearTimeout(id),
      reportError: error => console.warn("[Animated Header Avatar]", error),
      ...options,
    };
    this.overrides = new ImageOverrides(() => this.setStatus("The animated image could not load; original restored."));
    let raw = null;
    try { raw = this.options.storage?.getItem(STORAGE_KEY); } catch { /* Optional storage. */ }
    this.settings = readSettings(raw);
    this.discover();
  }

  subscribe = callback => {
    if (!this.alive) return () => {};
    this.listeners.add(callback);
    return () => { this.listeners.delete(callback); };
  };
  emit() {
    if (!this.alive) return;
    for (const callback of this.listeners) {
      try { callback(); } catch (error) { this.options.reportError(error); }
    }
  }
  setStatus(value) {
    if (this.status !== value) { this.status = value; this.emit(); }
  }
  update(key, value) {
    if (!this.alive || !Object.hasOwn(this.settings, key) || typeof value !== "boolean") return;
    this.settings = { ...this.settings, [key]: value };
    try { this.options.storage?.setItem(STORAGE_KEY, JSON.stringify(this.settings)); }
    catch (error) { this.options.reportError(error); }
    this.overrides.resetFailures();
    this.applyStatusStyle();
    this.refresh();
    this.emit();
  }
  listen(binding, target, type, callback) {
    target.addEventListener(type, callback);
    binding.cleanups.push(() => target.removeEventListener(type, callback));
    binding.listenerCount++;
  }
  scheduleDiscovery() {
    if (!this.alive || this.retry !== undefined) return;
    this.retry = this.options.setTimer(() => {
      this.retry = undefined;
      this.discover();
    }, this.retryDelay);
    this.retryDelay = Math.min(this.retryDelay * 2, 5000);
  }
  discover() {
    if (!this.alive || this.binding) return;
    try {
      const ui = this.options.getWindow();
      const doc = ui?.document;
      if (!ui || ui.closed || !doc?.body || !doc.head || this.departedDocument?.deref() === doc) {
        this.setStatus("Waiting for the Game Mode window.");
        this.scheduleDiscovery();
        return;
      }
      const classes = this.options.getHeaderClasses().flatMap(value => typeof value === "string" ? value.split(/\s+/) : [])
        .filter(value => /^[A-Za-z_][A-Za-z0-9_-]*$/.test(value));
      const selector = ["#header_profile", ...new Set(classes.map(value => `.${value}`))].join(",");
      const binding = { ui, doc, selector, media: ui.matchMedia("(prefers-reduced-motion: reduce)"),
        roots: new Set(), cleanups: [], listenerCount: 0, style: undefined, suspended: false };
      this.binding = binding;
      binding.cleanups.push(() => { binding.style?.remove(); binding.style = undefined; });

      // Register each cleanup before the next operation can throw, so a failed
      // partial setup is rolled back completely before another attempt.
      binding.headerObserver = new ui.MutationObserver(() => {
        if (!this.alive || this.binding !== binding) return;
        this.stats.mutationBatches++;
        this.overrides.prune();
        this.refresh();
      });
      binding.cleanups.push(() => binding.headerObserver.disconnect());
      binding.topologyObserver = new ui.MutationObserver(records => {
        if (!this.alive || this.binding !== binding) return;
        this.stats.mutationBatches++;
        const removedHeader = [...binding.roots].some(root => !root.isConnected);
        const addedHeader = records.some(record => [...record.addedNodes].some(node =>
          node.nodeType === 1 && (node.matches(binding.selector) || node.querySelector(binding.selector))));
        if (removedHeader || addedHeader) {
          // Release detached images immediately, even if an animation frame is
          // suspended while Steam is hidden. Re-observe only current roots.
          this.overrides.prune();
          this.syncRoots(binding);
          this.refresh();
        }
      });
      binding.cleanups.push(() => binding.topologyObserver.disconnect());
      binding.topologyObserver.observe(doc.documentElement, { childList: true, subtree: true });
      const environmentChanged = () => {
        if (!this.alive || this.binding !== binding) return;
        if (doc.hidden || (this.settings.respectReducedMotion && binding.media.matches)) {
          this.cancelRefresh();
          this.refreshNow();
        } else this.refresh();
      };
      this.listen(binding, doc, "visibilitychange", environmentChanged);
      this.listen(binding, binding.media, "change", environmentChanged);
      this.listen(binding, ui, "online", () => {
        if (this.binding !== binding) return;
        this.overrides.resetFailures(); this.refresh();
      });
      this.listen(binding, ui, "pagehide", event => {
        if (this.binding !== binding) return;
        if (event.persisted) {
          binding.suspended = true; this.cancelRefresh(); this.refreshNow();
        } else {
          this.departedDocument = new WeakRef(doc);
          this.detach(); this.scheduleDiscovery();
        }
      });
      this.listen(binding, ui, "pageshow", () => {
        if (this.binding !== binding) return;
        binding.suspended = false; this.refresh();
      });
      this.syncRoots(binding);
      this.applyStatusStyle();
      this.departedDocument = undefined;
      this.retryDelay = 250;
      this.lastDiscoveryError = undefined;
      this.stats.bindings++;
      this.refresh();
    } catch (error) {
      this.detach();
      const message = error instanceof Error ? error.message : String(error);
      if (message !== this.lastDiscoveryError) this.options.reportError(error);
      this.lastDiscoveryError = message;
      this.setStatus("Waiting for a supported Steam Game Mode window.");
      this.scheduleDiscovery();
    }
  }
  syncRoots(binding) {
    const roots = new Set(binding.doc.querySelectorAll(binding.selector));
    if (roots.size === binding.roots.size && [...roots].every(root => binding.roots.has(root))) return;
    binding.headerObserver.disconnect();
    binding.roots.clear();
    binding.roots = roots;
    for (const root of roots) binding.headerObserver.observe(root, {
      childList: true, subtree: true, attributes: true, attributeFilter: ["src", "class"],
    });
  }
  applyStatusStyle() {
    const binding = this.binding;
    if (!this.alive || !binding) return;
    const css = statusStripCSS(binding.selector, this.settings.enabled && this.settings.hideStatusStrip);
    if (!css) { binding.style?.remove(); binding.style = undefined; return; }
    if (!binding.style?.isConnected) {
      const style = binding.doc.createElement("style");
      style.dataset.animatedHeaderAvatar = "status-strip";
      binding.style = style;
      binding.doc.head.appendChild(style);
    }
    if (binding.style.textContent !== css) binding.style.textContent = css;
  }
  equippedItems(root) {
    for (const element of [root, ...root.querySelectorAll("div,img")]) {
      const key = Object.keys(element).find(value => value.startsWith("__reactFiber$"));
      let fiber = key ? element[key] : undefined;
      for (let depth = 0; fiber && depth < 48; depth++, fiber = fiber.return) {
        const props = fiber.stateNode?.props ?? fiber.memoizedProps;
        if (props?.avatarFrame?.image_small || props?.animatedAvatar?.image_small)
          return { frame: props.avatarFrame?.image_small, picture: props.animatedAvatar?.image_small };
      }
    }
    return undefined;
  }
  refreshNow() {
    const binding = this.binding;
    if (!this.alive || !binding) return;
    this.stats.refreshes++;
    this.overrides.prune();
    if (!shouldAnimate(this.settings, { isHeader: true,
      hidden: binding.suspended || binding.doc.hidden, reducedMotion: binding.media.matches })) {
      this.overrides.restoreAll();
      this.setStatus(!this.settings.enabled ? "Off — Steam's original frame restored." : "Paused for visibility or reduced motion.");
      return;
    }
    const active = new Set();
    let found = false, failed = false;
    try {
      for (const root of binding.roots) {
        if (!root.isConnected) continue;
        const items = this.equippedItems(root);
        if (!items) continue;
        found = true;
        const frame = root.querySelector(".avatarFrame img");
        const picture = root.querySelector("img.avatar");
        for (const [image, asset] of [[frame, items.frame], [this.settings.animatePicture ? picture : null, items.picture]]) {
          if (!image || !asset) continue;
          const url = steamAssetURL(asset, frame?.src ?? image.src);
          if (url) {
            if (this.overrides.apply(image, url)) active.add(image);
            else failed = true;
          }
        }
      }
      this.overrides.restoreExcept(active);
      this.setStatus(active.size ? "Active — header animation is enabled." : failed ?
        "The animated image could not load; retry when online or toggle animation." : found ?
        "No animated frame image is available in this header." : "Waiting for the top-bar avatar.");
    } catch (error) {
      this.overrides.restoreAll();
      this.options.reportError(error);
      this.setStatus("Could not read this header; Steam's original avatar is kept.");
    }
  }
  refresh() {
    if (!this.alive || !this.binding || this.frame !== undefined) return;
    this.frame = this.options.requestFrame(() => {
      this.frame = undefined;
      if (this.alive) this.refreshNow();
    });
  }
  cancelRefresh() {
    if (this.frame !== undefined) this.options.cancelFrame(this.frame);
    this.frame = undefined;
  }
  detach() {
    this.cancelRefresh();
    const binding = this.binding;
    this.binding = undefined;
    if (binding) {
      for (const cleanup of binding.cleanups.reverse()) {
        try { cleanup(); } catch (error) { this.options.reportError(error); }
      }
      binding.cleanups.length = 0;
      binding.roots.clear();
      binding.style = undefined;
    }
    this.overrides.restoreAll();
    this.overrides.resetFailures();
  }
  getDiagnostics() {
    const binding = this.binding;
    return { alive: this.alive, bound: !!binding, headerCount: binding?.roots.size ?? 0,
      retainedImages: this.overrides.records.size, bindingListeners: binding?.listenerCount ?? 0,
      observerCount: binding ? (binding.roots.size ? 2 : 1) : 0,
      stylesheetCount: binding?.style?.isConnected ? 1 : 0,
      scheduledFrame: this.frame === undefined ? 0 : 1, scheduledRetry: this.retry === undefined ? 0 : 1,
      ...this.stats };
  }
  dispose() {
    if (!this.alive) return;
    this.alive = false;
    if (this.retry !== undefined) this.options.clearTimer(this.retry);
    this.retry = undefined;
    this.detach();
    this.departedDocument = undefined;
    this.listeners.clear();
  }
}
