// Activity/display helpers for the SSE layer.
//
// Port of the display-mapping + audience logic from
// apps/agents/utils/callbacks.py (StreamingCallbackHandler). Phase 8 is NOT a
// callback-handler port — there is no LangChain callback. Instead the stream
// consumer (stream-consumer.ts) reads streamEvents() tool/model lifecycle and
// uses these helpers to shape the ACTIVITY / AI_* payloads the frontend expects.

// ── Tool display mapping (icons / labels / activity subtype) ──────────────────
// Mirrors TOOL_DISPLAY_MAP in callbacks.py exactly.

export interface ToolDisplay {
  type: string;
  icon: string;
  running_label: string;
  complete_label: string;
}

export const TOOL_DISPLAY_MAP: Record<string, ToolDisplay> = {
  write_file: { type: "file_creating", icon: "✨", running_label: "Creating", complete_label: "Created" },
  write_multiple_files: { type: "file_creating", icon: "✨", running_label: "Creating files", complete_label: "Created files" },
  edit_file: { type: "file_editing", icon: "📝", running_label: "Editing", complete_label: "Edited" },
  multi_edit_file: { type: "file_editing", icon: "📝", running_label: "Editing multiple files", complete_label: "Edited multiple files" },
  read_file: { type: "file_reading", icon: "📖", running_label: "Reading", complete_label: "Read" },
  read_multiple_files: { type: "file_reading", icon: "📖", running_label: "Reading multiple files", complete_label: "Read multiple files" },
  list_files: { type: "file_listing", icon: "📂", running_label: "Listing", complete_label: "Listed" },
  view_file_outline: { type: "file_reading", icon: "📋", running_label: "Outlining", complete_label: "Outlined" },
  run_bash: { type: "bash_running", icon: "⚡", running_label: "Bash", complete_label: "Bash" },
  search_files: { type: "searching", icon: "🔍", running_label: "Searching", complete_label: "Found" },
  think: { type: "thinking", icon: "🧠", running_label: "Thinking", complete_label: "Thought" },
  update_task_status: { type: "task_updating", icon: "✅", running_label: "Updating task", complete_label: "Updated" },
  batch_update_tasks: { type: "task_updating", icon: "✅", running_label: "Updating tasks", complete_label: "Updated" },
  generate_design_system: { type: "designing", icon: "🎨", running_label: "Designing", complete_label: "Designed" },
  invoke_planning_agent: { type: "planning", icon: "📋", running_label: "Planning", complete_label: "Planned" },
  spawn_phase_executor: { type: "spawning", icon: "🚀", running_label: "Spawning agent", complete_label: "Spawned" },
  ask_user: { type: "asking", icon: "❓", running_label: "Asking", complete_label: "Asked" },
  _default: { type: "tool_running", icon: "🔧", running_label: "Running", complete_label: "Done" },
};

export function getToolDisplay(toolName: string): ToolDisplay {
  return TOOL_DISPLAY_MAP[toolName] ?? TOOL_DISPLAY_MAP._default!;
}

// ── Agent attribution from streamEvents tags ──────────────────────────────────
// The orchestrator is invoked with NO thread tag (top level). Sub-agents are
// invoked inside tools with tags ["thread_id:<sub-thread>"]:
//   planner:  thread_id:planner-<projectId>            (getAgentConfig)
//   builders: thread_id:phase<N>_<agent_type>_<projectId>  (spawnPhaseCore)
// Tags inherit from parent runnables, so a sub-agent's model/tool events carry
// its sub-thread tag; orchestrator events carry none. Most specific wins.

const KNOWN_AGENTS = [
  "planner",
  "web_builder",
  "api_builder",
  "dashboard_builder",
  "slides_builder",
  "coder",
  "backend",
  "frontend",
];

export function deriveAgentType(tags: string[] | undefined): string {
  const threads = (tags ?? [])
    .filter((t) => t.startsWith("thread_id:"))
    .map((t) => t.slice("thread_id:".length));

  // Phase builders: phase<N>_<agent_type>_<projectId>
  for (const t of threads) {
    const m = t.match(/^phase\d+_(.+?)_[0-9a-fA-F]{8}-/);
    if (m && KNOWN_AGENTS.includes(m[1]!)) return m[1]!;
  }
  // Sub-agents: <agent_type>-<projectId>
  for (const t of threads) {
    for (const k of KNOWN_AGENTS) if (t.startsWith(`${k}-`)) return k;
  }
  return "orchestrator";
}

