# Qoder and QoderWork completion notifications — TDD evidence

Date: 2026-07-12 (Asia/Shanghai)

## Source

No `*.plan.md` was supplied. The journeys and acceptance criteria were derived from the request to make Qoder and QoderWork completion events use the existing AgentNotify Bark pipeline.

## User journeys

1. As a Qoder user, I want a completion notification after a meaningful task finishes so I can return to review the result.
2. As a QoderWork user, I want the same behavior with a distinct notification group so parallel products remain distinguishable.
3. As an operator, I want existing audit and safety hooks preserved, notification failures to remain fail-open, and short turns filtered by independent thresholds.

## Task report

| Stage | Result | Evidence |
| --- | --- | --- |
| Hook discovery | Qoder `1.13.3` and QoderWork `0.9.11` both provide Claude-style `UserPromptSubmit` and `Stop` payloads containing `session_id`, `cwd`, and `last_assistant_message`. `Notification(result)` had no observed runtime hits, so it was not used. | Local settings, bundled hook documentation, and existing audit JSONL records. |
| RED | New schema, formatter, policy, adapter, env, and server-flow tests failed for the intended missing implementation. | `pnpm exec vitest run tests/core/incoming-event.test.ts tests/config/env.test.ts tests/formatters/qoder.test.ts tests/server/qoder-session-policy.test.ts tests/server/qoder-app.test.ts tests/examples/qoder-agent-notify.test.ts` → 5 failed tests plus 4 missing implementation suites; checkpoint `c9caada`. |
| GREEN | Both agents became first-class event types, with separate server policies and lightweight fail-open adapters. | The same targeted command passed 72/72 tests; implementation checkpoint `7cf8450`. |
| Regression | Existing OpenCode, Claude Code, and Codex behavior remained green. | `pnpm test`, `pnpm typecheck`, and `pnpm build` all passed. |
| Coverage | All global coverage metrics reached the 80% gate. | `pnpm test:coverage` → statements 82.64%, branches 80.17%, functions 91.00%, lines 82.64%. |
| Live deployment | Both installed adapters reached the real local server and Bark provider. A naturally triggered Qoder turn also reached the new hook without restarting Qoder. | Event log recorded `UserPromptSubmit/state_recorded` followed by `Stop/sent/provider=bark` for Qoder and QoderWork; Qoder also produced a separate host-originated successful pair. |

## Test specification

| # | What is guaranteed | Test file or command | Type | Result |
| --- | --- | --- | --- | --- |
| 1 | The API accepts `qoder` and `qoderwork` raw envelopes. | `tests/core/incoming-event.test.ts` | Unit | PASS |
| 2 | A Qoder-compatible `Stop` becomes a localized, project-prefixed completion notification with the correct product group and truncated final message. | `tests/formatters/qoder.test.ts` | Unit | PASS |
| 3 | `UserPromptSubmit` records start state; `Stop` enforces independent thresholds, pinned cwd, TTL, capacity, and disabled-completion behavior. | `tests/server/qoder-session-policy.test.ts` | Unit | PASS |
| 4 | Adapters forward only `UserPromptSubmit` and eligible `Stop`, skip `stop_hook_active=true`, send the correct agent envelope, validate config, and fail open on HTTP/network errors. | `tests/examples/qoder-agent-notify.test.ts` | Unit/integration boundary | PASS |
| 5 | The server records the start event and sends the final Qoder or QoderWork provider payload after the threshold. | `tests/server/qoder-app.test.ts` | Integration | PASS |
| 6 | Both completion thresholds are parsed, documented, validated, and passed through Docker. | `tests/config/env.test.ts` | Unit/config integration | PASS |
| 7 | Existing supported agents are not regressed. | `pnpm test` | Regression | PASS |
| 8 | The deployed adapters and real Bark provider accept both product flows. | Local adapter execution plus `data/events.jsonl` safe summaries | End-to-end | PASS |

## Coverage and known gaps

- Coverage gate: PASS — statements 82.64%, branches 80.17%, functions 91.00%, lines 82.64%.
- Qoder and QoderWork currently support completion notifications only; `/agent-notify` session/timed/persistent mute commands are not implemented for these two adapters.
- Permission notifications are intentionally out of scope. Only `UserPromptSubmit` and `Stop` are installed to avoid duplicate or noisy notifications.

## Merge evidence

- RED checkpoint: `c9caada test: add failing Qoder notification coverage`
- GREEN checkpoint: `7cf8450 feat: notify on Qoder task completion`
- Existing uncommitted `src/formatters/claude-code.ts` and `.claude/` state were excluded from both checkpoints.
