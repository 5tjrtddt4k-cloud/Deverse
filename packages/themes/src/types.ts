/** Metadata for one theme preset (mirrors manifest.json entries). */
export interface ThemeMeta {
  name: string;
  description: string;
  darkMode: boolean;
  fonts: string[];
  layout_notes: string;
  cssVariables: Record<string, string>;
}

export type ThemeManifest = Record<string, ThemeMeta>;
export type ThemeId = string;