// Per callbacks.get_message_audience: only the orchestrator talks to the user;
// every other agent reports internally.
export function getMessageAudience(agentType: string): "user" | "orchestrator" {
  return agentType === "orchestrator" ? "user" : "orchestrator";
}

// ── Tool title extraction (port of _extract_title) ────────────────────────────
// streamEvents passes the parsed tool input object directly (no string parsing).

type Args = Record<string, unknown>;

function base(p: string): string {
  return p.split("/").filter(Boolean).pop() ?? p;
}

export function extractTitle(toolName: string, input: Args): string {
  const s = (v: unknown) => (typeof v === "string" ? v : "");
  switch (toolName) {
    case "run_bash": {
      const cmd = s(input.command) || s(input._raw) || s(input.try_reason);
      return cmd.length > 80 ? cmd.slice(0, 80) + "..." : cmd;
    }
    case "write_file":
    case "edit_file":
    case "multi_edit_file":
    case "read_file":
    case "view_file_outline": {
      const p = s(input.path);
      return p ? base(p) : "";
    }
    case "search_files":
      return s(input.pattern).slice(0, 30);
    case "think": {
      const t = s(input.thought);
      return t.length > 200 ? t.slice(0, 200) + "..." : t;
    }
    case "generate_design_system": {
      const st = s(input.style_description);
      return st.length > 60 ? st.slice(0, 60) + "..." : st || "Design system";
    }
    case "invoke_planning_agent":
      return "Creating project plan";
    case "spawn_phase_executor":
      return s(input.phase_name).slice(0, 40);
    case "list_files": {
      const p = s(input.path) || ".";
      return p !== "." ? p : "project files";
    }
    case "write_multiple_files": {
      const files = Array.isArray(input.files) ? (input.files as unknown[]) : [];
      if (!files.length) return "";
      const names = files
        .slice(0, 3)
        .map((f) => (f && typeof f === "object" ? base(s((f as Args).path)) : ""))
        .filter(Boolean);
      const suffix = files.length > 3 ? ` +${files.length - 3} more` : "";
      return names.length ? names.join(", ") + suffix : `${files.length} files`;
    }
    case "read_multiple_files": {
      const paths = Array.isArray(input.paths) ? (input.paths as unknown[]) : [];
      if (!paths.length) return "";
      const names = paths.slice(0, 3).map((p) => (typeof p === "string" ? base(p) : "")).filter(Boolean);
      const suffix = paths.length > 3 ? ` +${paths.length - 3} more` : "";
      return names.length ? names.join(", ") + suffix : `${paths.length} files`;
    }
    case "update_task_status": {
      const id = s(input.task_id);
      const st = s(input.new_status);
      return id ? `${id} → ${st}` : "";
    }
    case "batch_update_tasks": {
      const updates = Array.isArray(input.updates) ? (input.updates as unknown[]) : [];
      return updates.length ? `${updates.length} tasks` : "";
    }
    case "ask_user": {
      const q = s(input.question);
      return q.length > 50 ? q.slice(0, 50) + "..." : q;
    }
    default:
      return "";
  }
}

// Heuristic from callbacks.on_llm_end: a user-facing orchestrator turn that also
// has tool calls is either a "status" update (show as bubble) or "thinking"
// (collapse). Text without tool calls is a plain "response".
const STATUS_OPENERS = [
  "I'll", "I will", "I'm ", "I've ", "I can",
  "Now ", "Let me", "Let's",
  "Starting", "Beginning", "Moving",
  "Okay", "Alright", "Great", "Sure", "Got it",
  "Based on", "Looking at", "Analyzing",
];

export function classifyMessage(
  text: string,
  hasToolCalls: boolean,
  audience: "user" | "orchestrator",
): "status" | "thinking" | "response" {
  if (hasToolCalls && audience === "user") {
    const stripped = text.trim();
    return STATUS_OPENERS.some((op) => stripped.startsWith(op)) ? "status" : "thinking";
  }
  return "response";
}
