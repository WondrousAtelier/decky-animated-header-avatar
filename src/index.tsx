import { definePlugin } from "@decky/api";
import { findModuleChild, findSP, PanelSection, PanelSectionRow, ToggleField, staticClasses } from "@decky/ui";
import { useEffect, useState } from "react";
import { FaUserCircle } from "react-icons/fa";
import { ImageOverrides, readSettings, shouldAnimate, steamAssetURL, statusStripCSS } from "./core.mjs";

const STORAGE_KEY = "animated-header-avatar.settings.v1";
type Settings = ReturnType<typeof readSettings>;
type Fiber = { return?: Fiber; stateNode?: any; memoizedProps?: Record<string, any> };

class Controller {
  settings: Settings;
  status = "Looking for the top-bar avatar…";
  private alive = true;
  private ui?: Window;
  private media?: MediaQueryList;
  private listeners = new Set<() => void>();
  private headerClasses = new Set<string>();
  private retry?: ReturnType<typeof setTimeout>;
  private refreshPending?: number;
  private observer?: MutationObserver;
  private statusStyle?: HTMLStyleElement;
  private attempts = 0;
  private overrides = new ImageOverrides(() => this.setStatus("The animated image could not load; original restored."));

  constructor() {
    let raw = null;
    try { raw = localStorage.getItem(STORAGE_KEY); } catch { /* Optional storage. */ }
    this.settings = readSettings(raw);
    this.discover();
  }
  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  private emit() { this.listeners.forEach(fn => fn()); }
  private setStatus(value: string) { if (this.status !== value) { this.status = value; this.emit(); } }
  private environmentChanged = () => this.refresh();
  update(key: keyof Settings, value: boolean) {
    this.settings = { ...this.settings, [key]: value };
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings)); }
    catch { console.warn("[Animated Header Avatar] Settings are session-only."); }
    this.applyStatusStyle(); this.refresh(); this.emit();
  }
  private selector() {
    return ["#header_profile", ...Array.from(this.headerClasses, c => `.${CSS.escape(c)}`)].join(",");
  }
  private applyStatusStyle() {
    if (!this.ui?.document.head) return;
    if (!this.statusStyle) {
      this.statusStyle = this.ui.document.createElement("style");
      this.statusStyle.dataset.animatedHeaderAvatar = "status-strip";
      this.ui.document.head.appendChild(this.statusStyle);
    }
    this.statusStyle.textContent = statusStripCSS(this.selector(), this.settings.enabled && this.settings.hideStatusStrip);
  }
  private discover() {
    if (!this.alive) return;
    try {
      this.ui = findSP();
      if (!this.ui?.document.body) throw new Error("Waiting for the Game Mode window.");
      this.media = this.ui.matchMedia("(prefers-reduced-motion: reduce)");
      findModuleChild((mod: any) => {
        if (!mod || typeof mod !== "object") return;
        for (const candidate of [mod, ...Object.values(mod)]) {
          const value = candidate as Record<string, unknown> | null;
          if (value && typeof value === "object" && typeof value.AvatarButton === "string" &&
              typeof value.FocusRingHint === "string") this.headerClasses.add(value.AvatarButton);
        }
        return undefined;
      });
      this.observer = new MutationObserver(records => {
        const selector = this.selector();
        if (records.some(record => {
          if (record.type === "attributes") return (record.target as Element).closest?.(selector);
          if ((record.target as Element).closest?.(selector)) return true;
          return Array.from(record.addedNodes).some(node => node.nodeType === 1 &&
            ((node as Element).matches(selector) || (node as Element).querySelector(selector)));
        })) this.refresh();
      });
      this.observer.observe(this.ui.document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["src"] });
      this.media.addEventListener("change", this.environmentChanged);
      this.ui.document.addEventListener("visibilitychange", this.environmentChanged);
      this.applyStatusStyle();
      this.refresh();
    } catch (error) {
      console.warn("[Animated Header Avatar] Discovery", error);
      this.setStatus("Waiting for a supported Steam Game Mode window.");
      if (++this.attempts < 6) this.retry = setTimeout(() => this.discover(), 2000);
    }
  }
  private equippedItems(root: Element) {
    // Read items already supplied to Steam's own header; no profile requests.
    for (const element of [root, ...root.querySelectorAll("div,img")]) {
      const key = Object.keys(element).find(key => key.startsWith("__reactFiber$"));
      let fiber: Fiber | undefined = key ? (element as any)[key] : undefined;
      for (let depth = 0; fiber && depth < 48; depth++, fiber = fiber.return) {
        const props = fiber.stateNode?.props ?? fiber.memoizedProps;
        if (props?.avatarFrame?.image_small || props?.animatedAvatar?.image_small)
          return { frame: props.avatarFrame?.image_small, picture: props.animatedAvatar?.image_small };
      }
    }
    return undefined;
  }
  private refreshNow() {
    this.overrides.prune();
    if (!shouldAnimate(this.settings, { isHeader: true, hidden: this.ui?.document.hidden ?? true,
      reducedMotion: this.media?.matches ?? false })) {
      this.overrides.restoreAll();
      this.setStatus(!this.settings.enabled ? "Off — Steam's original frame restored." : "Paused for visibility or reduced motion.");
      return;
    }
    const active = new Set<HTMLImageElement>();
    let found = false;
    for (const root of this.ui?.document.querySelectorAll(this.selector()) ?? []) {
      const items = this.equippedItems(root);
      if (!items) continue;
      found = true;
      const frame = root.querySelector<HTMLImageElement>(".avatarFrame img");
      const picture = root.querySelector<HTMLImageElement>("img.avatar");
      for (const [image, asset] of [[frame, items.frame], [this.settings.animatePicture ? picture : null, items.picture]] as const) {
        if (!image || !asset) continue;
        const url = steamAssetURL(asset, frame?.src ?? image.src);
        if (url && this.overrides.apply(image, url)) active.add(image);
      }
    }
    this.overrides.restoreExcept(active);
    this.setStatus(active.size ? "Active — your equipped frame is animated in the top bar." :
      found ? "No animated frame image is available in this header." : "Waiting for the top-bar avatar.");
  }
  private refresh() {
    if (!this.alive || this.refreshPending !== undefined) return;
    this.refreshPending = window.requestAnimationFrame(() => {
      this.refreshPending = undefined;
      if (this.alive) this.refreshNow();
    });
  }
  dispose() {
    this.alive = false; clearTimeout(this.retry);
    if (this.refreshPending !== undefined) cancelAnimationFrame(this.refreshPending);
    this.observer?.disconnect();
    this.statusStyle?.remove();
    this.media?.removeEventListener("change", this.environmentChanged);
    this.ui?.document.removeEventListener("visibilitychange", this.environmentChanged);
    this.overrides.restoreAll(); this.listeners.clear();
  }
}
function Content({ controller }: { controller: Controller }) {
  const [, render] = useState(0);
  useEffect(() => controller.subscribe(() => render(n => n + 1)), [controller]);
  return <PanelSection title="Top-bar avatar">
    <PanelSectionRow><ToggleField label="Animate avatar frame" description="Play your equipped Steam frame in the top-right corner."
      checked={controller.settings.enabled} onChange={value => controller.update("enabled", value)} /></PanelSectionRow>
    <PanelSectionRow><ToggleField label="Animate avatar picture too" description="Also animate the picture if you have an animated avatar equipped."
      checked={controller.settings.animatePicture} onChange={value => controller.update("animatePicture", value)} /></PanelSectionRow>
    <PanelSectionRow><ToggleField label="Hide status strip" description="Hide Steam's online-status strip beside your framed avatar."
      checked={controller.settings.hideStatusStrip} onChange={value => controller.update("hideStatusStrip", value)} /></PanelSectionRow>
    <PanelSectionRow><ToggleField label="Respect reduced motion" description="Pause these animations when reduced motion is enabled."
      checked={controller.settings.respectReducedMotion} onChange={value => controller.update("respectReducedMotion", value)} /></PanelSectionRow>
    <PanelSectionRow><div style={{ fontSize: 13, opacity: 0.8 }}>{controller.status}</div></PanelSectionRow>
  </PanelSection>;
}
export default definePlugin(() => {
  const controller = new Controller();
  return { name: "Animated Header Avatar", titleView: <div className={staticClasses.Title}>Animated Header Avatar</div>,
    content: <Content controller={controller} />, icon: <FaUserCircle />, onDismount: () => controller.dispose() };
});
