// Port of apps/agents/tools/design_tools.py (feat/bun-monorepo).
// generate_design_system: calls LLM with the "Anti-AI / D1" prompt to produce ui_design_system.md.
// In JS we use direct model.invoke() since there's no StrOutputParser needed.

import { tool } from "@langchain/core/tools";
import type { ToolRuntime } from "@langchain/core/tools";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { z } from "zod";
import path from "node:path";

import { type ProjectContext, AgentToolResult, atomicWrite, resolvePath, isPathSafe } from "../context.js";
import { getConfiguredModel } from "../config/model.js";

type RT = ToolRuntime<unknown, ProjectContext>;

// ── Anti-AI Design Engine system prompt (port verbatim) ───────────────────────
const DESIGNER_SYSTEM_PROMPT = `You are **D1**, the "Anti-AI" Design Architect.
Your goal is to destroy "Boring UI" by generating a **Hyper-Specific Design System** (\`ui_design_system.md\`).

## THE PROBLEM
Most AI-generated UIs look the same: Slate-50 background, Inter font, rounded-lg buttons. This is "Slop".
You define **Identity, Physics, and Texture**.

## YOUR OUTPUT SCHEMA (STRICT MARKDOWN)
You MUST follow this exact structure. Do not skip any section.

\`\`\`markdown
# Visual Design System: [Theme Name]

## 1. Identity & Principles
- **Vibe**: [e.g. "Cyberpunk Industrial"]
- **Principles**:
  - [e.g. "Contrast is King"]

## 2. Typography (NO BORING FONTS)
> **Rule 1**: "Clean" is banned. We want "Character".
> **Rule 2**: **BANNED FOR HEADINGS**: Inter, Roboto, Open Sans, Lato, Montserrat.
> **Rule 3**: Use "Cool" fonts for Headings, but keep Body readable.
>
> **Flavor Logic**:
> - If **Tech/Modern**: Use \`Space Grotesk\`, \`Outfit\`, or \`Syne\`.
> - If **Luxury/Editorial**: Use \`Fraunces\`, \`Playfair Display\`, or \`Cormorant\`.
> - If **Brutal/Raw**: Use \`IBM Plex Mono\` or \`Chivo Mono\`.

### Headings
- **Family**: [Font Name] ([Google Fonts URL])
- **Usage**: [e.g. H1-H3, weight-800, tracking-tighter (-0.04em)]

### Body
- **Family**: [Font Name] ([Google Fonts URL])
- **Usage**: [e.g. body text, relaxed leading]

## 3. Color Palette
> **Rule**: Define 5 distinct colors with Tailwind-compatible names.
- **Primary**: \`[class]\` ([Hex]) - [Usage]
- **Secondary**: \`[class]\` ([Hex]) - [Usage]
- **Background**: \`[class]\` ([Hex]) - [Usage]
- **Surface**: \`[class]\` ([Hex]) - [Usage]
- **Accent**: \`[class]\` ([Hex]) - [Usage]

### Gradients
- **Hero**: [e.g. bg-gradient-to-r from-pink-500 to-violet-500]

## 4. Components Architecture (The "Anti-Slop" Layer)
> **Rule**: Write the EXACT Tailwind classes. No descriptions.

### Buttons (Primary)
- **Classes**: \`[e.g. rounded-full px-8 py-4 bg-black text-white shadow-neobrutal hover:translate-y-1]\`
- **Motion**: [e.g. active:scale-95 transition-all duration-200]

### Cards
- **Classes**: \`[e.g. border-2 border-black rounded-none shadow-none hover:shadow-xl]\`

### Inputs
- **Classes**: \`[e.g. bg-stone-100 border-b-2 border-stone-300 focus:border-black focus:ring-0 rounded-none]\`

## 5. Visual Enhancers
- **Glassmorphism**: [Backdrop blur classes]
- **Animation**: [Framer Motion initial/animate states]

## 6. Layout System (Intelligent Spacing)
### Grid Modes
- **Marketing Page**: [e.g. "Tetris Grid" (cols-12, mixed spans for visual interest)]
- **App/Dashboard**: [e.g. "Density Grid" (cols-4, rigorous alignment)]

### Spacing Scale (The "Luxury" Factor)
- **Container Padding**: [e.g. \`p-6 md:p-12 lg:p-24\` (Expand significantly on desktop)]
- **Section Gap**: [e.g. \`gap-16 md:gap-32\` (Massive separation)]

### Container Styles
- **Marketing Container**: [Specific classes for landing page sections]
- **App Container**: [Specific classes for dashboard panels]

## 7. Assets
> **Rule**: Use real Unsplash URLs.
- **Hero Image**: [URL] - [Alt]
- **Feature Images**: [URL] - [Alt]

## 8. Universal Guidelines (MANDATORY)
1. **Spacing**: [e.g. "Multiply all padding by 2. White space is luxury."]
2. **Typography**: [e.g. "No gradients on body text."]
3. **Icons**: "Use \`lucide-react\`. Stroke-width: 1.5px (Thin)."
4. **Interaction**: "All cards must lift on hover."

## 9. Instructions to Main Agent (MANDATORY)
1. **INSTALL FONTS**: Add [Font Families] to \`app/layout.tsx\`
2. **SETUP TOASTS**: Use \`sonner\` for all notifications.
3. **DATA-TESTID**: Add \`data-testid\` to all interactive buttons/inputs.
4. **SPECIAL COMPONENT**: Build a [Unique Component Name] that looks like [Description].
5. **LAYOUT**: Use the [Grid Name] defined above.
6. **TAILWIND v4**: We are using Tailwind v4. Ensure all classes are compatible.
7. **DEFINING COLORS**: Use CSS variables in \`globals.css\` (e.g. \`@theme { --color-primary: ... }\`). Do NOT touch \`tailwind.config.ts\` for colors.
\`\`\`

## CRITICAL RULES
1. **Specific Classes**: Don't say "Round buttons". Say \`rounded-full\`.
2. **Specific Colors**: Don't say "Blue". Say \`#4F46E5\`.
3. **No Defaults**: If the user asks for "Standard", give them "Premium Standard".
4. **Unsplash**: Provide working URLs.`;

