import { EventEmitter } from 'events';
import { SSEEvent, LoopDetectedEventData } from '../contracts/sse';

const LOOP_THRESHOLD = 3;

interface ToolCallRecord {
  toolName: string;
  args: string;
  count: number;
}

export class StreamConsumer extends EventEmitter {
  private currentToolCall: ToolCallRecord | null = null;

  constructor() {
    super();
  }

  handleToolCall(toolName: string, args: Record<string, unknown>): void {
    const argsString = JSON.stringify(args);

    if (
      this.currentToolCall &&
      this.currentToolCall.toolName === toolName &&
      this.currentToolCall.args === argsString
    ) {
      this.currentToolCall.count++;

      if (this.currentToolCall.count >= LOOP_THRESHOLD) {
        const eventData: LoopDetectedEventData = {
          toolName,
          args,
          count: this.currentToolCall.count,
        };
        this.emit('sse', {
          event: 'LOOP_DETECTED',
          data: eventData,
        } as SSEEvent);
        // Reset to avoid repeated emissions for the same loop
        this.currentToolCall = null;
      }
    } else {
      this.currentToolCall = {
        toolName,
        args: argsString,
        count: 1,
      };
    }
  }

  handleNonToolEvent(): void {
    // Reset loop detection on non-tool events
    this.currentToolCall = null;
  }
}