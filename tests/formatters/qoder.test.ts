import { describe, expect, it } from "vitest";
import { formatIncomingEvent } from "../../src/formatters/index.js";
import { formatQoderEvent } from "../../src/formatters/qoder.js";

describe.each([
  {
    agent: "qoder" as const,
    group: "Qoder",
    icon:
      "https://cdn.jsdelivr.net/gh/JackThinking/agent-notify@c662ee44e667c9aed186275516e8248b7db1a38a/assets/qoder.png",
  },
  {
    agent: "qoderwork" as const,
    group: "QoderWork",
    icon:
      "https://cdn.jsdelivr.net/gh/JackThinking/agent-notify@23cc972749920a7baeb086563c4283cabad53d0b/assets/qoderwork.png",
  },
])("$group formatter", ({ agent, group, icon }) => {
  it("formats Stop with the final assistant message", () => {
    const formatted = formatQoderEvent({
      agent,
      raw: {
        hook_event_name: "Stop",
        session_id: `${agent}_session_1`,
        cwd: "/Users/example/agent-notify",
        last_assistant_message: `${group} finished the requested task.`,
      },
    });

    expect(formatted).toMatchObject({
      agent,
      kind: "completed",
      sourceEvent: "Stop",
      sessionId: `${agent}_session_1`,
      notification: {
        title: "agent-notify Ready to review",
        subtitle: "/Users/example/agent-notify",
        body: `${group} finished the requested task.`,
        urgency: "time_sensitive",
        group,
        icon,
      },
    });
  });

  it("uses the localized completion fallback", () => {
    const formatted = formatQoderEvent(
      {
        agent,
        raw: {
          hook_event_name: "Stop",
          session_id: `${agent}_session_2`,
        },
      },
      { language: "zh" },
    );

    expect(formatted.notification).toMatchObject({
      title: "待审阅",
      body: "看看结果或下一步",
      group,
      icon,
    });
    expect(formatted.notification.subtitle).toBeUndefined();
  });

  it("dispatches through the shared formatter entry point", () => {
    const formatted = formatIncomingEvent({
      agent,
      raw: {
        hook_event_name: "Stop",
        session_id: `${agent}_session_3`,
        last_assistant_message: "done",
      },
    });

    expect(formatted.notification.group).toBe(group);
  });

  it("uses the configured public base URL for its locally served icon", () => {
    const formatted = formatQoderEvent(
      {
        agent,
        raw: {
          hook_event_name: "Stop",
          session_id: `${agent}_local_icon`,
        },
      },
      { publicBaseUrl: "http://192.168.31.17:8787/" },
    );

    expect(formatted.notification.icon).toBe(
      `http://192.168.31.17:8787/assets/${agent}.png`,
    );
  });
});

describe("Qoder-compatible formatter validation", () => {
  it("rejects unsupported hook events", () => {
    expect(() =>
      formatQoderEvent({
        agent: "qoder",
        raw: {
          hook_event_name: "PostToolUse",
          session_id: "qoder_session_4",
        },
      }),
    ).toThrow("Unsupported Qoder hook event: PostToolUse");
  });

  it("truncates multiline completion bodies", () => {
    const formatted = formatQoderEvent({
      agent: "qoderwork",
      raw: {
        hook_event_name: "Stop",
        session_id: "qoderwork_session_5",
        last_assistant_message:
          "This is a very long completion message\nthat should be shortened before it reaches the Bark notification because the phone display is intentionally compact.",
      },
    });

    expect(formatted.notification.body).not.toContain("\n");
    expect(formatted.notification.body.length).toBeLessThanOrEqual(80);
    expect(formatted.notification.body.endsWith("...")).toBe(true);
  });

  it("uses the generic message field when the final assistant message is absent", () => {
    const formatted = formatQoderEvent({
      agent: "qoder",
      raw: {
        hook_event_name: "Stop",
        session_id: "qoder_message_fallback",
        message: "Qoder finished",
      },
    });

    expect(formatted.notification.body).toBe("Qoder finished");
  });

  it("uses the English fallback body when no message is available", () => {
    const formatted = formatQoderEvent({
      agent: "qoderwork",
      raw: {
        hook_event_name: "Stop",
        session_id: "qoderwork_english_fallback",
      },
    });

    expect(formatted.notification.body).toBe("Review results or next steps");
  });

  it("rejects malformed payloads and non-Qoder agents", () => {
    expect(() =>
      formatQoderEvent({ agent: "qoder", raw: null }),
    ).toThrow("Qoder raw payload must be an object");
    expect(() =>
      formatQoderEvent({ agent: "qoder", raw: {} }),
    ).toThrow("Qoder raw payload is missing hook_event_name");
    expect(() =>
      formatQoderEvent({
        agent: "codex",
        raw: { hook_event_name: "Stop" },
      }),
    ).toThrow("Unsupported Qoder agent: codex");
  });
});
