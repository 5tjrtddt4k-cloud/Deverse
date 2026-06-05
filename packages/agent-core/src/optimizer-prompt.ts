import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Port of apps/agents/prompts/optimizer.py (feat/bun-monorepo).
//
// Loads the system prompt from prompts/prompt_optimizer.md and fills in the
// dynamic sections based on project_type, theme state, and image context. This
// is the "prompt optimizer" agent that expands a user's raw idea into a full
// project specification. It is loaded via template-fill, not the resolver.

const PROMPTS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "prompts");
const TEMPLATE = readFileSync(path.join(PROMPTS_DIR, "prompt_optimizer.md"), "utf-8");

// When NO theme is selected — AI picks the aesthetic direction.
const DESIGN_FULL =
  "DESIGN AND AESTHETICS\n" +
  "[Describe the visual direction. Recommend specific modern design approaches like Neubrutalism, " +
  "Glassmorphism, minimal dark mode, vibrant accent colors, typography choices, spacing philosophy, " +
  'and layout patterns. ALWAYS push for premium, polished, modern designs with a "wow" factor. ' +
  "Be opinionated — pick a style, don't just list options.]";

// When a theme IS selected — only structural layout, no aesthetics.
const DESIGN_THEME_ACTIVE =
  "LAYOUT AND STRUCTURE\n" +
  "[Describe the spatial layout: sidebar vs top-nav, grid vs list views, card density, " +
  "section hierarchy, and how information is arranged across the page. Focus purely on " +
  "structure — do NOT specify colors, fonts, or visual style. Those are handled by the active theme.]";

/** Project types the optimizer distinguishes. */
export type OptimizerProjectType = "full_stack_app" | "frontend_only";

export interface OptimizerOptions {
  /** True when a theme preset is already selected — replaces the design
   *  section with a layout-only section so the AI doesn't duplicate theme
   *  decisions. */
  themeActive?: boolean;
  /** Additional image description text passed from the view when reference
   *  images are included. Tells the AI what to extract. */
  imageContext?: string;
}

/**
 * Returns the system prompt for the prompt optimizer LLM call.
 *
 * Mirrors get_optimizer_system_prompt(): selects type label, user-roles and
 * data sections per project_type, swaps the design section when a theme is
 * active, and injects image-extraction instructions when reference images are
 * provided.
 */
