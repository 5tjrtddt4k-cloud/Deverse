# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is **deverse_frontend**, a Next.js 16 application using the App Router architecture, React 19, TypeScript, and Tailwind CSS v4. The project uses Bun as the package manager and runtime.

## Development Commands

### Running the Application
```bash
bun dev          # Start development server on http://localhost:3000
bun run build    # Build for production
bun start        # Start production server
```

### Code Quality
```bash
bun run lint     # Run ESLint
```

## Architecture

### Tech Stack
- **Framework**: Next.js 16 (App Router)
- **Runtime**: Bun
- **UI Library**: React 19
- **Language**: TypeScript (strict mode enabled)
- **Styling**: Tailwind CSS v4 with PostCSS
- **Fonts**: Geist Sans and Geist Mono from next/font

### Directory Structure

```
deverse_frontend/
├── app/                    # Next.js App Router pages and layouts
│   ├── auth/              # Authentication-related routes
│   ├── dashboard/         # Dashboard routes
│   ├── layout.tsx         # Root layout with Geist fonts
│   ├── page.tsx           # Homepage
│   └── globals.css        # Global styles with Tailwind
├── components/            # Reusable React components
│   └── auth/             # Authentication components
├── hooks/                 # Custom React hooks
├── libs/                  # Third-party library configurations
├── store/                 # State management (likely Zustand or Context)
├── utils/                 # Utility functions and helpers
└── public/               # Static assets (SVGs, images)
```

### Key Configuration Details

**TypeScript Configuration (`tsconfig.json`)**:
- Strict mode enabled
- Path alias: `@/*` maps to root directory
- Target: ES2017
- JSX: react-jsx (new JSX transform)
- Module resolution: bundler

**Styling**:
- Tailwind CSS v4 with inline `@theme` directive in globals.css
- Custom CSS variables for theming: `--background`, `--foreground`
- Dark mode support via `prefers-color-scheme`
- Font variables exposed via Tailwind: `--font-geist-sans`, `--font-geist-mono`

**ESLint**:
- Uses Next.js recommended configs for both JavaScript and TypeScript
- Core Web Vitals rules enabled
- Ignores: `.next/`, `out/`, `build/`, `next-env.d.ts`

### App Router Conventions

This project uses Next.js App Router (not Pages Router):
- `app/layout.tsx` defines the root layout
- Route folders in `app/` correspond to URL paths
- `page.tsx` files define route UI
- Use Server Components by default; add `'use client'` for client components
- Place route-specific layouts in `layout.tsx` within route folders

### State Management

The `store/` directory suggests centralized state management. When adding state:
- Check if a store pattern (Zustand/Context) is already established
- Keep server and client state separate
- Use Server Components for server data fetching when possible

### Component Organization

- Shared components go in `components/`
- Feature-specific components can be colocated with routes in `app/`
- Auth-related UI components are in `components/auth/`

### Custom Hooks

Place reusable React hooks in the `hooks/` directory. Follow the `use*` naming convention.

### Utilities

Helper functions and utility code belong in `utils/`. Keep utilities pure and well-typed.

## Important Notes

- This project uses **Bun**, not npm/yarn/pnpm. Always use `bun` commands.
- Tailwind CSS v4 uses a new `@theme` inline syntax in globals.css
- The project has empty placeholder directories (`hooks/`, `libs/`, `store/`, `utils/`) that are ready for future code organization
- Font optimization is handled automatically via `next/font/google` with Geist fonts
