import { describe, expect, it, vi } from "vitest";

const qoder = await import("../../examples/qoder/qoder-agent-notify.mjs");
const qoderwork = await import(
  "../../examples/qoderwork/qoderwork-agent-notify.mjs"
);

describe.each([
  { name: "Qoder", agent: "qoder", adapter: qoder },
  { name: "QoderWork", agent: "qoderwork", adapter: qoderwork },
])("$name hook adapter", ({ agent, adapter }) => {
  it("forwards only the completion state events used by the installed hooks", () => {
    expect(
      adapter.shouldForwardEvent({ hook_event_name: "UserPromptSubmit" }),
    ).toBe(true);
    expect(adapter.shouldForwardEvent({ hook_event_name: "Stop" })).toBe(true);
    expect(
      adapter.shouldForwardEvent({
        hook_event_name: "Stop",
        stop_hook_active: true,
      }),
    ).toBe(false);
    expect(adapter.shouldForwardEvent({ hook_event_name: "PostToolUse" })).toBe(
      false,
    );
    expect(adapter.shouldForwardEvent({})).toBe(false);
  });

  it("parses the local adapter config", () => {
    expect(
      adapter.parseConfig({
        serverUrl: "http://127.0.0.1:8787",
        token: "secret",
      }),
    ).toEqual({
      serverUrl: "http://127.0.0.1:8787",
      token: "secret",
      timeoutMs: 2_000,
      debugLogPath: undefined,
    });
  });

  it("rejects malformed adapter config", () => {
    expect(() => adapter.parseConfig(null)).toThrow(
      "agent-notify config must be an object",
    );
    expect(() => adapter.parseConfig({})).toThrow(
      "agent-notify config requires serverUrl",
    );
    expect(() =>
      adapter.parseConfig({
        serverUrl: "http://127.0.0.1:8787",
        token: "secret",
        timeoutMs: -1,
      }),
    ).toThrow("timeoutMs must be a non-negative number");
    expect(() =>
      adapter.parseConfig({
        serverUrl: "http://127.0.0.1:8787",
        token: "secret",
        debugLogPath: "",
      }),
    ).toThrow("debugLogPath must be a non-empty string");
  });

  it("uses explicit timeout and debug log settings", () => {
    expect(
      adapter.parseConfig({
        serverUrl: "http://127.0.0.1:8787",
        token: "secret",
        timeoutMs: 5_000,
        debugLogPath: "/tmp/agent-notify-debug.jsonl",
      }),
    ).toEqual({
      serverUrl: "http://127.0.0.1:8787",
      token: "secret",
      timeoutMs: 5_000,
      debugLogPath: "/tmp/agent-notify-debug.jsonl",
    });
  });

  it("posts the product-specific event envelope", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    const raw = {
      hook_event_name: "Stop",
      session_id: `${agent}_session_1`,
      last_assistant_message: "done",
    };

    await expect(
      adapter.sendEvent(
        "http://127.0.0.1:8787/",
        "secret",
        2_000,
        raw,
        fetchMock,
      ),
    ).resolves.toBe(true);

    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:8787/events",
      expect.objectContaining({
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: "Bearer secret",
        },
        body: JSON.stringify({ agent, raw }),
      }),
    );
  });

  it("fails open when the server rejects an event", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 503 }));

    await expect(
      adapter.sendEvent(
        "http://127.0.0.1:8787",
        "secret",
        2_000,
        { hook_event_name: "Stop" },
        fetchMock,
      ),
    ).resolves.toBe(false);
  });

  it("fails open on network errors", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error("offline"));

    await expect(
      adapter.sendEvent(
        "http://127.0.0.1:8787",
        "secret",
        2_000,
        { hook_event_name: "Stop" },
        fetchMock,
      ),
    ).resolves.toBe(false);
  });

  it("does not call the server for unsupported events", async () => {
    const fetchMock = vi.fn();

    await expect(
      adapter.handleEvent(
        {
          serverUrl: "http://127.0.0.1:8787",
          token: "secret",
          timeoutMs: 2_000,
        },
        { hook_event_name: "PostToolUse" },
        fetchMock,
      ),
    ).resolves.toEqual({ forwarded: false, sent: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
