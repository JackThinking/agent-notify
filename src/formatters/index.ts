import type { IncomingAgentEvent } from "../core/incoming-event.js";
import type { FormattedAgentEvent } from "../core/formatted-event.js";
import {
  formatClaudeCodeEvent,
  type FormatterOptions,
} from "./claude-code.js";
import { formatCodexEvent } from "./codex.js";
import { formatGrokBuildEvent } from "./grok-build.js";
import { formatOpenCodeEvent } from "./opencode.js";
import { formatQoderEvent } from "./qoder.js";

export function formatIncomingEvent(
  event: IncomingAgentEvent,
  options?: FormatterOptions & { publicBaseUrl?: string },
): FormattedAgentEvent {
  if (event.agent === "claude-code") {
    return formatClaudeCodeEvent(event, options);
  }
  if (event.agent === "grok-build") {
    return formatGrokBuildEvent(event, options);
  }
  if (event.agent === "codex") {
    return formatCodexEvent(event, options);
  }
  if (event.agent === "qoder" || event.agent === "qoderwork") {
    return formatQoderEvent(event, options);
  }
  return formatOpenCodeEvent(event, options);
}
