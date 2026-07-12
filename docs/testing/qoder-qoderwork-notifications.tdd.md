# Qoder and QoderWork completion notifications — TDD evidence

Date: 2026-07-12 (Asia/Shanghai)

## Source

No `*.plan.md` was supplied. The journeys and acceptance criteria were derived from the request to make Qoder and QoderWork completion events use the existing AgentNotify Bark pipeline.

## User journeys

1. As a Qoder user, I want a completion notification after a meaningful task finishes so I can return to review the result.
2. As a QoderWork user, I want the same behavior with a distinct notification group so parallel products remain distinguishable.
3. As an operator, I want existing audit and safety hooks preserved, notification failures to remain fail-open, and short turns filtered by independent thresholds.
4. As a user receiving several agent notifications, I want Qoder and QoderWork to use distinct brand icons so I can identify the completed agent at a glance.
5. As a user receiving a Qoder or QoderWork completion in Bark, I want the full project path visible without losing the completion summary.

## Task report

| Stage | Result | Evidence |
| --- | --- | --- |
| Hook discovery | Qoder `1.13.3` and QoderWork `0.9.11` both provide Claude-style `UserPromptSubmit` and `Stop` payloads containing `session_id`, `cwd`, and `last_assistant_message`. `Notification(result)` had no observed runtime hits, so it was not used. | Local settings, bundled hook documentation, and existing audit JSONL records. |
| RED | New schema, formatter, policy, adapter, env, and server-flow tests failed for the intended missing implementation. | `pnpm exec vitest run tests/core/incoming-event.test.ts tests/config/env.test.ts tests/formatters/qoder.test.ts tests/server/qoder-session-policy.test.ts tests/server/qoder-app.test.ts tests/examples/qoder-agent-notify.test.ts` → 5 failed tests plus 4 missing implementation suites; checkpoint `c9caada`. |
| GREEN | Both agents became first-class event types, with separate server policies and lightweight fail-open adapters. | The same targeted command passed 72/72 tests; implementation checkpoint `7cf8450`. |
| Regression | Existing OpenCode, Claude Code, and Codex behavior remained green. | `pnpm test`, `pnpm typecheck`, and `pnpm build` all passed. |
| Coverage | All global coverage metrics reached the 80% gate. | `pnpm test:coverage` → statements 82.64%, branches 80.17%, functions 91.00%, lines 82.64%. |
| Live deployment | Both installed adapters reached the real local server and Bark provider. A naturally triggered Qoder turn also reached the new hook without restarting Qoder. | Event log recorded `UserPromptSubmit/state_recorded` followed by `Stop/sent/provider=bark` for Qoder and QoderWork; Qoder also produced a separate host-originated successful pair. |
| Icon RED | Qoder and QoderWork formatter and server-flow assertions required separate jsDelivr icon URLs and failed because provider payloads had no `icon`. | `pnpm exec vitest run tests/formatters/qoder.test.ts tests/server/qoder-app.test.ts` exposed 6 intended failures; checkpoint `15f4d70`. |
| Icon GREEN | The shared Qoder formatter now maps each agent to its own 1024x1024 PNG asset and passes that URL through the provider payload. | The same targeted command passed 13/13 tests; the full 285-test suite, typecheck, and build also passed. |
| Path RED | Formatter, server-flow, and Bark provider assertions required the pinned `cwd` in Bark's `subtitle`, but the field was absent. | `pnpm vitest run tests/formatters/qoder.test.ts tests/server/qoder-app.test.ts tests/providers/bark.test.ts` produced 5 intended failures; checkpoint `f28e215`. |
| Path GREEN | Qoder and QoderWork completion payloads preserve the full pinned `cwd` as an optional subtitle, and Bark serializes it separately from the completion body. | The same targeted command passed 15/15 tests; the full 285-test suite, typecheck, build, and coverage gate also passed; checkpoint `ca3d0fb`. |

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
| 9 | Qoder uses `assets/qoder.png` and QoderWork uses `assets/qoderwork.png`, with distinct jsDelivr URLs preserved through the server provider boundary. | `tests/formatters/qoder.test.ts`, `tests/server/qoder-app.test.ts` | Unit/integration | PASS |
| 10 | Qoder and QoderWork expose the full pinned project path as Bark's subtitle while preserving the completion summary body; missing paths omit the subtitle. | `tests/formatters/qoder.test.ts`, `tests/server/qoder-app.test.ts`, `tests/providers/bark.test.ts` | Unit/integration | PASS |

## Coverage and known gaps

- Coverage gate after icon support: PASS — statements 82.68%, branches 80.23%, functions 91.03%, lines 82.68%. The Qoder formatter reports 100% for statements, branches, functions, and lines.
- Coverage gate after path subtitle support: PASS — statements 82.69%, branches 80.23%, functions 91.03%, lines 82.69%. The Qoder formatter remains at 100% for all four metrics.
- Qoder and QoderWork currently support completion notifications only; `/agent-notify` session/timed/persistent mute commands are not implemented for these two adapters.
- Permission notifications are intentionally out of scope. Only `UserPromptSubmit` and `Stop` are installed to avoid duplicate or noisy notifications.
- The icon URLs use the public `main` branch through jsDelivr. Local code is complete, but a remote push is required before Bark or ntfy can fetch newly added assets from that URL.

## Merge evidence

- RED checkpoint: `c9caada test: add failing Qoder notification coverage`
- GREEN checkpoint: `7cf8450 feat: notify on Qoder task completion`
- Icon RED checkpoint: `15f4d70 test: require distinct Qoder notification icons`
- Icon GREEN checkpoint: `feat: add distinct Qoder notification icons`
- Path RED checkpoint: `f28e215 test: require Qoder project path in Bark subtitle`
- Path GREEN checkpoint: `ca3d0fb fix: show Qoder project path in Bark subtitle`
- Existing uncommitted `src/formatters/claude-code.ts` and `.claude/` state were excluded from both checkpoints.
