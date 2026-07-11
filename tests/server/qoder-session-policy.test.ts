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
  },
);
