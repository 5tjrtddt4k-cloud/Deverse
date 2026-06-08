export interface SSEEvent {
  event: string;
  data: unknown;
}

export interface LoopDetectedEventData {
  toolName: string;
  args: Record<string, unknown>;
  count: number;
}

export interface ToolCallEventData {
  toolName: string;
  args: Record<string, unknown>;
  result: unknown;
}

export interface ErrorEventData {
  message: string;
  code?: string;
}