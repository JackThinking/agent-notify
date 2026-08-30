import { describe, expect, it, vi } from "vitest";
import { createApp } from "../../src/server/app.js";
import { QoderSessionPolicy } from "../../src/server/qoder-session-policy.js";
import type { NotificationProvider } from "../../src/providers/types.js";

function provider(): NotificationProvider {
  return {
    name: "mock",
    send: vi.fn().mockResolvedValue({ ok: true, status: 200 }),
  };
}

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
])("$group server flow", ({ agent, group, icon }) => {
  it("records the prompt and sends the completed Stop notification", async () => {
    let nowMs = 1_000;
    const mockProvider = provider();
    const policy = new QoderSessionPolicy({
      agent,
      completionMinSeconds: 10,
      nowMs: () => nowMs,
    });
    const app = createApp({
      tokens: [{ name: "macbook", value: "secret" }],
      provider: mockProvider,
      logPath: `./data/${agent}-test.jsonl`,
      logRaw: false,
      language: "en",
      claudeCompletionMinSeconds: 0,
      grokBuildCompletionMinSeconds: 0,
      codexCompletionMinSeconds: 0,
      opencodeCompletionMinSeconds: 0,
      qoderCompletionMinSeconds: 10,
      qoderSessionPolicy:
        agent === "qoder" ? policy : undefined,
      qoderworkCompletionMinSeconds: 10,
      qoderworkSessionPolicy:
        agent === "qoderwork" ? policy : undefined,
      cooldownSeconds: 0,
    });
    const headers = {
      "content-type": "application/json",
      authorization: "Bearer secret",
    };

    const promptResponse = await app.request("/events", {
      method: "POST",
      headers,
      body: JSON.stringify({
        agent,
        raw: {
          hook_event_name: "UserPromptSubmit",
          session_id: `${agent}_flow_1`,
          cwd: "/Users/example/agent-notify",
        },
      }),
    });

    expect(await promptResponse.json()).toEqual({ ok: true, notified: false });
    expect(mockProvider.send).not.toHaveBeenCalled();

    nowMs += 11_000;
    const stopResponse = await app.request("/events", {
      method: "POST",
      headers,
      body: JSON.stringify({
        agent,
        raw: {
          hook_event_name: "Stop",
          session_id: `${agent}_flow_1`,
          last_assistant_message: `${group} completed the task.`,
        },
      }),
    });

    expect(stopResponse.status).toBe(200);
    expect(await stopResponse.json()).toMatchObject({ ok: true });
    expect(mockProvider.send).toHaveBeenCalledWith({
      title: "agent-notify Ready to review",
      subtitle: "/Users/example/agent-notify",
      body: `${group} completed the task.`,
      urgency: "time_sensitive",
      group,
      icon,
    });
  });
});
