import { definePlugin } from "@decky/api";
import { findModuleChild, findSP, PanelSection, PanelSectionRow, ToggleField, staticClasses } from "@decky/ui";
import { useEffect, useState } from "react";
import { FaUserCircle } from "react-icons/fa";
import { HeaderController } from "./controller.mjs";

function getHeaderClasses(): string[] {
  const classes = new Set<string>();
  findModuleChild((mod: unknown) => {
    if (!mod || typeof mod !== "object") return;
    for (const candidate of [mod, ...Object.values(mod)]) {
      const value = candidate as Record<string, unknown> | null;
      if (value && typeof value === "object" && typeof value.AvatarButton === "string" &&
          typeof value.FocusRingHint === "string") classes.add(value.AvatarButton);
    }
    return undefined;
  });
  return [...classes];
}

function Content({ controller }: { controller: HeaderController }) {
  const [, render] = useState(0);
  useEffect(() => controller.subscribe(() => render(n => n + 1)), [controller]);
  return <PanelSection title="Top-bar avatar">
    <PanelSectionRow><ToggleField label="Enable animation" description="Play your equipped Steam frame in the top-right corner."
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
  const controller = new HeaderController({ getWindow: findSP, getHeaderClasses,
    storage: { getItem: (key: string) => localStorage.getItem(key),
      setItem: (key: string, value: string) => localStorage.setItem(key, value) } });
  return { name: "Animated Header Avatar", titleView: <div className={staticClasses.Title}>Animated Header Avatar</div>,
    content: <Content controller={controller} />, icon: <FaUserCircle />, onDismount: () => controller.dispose() };
});