export function getOptimizerSystemPrompt(
  projectType: OptimizerProjectType | string,
  { themeActive = false, imageContext = "" }: OptimizerOptions = {},
): string {
  let typeLabel: string;
  let userRolesSection: string;
  let dataSection: string;

  if (projectType === "full_stack_app") {
    typeLabel = "Full-Stack Web Application (backend API + frontend UI with database)";
    userRolesSection =
      "USER ROLES\n" +
      "List the types of users who will interact with this application and what each role can do.\n\n" +
      "- [Role] - [What they can do]\n" +
      "- [Role] - [What they can do]\n" +
      "...";
    dataSection =
      "KEY DATA ENTITIES\n" +
      "List the main data objects the application will store and manage. " +
      "For each entity, describe what it represents and its key attributes.\n\n" +
      "- [Entity name] - [What it stores, key fields, relationships]\n" +
      "- [Entity name] - [Description]\n" +
      "...";
  } else {
    typeLabel = "Frontend-Only Website (static/UI only — no backend, no database)";
    userRolesSection =
      "TARGET AUDIENCE\n" +
      "Describe who this website is for and what they come here to do.\n\n" +
      "- [Audience] - [What they need from this site]";
    dataSection =
      "CONTENT AND DATA\n" +
      "List the content sections, mock data, or any external API integrations the site needs.\n\n" +
      "- [Content/Data] - [Description, source, how it's displayed]\n" +
      "...";
  }

  const designSection = themeActive ? DESIGN_THEME_ACTIVE : DESIGN_FULL;

  // Image context: injected when reference images are provided.
  // When theme is active, restrict to layout/components only — skip colors/fonts.
  let imageContextSection = "";
  if (imageContext) {
    if (themeActive) {
      imageContextSection =
        "REFERENCE IMAGE INSTRUCTIONS\n" +
        "The user has provided reference image(s) attached to this request. " +
        "Analyze them for LAYOUT AND STRUCTURE ONLY:\n" +
        "- Page layout: sidebar, top-nav, hero sections, grid arrangements\n" +
        "- Component hierarchy: cards, tables, forms, modals, charts\n" +
        "- Navigation structure: main nav, sub-nav, breadcrumbs, tabs\n" +
        "- Section relationships and information hierarchy\n" +
        "- Key user interactions visible in the design\n\n" +
        "DO NOT extract or mention colors, fonts, or visual style — the active theme controls those.\n\n" +
        `Additional context: ${imageContext}`;
    } else {
      imageContextSection =
        "REFERENCE IMAGE INSTRUCTIONS\n" +
        "The user has provided reference image(s) attached to this request. " +
        "Extract a COMPONENT-BY-COMPONENT visual specification:\n\n" +
        "For EACH visible component (sidebar, cards, tables, charts, buttons, nav, etc.):\n" +
        "- Background: exact hex or 'same as page bg (#hex)'\n" +
        "- Dimensions: Tailwind width/height (w-20, h-[350px], etc.)\n" +
        "- Padding: exact Tailwind (p-4, px-5 py-3)\n" +
        "- Border: border-none | border border-gray-200 | etc.\n" +
        "- Border Radius: rounded-none | rounded-md | rounded-lg | rounded-xl\n" +
        "- Shadow: shadow-none | shadow-sm | shadow-md\n" +
        "- Typography per text element: 'Labels: text-xs font-medium text-gray-500 uppercase'\n" +
        "- Layout: flex/grid arrangement with exact classes\n" +
        "- Child spacing: gap-y-2, space-y-4, etc.\n\n" +
        "CALIBRATION (pick correct values):\n" +
        "- Border Radius: rounded-md(6px) rounded-lg(8px) rounded-xl(12px) rounded-2xl(16px). " +
        "rounded-3xl is RARE. When in doubt → rounded-lg.\n" +
        "- Padding: p-3(compact) p-4(standard) p-5(comfortable) p-6(spacious) p-8(RARE). " +
        "When in doubt → less padding.\n" +
        "- Table rows: py-2 to py-2.5(compact/data) py-3(standard) py-4+(RARE).\n" +
        "- Font Size: text-xs(12px, labels/metadata) text-sm(14px, body) text-base(16px, standard) " +
        "text-lg(18px, headings) text-xl(20px, titles). LLMs underuse text-xs — real UIs use it heavily.\n" +
        "- Font Weight: font-medium(500, labels/nav) font-semibold(600, sub-headings) " +
        "font-bold(700, main headings ONLY). LLMs overuse font-bold.\n" +
        "- Uppercase: if labels are CAPITALIZED → must include 'uppercase'. Missing this changes the feel.\n" +
        "- Tags/Badges: specify OUTLINED (border + transparent bg) vs FILLED (bg-color).\n" +
        "- Shadows: most pro UIs use shadow-none or shadow-sm. shadow-md+ is rare.\n\n" +
        "PRECISION RULES:\n" +
        "- 'White sidebar' is WRONG → 'same as page bg (#F3F4F6)' is RIGHT\n" +
        "- 'Rounded cards' is WRONG → 'rounded-lg' is RIGHT\n" +
        "- 'Some padding' is WRONG → 'p-4' is RIGHT\n" +
        "- If NO shadow, say 'shadow-none'. If NO border, say 'border-none'.\n" +
        "- If sidebar bg MATCHES page bg, say so explicitly — this is critical.\n\n" +
        `Additional context: ${imageContext}`;
    }
  }

  return fillTemplate(TEMPLATE, {
    project_type_label: typeLabel,
    user_roles_section: userRolesSection,
    data_section: dataSection,
    design_section: designSection,
    image_context_section: imageContextSection,
  });
}

/** Replace each `{key}` token with its value (mirrors Python str.format with
 *  only these named fields; the template contains no other braces). */
function fillTemplate(template: string, values: Record<string, string>): string {
  let out = template;
  for (const [key, value] of Object.entries(values)) {
    out = out.split(`{${key}}`).join(value);
  }
  return out;
}
