// QoderWork hook adapter: forwards completion lifecycle events to AgentNotify.
// Configure QoderWork UserPromptSubmit and Stop command hooks to run this file.
// Required config: ~/.config/agent-notify/qoderwork.json.

import { appendFileSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const AGENT = "qoderwork";
const CONFIG_FILE = "qoderwork.json";
const FORWARDED_EVENTS = new Set(["UserPromptSubmit", "Stop"]);

function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getString(raw, key) {
  if (!isRecord(raw)) return undefined;
  const value = raw[key];
  return typeof value === "string" && value.trim() ? value : undefined;
}

export function shouldForwardEvent(raw) {
  const hookEventName = getString(raw, "hook_event_name");
  if (hookEventName === "Stop" && isRecord(raw) && raw.stop_hook_active === true) {
    return false;
  }
  return typeof hookEventName === "string" && FORWARDED_EVENTS.has(hookEventName);
}

function writeDebugLog(config, raw, result) {
  if (!config.debugLogPath) return;
  try {
    appendFileSync(
      config.debugLogPath,
      `${JSON.stringify({
        ts: new Date().toISOString(),
        agent: AGENT,
        hookEventName: getString(raw, "hook_event_name") ?? "unknown",
        sessionId: getString(raw, "session_id"),
        ...result,
      })}\n`,
    );
  } catch {
    // Debug logging must never block QoderWork.
  }
}

export async function sendEvent(
  serverUrl,
  token,
  timeoutMs,
  raw,
  fetchImpl = fetch,
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(`${serverUrl.replace(/\/$/, "")}/events`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ agent: AGENT, raw }),
      signal: controller.signal,
    });
    return response.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

function readRequiredString(raw, key) {
  const value = raw[key];
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`agent-notify config requires ${key}`);
  }
  return value;
}

function readOptionalNumber(raw, key) {
  const value = raw[key];
  if (value === undefined) return undefined;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new Error(`agent-notify config ${key} must be a non-negative number`);
  }
  return value;
}

function readOptionalString(raw, key) {
  const value = raw[key];
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`agent-notify config ${key} must be a non-empty string`);
  }
  return value;
}

export function parseConfig(raw) {
  if (!isRecord(raw)) throw new Error("agent-notify config must be an object");
  return {
    serverUrl: readRequiredString(raw, "serverUrl"),
    token: readRequiredString(raw, "token"),
    timeoutMs: readOptionalNumber(raw, "timeoutMs") ?? 2_000,
    debugLogPath: readOptionalString(raw, "debugLogPath"),
  };
}

export async function handleEvent(config, raw, fetchImpl = fetch) {
  const forwarded = shouldForwardEvent(raw);
  if (!forwarded) return { forwarded: false, sent: false };
  const sent = await sendEvent(
    config.serverUrl,
    config.token,
    config.timeoutMs,
    raw,
    fetchImpl,
  );
  return { forwarded: true, sent };
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function main() {
  let config;
  try {
    const path = join(homedir(), ".config", "agent-notify", CONFIG_FILE);
    config = parseConfig(JSON.parse(readFileSync(path, "utf8")));
  } catch {
    return;
  }

  let raw;
  try {
    raw = JSON.parse(await readStdin());
  } catch {
    return;
  }

  const result = await handleEvent(config, raw);
  writeDebugLog(config, raw, result);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main();
}
