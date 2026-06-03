# DEVERSE Frontend

> **The World's First Full-Stack Visual Development Platform**

DEVERSE is an AI-powered platform that enables anyone to build complete, production-ready full-stack applications from natural language descriptions. Think of it as "Figma meets a full development team" — you describe what you want, and AI builds it.

---

## 🎯 What We're Building

A **3-Panel Visual Editor** that allows users to:
1. **Describe** their app idea in natural language
2. **Watch** AI generate the full-stack code in real-time
3. **Edit** the app visually like Figma (click-to-edit components)
4. **Deploy** with one click to production

### The 3-Panel Layout
```
┌────────────┬────────────────────────────┬─────────────────┐
│            │                            │                 │
│  CODE      │    LIVE PREVIEW            │   AI CHAT       │
│  FILES     │    (Visual Editor)         │   & PROGRESS    │
│            │                            │                 │
└────────────┴────────────────────────────┴─────────────────┘
```

---

## 🏗️ Tech Stack

| Layer | Technology |
|-------|------------|
| Framework | Next.js 16 (App Router) |
| Runtime | Bun |
| UI | React 19, Tailwind CSS v4 |
| State | MobX |
| Icons | react-icons |

---

## 📁 Current Structure

```
src/
├── app/
│   ├── (auth)/
│   │   ├── login/page.tsx
│   │   └── register/page.tsx
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx              # Redirects to /login
├── components/
│   └── auth/                  # Auth form components
├── hooks/
│   └── useAuth.ts             # Auth hook
├── libs/
│   └── axios.ts               # API client
└── middlewares/
    └── dashboard.ts           # Route protection
```

---

## 📋 TODO: What Needs To Be Built

### Phase 1: Core Editor Layout
- [ ] Create `(engine)/[projectId]` route group
- [ ] Build `EditorLayout` (3-panel structure)
- [ ] Build `EditorHeader` (project info, actions)
- [ ] Build `LeftSidebar` (navigation icons)
- [ ] Build `RightSidebar` (chat + progress)
- [ ] Build `CanvasContainer` (live preview)

### Phase 2: Route Views
- [ ] `/[projectId]/design` - Visual design mode
- [ ] `/[projectId]/interact` - Live interaction mode  
- [ ] `/[projectId]/code` - Code editor (Monaco)
- [ ] `/[projectId]/database` - Database explorer
- [ ] `/[projectId]/assets` - Asset manager

### Phase 3: State Management
- [ ] Set up MobX store for editor state
- [ ] Implement view switching
- [ ] Implement chat message state
- [ ] Implement progress tracking state

### Phase 4: Project Creation Flow
- [ ] Create `/create-project` page with form
- [ ] Create `/[projectId]/setup` provisioning page
- [ ] Integrate with backend project creation API
- [ ] SSE integration for real-time progress

### Phase 5: Chat & AI Integration
- [ ] Build `ChatPanel` component
- [ ] Build `ChatInput` with send functionality
- [ ] Connect to `/api/agents/chat/` endpoint
- [ ] SSE stream for agent responses

### Phase 6: Progress Panel
- [ ] Build `ProgressPanel` component
- [ ] Build collapsible `ProgressSection`
- [ ] Build `ProgressItem` with icons
- [ ] Real-time updates from agent events

### Phase 7: Canvas & Preview
- [ ] Build `PreviewIframe` component
- [ ] Device toggle (desktop/tablet/mobile)
- [ ] Zoom controls
- [ ] Connect to user's running container

### Phase 8: Visual Editing (Advanced)
- [ ] Element selection overlay
- [ ] Property inspector panel
- [ ] OID injection for element identification
- [ ] Two-way sync (visual ↔ code)

### Phase 9: Code Editor
- [ ] Monaco editor integration
- [ ] File tree component
- [ ] Syntax highlighting
- [ ] File save/sync with backend

---

## 🚀 Getting Started

```bash
# Install dependencies
bun install

# Add MobX (when ready)
bun add mobx mobx-react-lite

# Run development server
bun dev
```

Open [http://localhost:3000](http://localhost:3000)

---

## 🔗 Backend Endpoints (Required)

| Endpoint | Purpose |
|----------|---------|
| `POST /api/projects/` | Create new project |
| `GET /api/projects/{id}/` | Get project details |
| `GET /api/projects/{id}/preview-url/` | Get live preview URL |
| `POST /api/agents/chat/` | Send message to AI |
| `GET /api/agents/stream/{id}/` | SSE for progress updates |
| `GET /api/projects/{id}/files/` | List project files |
| `PUT /api/projects/{id}/files/` | Update file content |

---

## 📚 Reference Docs

- Backend docs: `../deverse_backend/_docs/`
- LangGraph architecture: `LANGGRAPH_ARCHITECTURE.md`
- Container architecture: `AGENT_CONTAINER_ARCHITECTURE.md`
- Workspace system: `WORKSPACE_ARCHITECTURE.md`

---

## 🎨 Design Inspiration

- Reference image for editor UI saved in project
- Key elements:
  - Dark theme (#0a0a0a background)
  - Indigo accent color (#6366f1)
  - Collapsible panels
  - Real-time progress updates
  - Device preview switching
