import type { IncomingAgentEvent } from "../core/incoming-event.js";

const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000;
const DEFAULT_MAX_SESSIONS = 1000;

type UnknownRecord = Record<string, unknown>;
type QoderAgent = Extract<IncomingAgentEvent["agent"], "qoder" | "qoderwork">;

interface SessionState {
  startedAtMs: number;
}

interface PinnedCwd {
  cwd: string;
  startedAtMs: number;
}

export interface QoderSessionPolicyOptions {
  agent: QoderAgent;
  completionMinSeconds: number;
  ttlMs?: number;
  maxSessions?: number;
  nowMs?: () => number;
}

export type QoderSessionPolicyDecision =
  | { action: "continue"; cwd?: string }
  | {
      action: "suppress";
      reason:
        | "state_recorded"
        | "completion_disabled"
        | "missing_session"
        | "missing_start"
        | "below_threshold";
      sourceEvent?: string;
      sessionId?: string;
    };

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}

function hookEventName(raw: unknown): string | undefined {
  return isRecord(raw) ? getString(raw.hook_event_name) : undefined;
}

function sessionId(raw: unknown): string | undefined {
  return isRecord(raw) ? getString(raw.session_id) : undefined;
}

export class QoderSessionPolicy {
  private readonly agent: QoderAgent;
  private readonly completionMinSeconds: number;
  private readonly ttlMs: number;
  private readonly maxSessions: number;
  private readonly nowMs: () => number;
  private readonly sessions = new Map<string, SessionState>();
  private readonly cwdBySession = new Map<string, PinnedCwd>();

  constructor(options: QoderSessionPolicyOptions) {
    this.agent = options.agent;
    this.completionMinSeconds = options.completionMinSeconds;
    this.ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
    this.maxSessions = options.maxSessions ?? DEFAULT_MAX_SESSIONS;
    this.nowMs = options.nowMs ?? Date.now;
  }

  apply(
    event: IncomingAgentEvent,
    tokenName: string,
  ): QoderSessionPolicyDecision {
    if (event.agent !== this.agent) return { action: "continue" };

    this.prune();
    const sourceEvent = hookEventName(event.raw);
    const id = sessionId(event.raw);
    const pinnedCwd = this.resolveCwd(tokenName, id, event.raw);

    if (sourceEvent === "UserPromptSubmit") {
      if (!id) {
        return { action: "suppress", reason: "missing_session", sourceEvent };
      }
      this.sessions.set(this.key(tokenName, id), { startedAtMs: this.nowMs() });
      this.enforceMaxSessions();
      return {
        action: "suppress",
        reason: "state_recorded",
        sourceEvent,
        sessionId: id,
      };
    }

    if (sourceEvent !== "Stop") {
      return { action: "continue", cwd: pinnedCwd };
    }

    if (!id) {
      return { action: "suppress", reason: "missing_session", sourceEvent };
    }

    const key = this.key(tokenName, id);
    const session = this.sessions.get(key);
    this.sessions.delete(key);

    if (this.completionMinSeconds <= 0) {
      return {
        action: "suppress",
        reason: "completion_disabled",
        sourceEvent,
        sessionId: id,
      };
    }

    if (!session) {
      return {
        action: "suppress",
        reason: "missing_start",
        sourceEvent,
        sessionId: id,
      };
    }

    const elapsedSeconds = (this.nowMs() - session.startedAtMs) / 1000;
    if (elapsedSeconds < this.completionMinSeconds) {
      return {
        action: "suppress",
        reason: "below_threshold",
        sourceEvent,
        sessionId: id,
      };
    }

    return { action: "continue", cwd: pinnedCwd };
  }

  sessionCount(): number {
    return this.sessions.size;
  }

  private key(tokenName: string, id: string): string {
    return `${tokenName}:${id}`;
  }

  private resolveCwd(
    tokenName: string,
    id: string | undefined,
    raw: unknown,
  ): string | undefined {
    if (!id) return undefined;
    const key = this.key(tokenName, id);
    const existing = this.cwdBySession.get(key);
    if (existing) return existing.cwd;

    const cwd = isRecord(raw) ? getString(raw.cwd) : undefined;
    if (cwd) {
      this.cwdBySession.set(key, { cwd, startedAtMs: this.nowMs() });
      this.enforceMaxCwdSessions();
    }
    return cwd;
  }

  private prune(): void {
    const now = this.nowMs();
    for (const [key, session] of this.sessions) {
      if (now - session.startedAtMs > this.ttlMs) this.sessions.delete(key);
    }
    for (const [key, pinned] of this.cwdBySession) {
      if (now - pinned.startedAtMs > this.ttlMs) this.cwdBySession.delete(key);
    }
  }

  private enforceMaxSessions(): void {
    this.evictOldest(this.sessions);
  }

  private enforceMaxCwdSessions(): void {
    this.evictOldest(this.cwdBySession);
  }

  private evictOldest(
    entries: Map<string, { startedAtMs: number }>,
  ): void {
    while (entries.size > this.maxSessions) {
      let oldestKey: string | undefined;
      let oldestStartedAt = Number.POSITIVE_INFINITY;
      for (const [key, value] of entries) {
        if (value.startedAtMs < oldestStartedAt) {
          oldestKey = key;
          oldestStartedAt = value.startedAtMs;
        }
      }
      if (!oldestKey) return;
      entries.delete(oldestKey);
    }
  }
}
