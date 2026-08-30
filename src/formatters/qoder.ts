import type { IncomingAgentEvent } from "../core/incoming-event.js";
import {
  EventFormatError,
  type FormattedAgentEvent,
} from "../core/formatted-event.js";
import {
  defaultNotificationLanguage,
  type NotificationLanguage,
} from "../core/language.js";
import { prefixTitleWithProject } from "./project-title.js";

const MAX_BODY_LENGTH = 80;
const QODER_ICON_URL =
  "https://cdn.jsdelivr.net/gh/JackThinking/agent-notify@c662ee44e667c9aed186275516e8248b7db1a38a/assets/qoder.png";
const QODERWORK_ICON_URL =
  "https://cdn.jsdelivr.net/gh/JackThinking/agent-notify@23cc972749920a7baeb086563c4283cabad53d0b/assets/qoderwork.png";

type UnknownRecord = Record<string, unknown>;
type QoderAgent = Extract<IncomingAgentEvent["agent"], "qoder" | "qoderwork">;

export interface QoderFormatterOptions {
  language?: NotificationLanguage;
  cwd?: string;
  publicBaseUrl?: string;
}

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}

function oneLine(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function truncate(value: string): string {
  const text = oneLine(value);
  if (text.length <= MAX_BODY_LENGTH) return text;
  return `${text.slice(0, MAX_BODY_LENGTH - 3).trimEnd()}...`;
}

function requireRawRecord(raw: unknown): UnknownRecord {
  if (!isRecord(raw)) {
    throw new EventFormatError("Qoder raw payload must be an object");
  }
  return raw;
}

function requireQoderAgent(agent: IncomingAgentEvent["agent"]): QoderAgent {
  if (agent === "qoder" || agent === "qoderwork") return agent;
  throw new EventFormatError(`Unsupported Qoder agent: ${agent}`);
}

function productName(agent: QoderAgent): "Qoder" | "QoderWork" {
  return agent === "qoder" ? "Qoder" : "QoderWork";
}

function productIcon(agent: QoderAgent, publicBaseUrl?: string): string {
  if (publicBaseUrl) {
    return `${publicBaseUrl.replace(/\/+$/g, "")}/assets/${agent}.png`;
  }
  return agent === "qoder" ? QODER_ICON_URL : QODERWORK_ICON_URL;
}

function completedTitle(language: NotificationLanguage): string {
  return language === "zh" ? "待审阅" : "Ready to review";
}

function completedFallback(language: NotificationLanguage): string {
  return language === "zh" ? "看看结果或下一步" : "Review results or next steps";
}

export function formatQoderEvent(
  event: IncomingAgentEvent,
  options?: QoderFormatterOptions,
): FormattedAgentEvent {
  const agent = requireQoderAgent(event.agent);
  const raw = requireRawRecord(event.raw);
  const sourceEvent = getString(raw.hook_event_name);
  const language = options?.language ?? defaultNotificationLanguage;

  if (!sourceEvent) {
    throw new EventFormatError("Qoder raw payload is missing hook_event_name");
  }

  if (sourceEvent !== "Stop") {
    throw new EventFormatError(
      `Unsupported ${productName(agent)} hook event: ${sourceEvent}`,
    );
  }

  const cwd = options?.cwd ?? raw.cwd;
  return {
    agent,
    kind: "completed",
    sourceEvent,
    sessionId: getString(raw.session_id),
    notification: {
      title: prefixTitleWithProject(completedTitle(language), cwd),
      subtitle: getString(cwd),
      body: truncate(
        getString(raw.last_assistant_message) ??
          getString(raw.message) ??
          completedFallback(language),
      ),
      urgency: "time_sensitive",
      group: productName(agent),
      icon: productIcon(agent, options?.publicBaseUrl),
    },
  };
}
