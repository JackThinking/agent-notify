import { describe, expect, it } from "vitest";
import { QoderSessionPolicy } from "../../src/server/qoder-session-policy.js";

describe.each(["qoder", "qoderwork"] as const)(
  "%s completion session policy",
  (agent) => {
    it("records UserPromptSubmit and allows Stop after the threshold", () => {
      let nowMs = 1_000;
      const policy = new QoderSessionPolicy({
        agent,
        completionMinSeconds: 10,
        nowMs: () => nowMs,
      });

      expect(
        policy.apply(
          {
            agent,
            raw: {
              hook_event_name: "UserPromptSubmit",
              session_id: `${agent}_long`,
              cwd: "/Users/example/original-project",
            },
          },
          "macbook",
        ),
      ).toMatchObject({
        action: "suppress",
        reason: "state_recorded",
      });

      nowMs += 11_000;

      expect(
        policy.apply(
          {
            agent,
            raw: {
              hook_event_name: "Stop",
              session_id: `${agent}_long`,
              cwd: "/tmp/drifted-project",
            },
          },
          "macbook",
        ),
      ).toEqual({
        action: "continue",
        cwd: "/Users/example/original-project",
      });
    });

    it("suppresses Stop below the threshold", () => {
      let nowMs = 1_000;
      const policy = new QoderSessionPolicy({
        agent,
        completionMinSeconds: 10,
        nowMs: () => nowMs,
      });

      policy.apply(
        {
          agent,
          raw: {
            hook_event_name: "UserPromptSubmit",
            session_id: `${agent}_short`,
          },
        },
        "macbook",
      );
      nowMs += 9_000;

      expect(
        policy.apply(
          {
            agent,
            raw: {
              hook_event_name: "Stop",
              session_id: `${agent}_short`,
            },
          },
          "macbook",
        ),
      ).toMatchObject({
        action: "suppress",
        reason: "below_threshold",
      });
    });

    it("suppresses Stop when its start event was not observed", () => {
      const policy = new QoderSessionPolicy({
        agent,
        completionMinSeconds: 10,
      });

      expect(
        policy.apply(
          {
            agent,
            raw: {
              hook_event_name: "Stop",
              session_id: `${agent}_missing`,
            },
          },
          "macbook",
        ),
      ).toMatchObject({
        action: "suppress",
        reason: "missing_start",
      });
    });

    it("suppresses missing session ids and disabled completion", () => {
      const policy = new QoderSessionPolicy({
        agent,
        completionMinSeconds: 0,
      });

      expect(
        policy.apply(
          { agent, raw: { hook_event_name: "UserPromptSubmit" } },
          "macbook",
        ),
      ).toMatchObject({ reason: "missing_session" });
      expect(
        policy.apply(
          { agent, raw: { hook_event_name: "Stop" } },
          "macbook",
        ),
      ).toMatchObject({ reason: "missing_session" });

      policy.apply(
        {
          agent,
          raw: {
            hook_event_name: "UserPromptSubmit",
            session_id: `${agent}_disabled`,
          },
        },
        "macbook",
      );
      expect(
        policy.apply(
          {
            agent,
            raw: {
              hook_event_name: "Stop",
              session_id: `${agent}_disabled`,
            },
          },
          "macbook",
        ),
      ).toMatchObject({ reason: "completion_disabled" });
    });

    it("ignores other agents and unsupported lifecycle events", () => {
      const policy = new QoderSessionPolicy({
        agent,
        completionMinSeconds: 10,
      });
      const otherAgent = agent === "qoder" ? "qoderwork" : "qoder";

      expect(
        policy.apply(
          {
            agent: otherAgent,
            raw: { hook_event_name: "UserPromptSubmit", session_id: "other" },
          },
          "macbook",
        ),
      ).toEqual({ action: "continue" });
      expect(
        policy.apply(
          {
            agent,
            raw: { hook_event_name: "PostToolUse", session_id: "same" },
          },
          "macbook",
        ),
      ).toEqual({ action: "continue", cwd: undefined });
    });

    it("expires stale sessions and evicts the oldest session at capacity", () => {
      let nowMs = 1_000;
      const policy = new QoderSessionPolicy({
        agent,
        completionMinSeconds: 10,
        ttlMs: 100,
        maxSessions: 1,
        nowMs: () => nowMs,
      });

      policy.apply(
        {
          agent,
          raw: {
            hook_event_name: "UserPromptSubmit",
            session_id: `${agent}_oldest`,
          },
        },
        "macbook",
      );
      nowMs += 1;
      policy.apply(
        {
          agent,
          raw: {
            hook_event_name: "UserPromptSubmit",
            session_id: `${agent}_newest`,
          },
        },
        "macbook",
      );
      expect(policy.sessionCount()).toBe(1);
      expect(
        policy.apply(
          {
            agent,
            raw: {
              hook_event_name: "Stop",
              session_id: `${agent}_oldest`,
            },
          },
          "macbook",
        ),
      ).toMatchObject({ reason: "missing_start" });

      nowMs += 101;
      expect(
        policy.apply(
          {
            agent,
            raw: {
              hook_event_name: "Stop",
              session_id: `${agent}_newest`,
            },
          },
          "macbook",
        ),
      ).toMatchObject({ reason: "missing_start" });
    });
  },
);
