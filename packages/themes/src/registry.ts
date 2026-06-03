import manifest from "./manifest.json" with { type: "json" };
import type { ThemeId, ThemeManifest, ThemeMeta } from "./types";

const baseThemes = manifest as ThemeManifest;

/**
 * The theme registry — the seam that keeps a future paid tier open without refactor.
 *
 * All presets ship OSS. At runtime we ALSO merge in `@deverse/themes-premium` IF it
 * is present (it lives in the gitignored enterprise overlay and is absent in OSS).
 * Today that merge is a no-op; dropping in premium packs later requires no changes
 * here. See OSS_DECISIONS.md §3.
 */
function loadPremiumThemes(): ThemeManifest {
  // SEAM: in the hosted build, premium packs live in `@deverse/themes-premium` and
  // are merged in here. That package is absent in the OSS build, so this is a no-op
  // today. It is wired to a dynamic import in a later phase; kept as an explicit
  // extension point so adding a paid tier needs no refactor (see OSS_DECISIONS.md §3).
  return {};
}

export function getThemes(): ThemeManifest {
  return { ...baseThemes, ...loadPremiumThemes() };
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
