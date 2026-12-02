export const DEFAULT_SETTINGS = Object.freeze({ enabled: true, animatePicture: false, respectReducedMotion: true, hideStatusStrip: true });
export function statusStripCSS(headerSelector, enabled) {
  if (!enabled) return "";
  return headerSelector.split(",").map(selector =>
    `${selector.trim()} .avatarHolder:has(.avatarFrame img) > .avatarStatus.right`
  ).join(",\n") + " { visibility: hidden !important; }";
}
export function readSettings(raw) {
  try {
    const saved = JSON.parse(raw);
    return Object.fromEntries(Object.entries(DEFAULT_SETTINGS).map(([k, v]) => [k, typeof saved?.[k] === "boolean" ? saved[k] : v]));
  } catch { return { ...DEFAULT_SETTINGS }; }
}
export function shouldAnimate(settings, context) {
  return settings.enabled && context.isHeader && !context.hidden && !(settings.respectReducedMotion && context.reducedMotion);
}
export function steamAssetURL(asset, currentImage) {
  if (typeof asset !== "string" || !asset) return null;
  try {
    const current = new URL(currentImage);
    const index = current.pathname.indexOf("/images/");
    const base = index >= 0 ? current.origin + current.pathname.slice(0, index + 8) :
      "https://shared.steamstatic.com/community_assets/images/";
    const url = new URL(asset, base);
    if (url.protocol !== "https:" || url.username || url.password ||
        !(url.hostname.endsWith(".steamstatic.com") || url.hostname === "steamcdn-a.akamaihd.net")) return null;
    return url.href;
  } catch { return null; }
}
export class ImageOverrides {
  records = new Map();
  failed = new WeakMap();
  constructor(onError = () => {}) { this.onError = onError; }
  resetFailures() { this.failed = new WeakMap(); }
  apply(image, url) {
    if (this.failed.get(image) === url) return false;
    let record = this.records.get(image);
    const current = image.getAttribute("src");
    if (!record) {
      record = { original: current, applied: url, onError: null };
      record.onError = () => { this.failed.set(image, record.applied); this.restore(image); this.onError(); };
      image.addEventListener("error", record.onError);
      this.records.set(image, record);
    } else if (current !== record.applied) {
      // React may have switched account or equipped frame since our last pass.
      record.original = current;
    }
    record.applied = url;
    if (current !== url) image.setAttribute("src", url);
    return true;
  }
  restore(image) {
    const record = this.records.get(image);
    if (!record) return;
    this.records.delete(image);
    image.removeEventListener("error", record.onError);
    // Preserve a source another UI update has supplied in the meantime.
    if (image.getAttribute("src") === record.applied) {
      if (record.original === null) image.removeAttribute("src");
      else image.setAttribute("src", record.original);
    }
  }
  restoreExcept(active) { for (const image of this.records.keys()) if (!active.has(image)) this.restore(image); }
  restoreAll() { for (const image of this.records.keys()) this.restore(image); }
  prune() { for (const image of this.records.keys()) if (!image.isConnected) this.restore(image); }
}
