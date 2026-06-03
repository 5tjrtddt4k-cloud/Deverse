import manifest from "./manifest.json" with { type: "json" };
import type { ThemeId, ThemeManifest, ThemeMeta } from "./types";

const baseThemes = manifest as ThemeManifest;

/**
 * The theme registry. Every theme preset is open source (Apache) and ships here —
 * there is no paid/premium theme tier. The Anti-AI design engine that generates
 * bespoke design systems lives in @deverse/agent-core (also open).
 */
export function getThemes(): ThemeManifest {
  return baseThemes;
}

export function getTheme(id: ThemeId): ThemeMeta | undefined {
  return getThemes()[id];
}

export function listThemeIds(): ThemeId[] {
  return Object.keys(getThemes());
}

/** Path (within this package) to a preset's CSS, e.g. `presets/aurora.css`. */
export function presetCssPath(id: ThemeId): string {
  return `presets/${id}.css`;
}