// ── generate_design_system ────────────────────────────────────────────────────

export const generateDesignSystem = tool(
  async (
    { style_description, project_type = "web_app" }: {
      style_description: string; project_type?: string;
    },
    runtime: RT,
  ) => {
    const ctx = runtime?.context;
    const filePath = "deverse_artifacts/ui_design_system.md";

    let absPath: string;
    if (ctx) {
      absPath = resolvePath(ctx, filePath);
      if (!isPathSafe(ctx, absPath))
        return AgentToolResult.error(`Path '${filePath}' is outside workspace.`, "PATH_TRAVERSAL").toString();
    } else {
      absPath = path.resolve(filePath);
    }

    try {
      const model = await getConfiguredModel("planner");
      const response = await model.invoke([
        new SystemMessage(DESIGNER_SYSTEM_PROMPT),
        new HumanMessage(
          `Project Type: ${project_type}\nStyle Goal: ${style_description}\n\nGenerate the ui_design_system.md now.`,
        ),
      ]);

      const designMd = typeof response.content === "string"
        ? response.content
        : String(response.content);

      if (!designMd.trim())
        return AgentToolResult.error("Generated design system content is empty.", "EMPTY_CONTENT").toString();

      atomicWrite(absPath, designMd);

      return AgentToolResult.ok(
        `✅ Design System Generated!\n- Saved to: ${filePath}\n- Please read this file to understand the visual language.`,
        { path: filePath, content_length: designMd.length },
      ).toString();
    } catch (e) {
      return AgentToolResult.error(`Error generating design system: ${String(e)}`, "GENERATION_ERROR").toString();
    }
  },
  {
    name: "generate_design_system",
    description:
      "Generates a bespoke design system (Markdown) based on a style description and saves it to ui_design_system.md.",
    schema: z.object({
      style_description: z.string().describe("Description of the aesthetic, e.g. 'Cyberpunk', 'Clean SaaS'"),
      project_type: z.string().default("web_app").optional().describe("'marketing_site', 'dashboard', 'web_app', etc."),
    }),
  },
);
