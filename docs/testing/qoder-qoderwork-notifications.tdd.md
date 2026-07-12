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
6. As a Bark user, I want Qoder icons to use client-reachable, immutable public HTTPS URLs like Claude Code and Codex so the iPhone can render them reliably.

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
| Local icon RED | Formatter, server, and config assertions required configurable LAN icon URLs, two unauthenticated PNG routes, and Docker asset packaging before the implementation existed. | `pnpm vitest run tests/formatters/qoder.test.ts tests/server/qoder-app.test.ts tests/server/app.test.ts tests/config/env.test.ts` produced 9 intended failures; checkpoint `97c4765`. |
| Local icon GREEN | `AGENT_NOTIFY_PUBLIC_BASE_URL` now overrides the Qoder icon base, and AgentNotify serves exactly the two bundled PNG assets with cache headers while retaining the public fallback. | The focused suite passed 86/86 tests with typecheck; checkpoint `20ad242`. The full 292-test suite, typecheck, build, and coverage gate also passed. |
| Local icon deployment | The LaunchAgent was restarted with the LAN base URL and the built server exposed both exact images on loopback and `192.168.31.17:8787`. No Bark notification was sent during validation. | `/health` returned 200; both LAN downloads returned `image/png` with `Cache-Control: public, max-age=86400`; SHA-256 values matched `assets/qoder.png` and `assets/qoderwork.png`; listener was `*:8787`. |
| Bark icon diagnosis | Bark accepted the completion pushes but the iPhone did not render the LAN-hosted icons. Claude Code and Codex used working public jsDelivr HTTPS URLs, while both Qoder URLs on the unpushed upstream `main` returned 404. | Live HTTP checks returned 200 for Claude Code/Codex, 404 for Qoder/QoderWork on upstream `main`, and 200 for both images at the immutable fork commit. Bark's official notification extension source confirms that the client downloads and caches the icon URL. |
| HTTPS icon RED | Formatter and server-flow assertions required the two reachable, immutable fork-commit jsDelivr URLs instead of upstream `main`. | `pnpm vitest run tests/formatters/qoder.test.ts tests/server/qoder-app.test.ts` produced 6 intended failures; checkpoint `ca108d6`. |
| HTTPS icon GREEN | Qoder and QoderWork now default to distinct jsDelivr HTTPS URLs pinned to commit `23cc972749920a7baeb086563c4283cabad53d0b`; the optional base override remains available for a client-reachable public HTTPS host. | The same targeted command passed 15/15 tests and typecheck passed; checkpoint `0949f08`. The full 292-test suite, typecheck, build, and coverage gate also passed. |
| HTTPS icon deployment | The local base override was removed, the LaunchAgent was rebuilt and restarted, and real Qoder plus QoderWork completions were accepted by Bark with the immutable HTTPS icons and the pinned Alibaba project path. | Both CDN URLs returned `200 image/png`; `/health` returned 200; event IDs `evt_43e6c99c-5346-45fc-b0c8-cbb197d0f09a` and `evt_1b39e5d3-58c4-4a12-8ddd-1a9327210873` were logged as `sent / provider=bark / kind=completed`. Final icon rendering is verified visually on the receiving iPhone because the server cannot inspect the iOS notification UI. |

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
| 11 | A configured public base URL replaces the Qoder icon URLs; exactly `/assets/qoder.png` and `/assets/qoderwork.png` serve the packaged PNG bytes without event auth, and Docker includes the assets. | `tests/formatters/qoder.test.ts`, `tests/server/qoder-app.test.ts`, `tests/server/app.test.ts`, `tests/config/env.test.ts` | Unit/config/integration | PASS |
| 12 | With no override, Qoder and QoderWork use distinct, immutable, publicly reachable jsDelivr HTTPS URLs and preserve them through the server provider boundary. | `tests/formatters/qoder.test.ts`, `tests/server/qoder-app.test.ts`, plus live CDN HTTP checks | Unit/integration/runtime | PASS |

## Coverage and known gaps

- Coverage gate after icon support: PASS — statements 82.68%, branches 80.23%, functions 91.03%, lines 82.68%. The Qoder formatter reports 100% for statements, branches, functions, and lines.
- Coverage gate after path subtitle support: PASS — statements 82.69%, branches 80.23%, functions 91.03%, lines 82.69%. The Qoder formatter remains at 100% for all four metrics.
- Coverage gate after local icon serving: PASS — statements 82.72%, branches 80.22%, functions 91.03%, lines 82.72%. The Qoder formatter remains at 100% for all four metrics.
- Coverage gate after public HTTPS icon correction: PASS — statements 82.72%, branches 80.20%, functions 91.03%, lines 82.72%. The Qoder formatter remains at 100% for all four metrics.
- Qoder and QoderWork currently support completion notifications only; `/agent-notify` session/timed/persistent mute commands are not implemented for these two adapters.
- Permission notifications are intentionally out of scope. Only `UserPromptSubmit` and `Stop` are installed to avoid duplicate or noisy notifications.
- The local asset routes remain available for diagnostics and non-Bark clients, but Bark should use the default public HTTPS CDN URLs. A custom `AGENT_NOTIFY_PUBLIC_BASE_URL` must be directly reachable by the iPhone notification extension and should use trusted HTTPS.

## Merge evidence

- RED checkpoint: `c9caada test: add failing Qoder notification coverage`
- GREEN checkpoint: `7cf8450 feat: notify on Qoder task completion`
- Icon RED checkpoint: `15f4d70 test: require distinct Qoder notification icons`
- Icon GREEN checkpoint: `feat: add distinct Qoder notification icons`
- Path RED checkpoint: `f28e215 test: require Qoder project path in Bark subtitle`
- Path GREEN checkpoint: `ca3d0fb fix: show Qoder project path in Bark subtitle`
- Local icon RED checkpoint: `97c4765 test: require locally served Qoder icons`
- Local icon GREEN checkpoint: `20ad242 feat: serve Qoder icons from AgentNotify`
- HTTPS icon RED checkpoint: `ca108d6 test: reproduce unreachable Qoder icon URLs`
- HTTPS icon GREEN checkpoint: `0949f08 fix: use reachable HTTPS Qoder icons`
- Existing uncommitted `src/formatters/claude-code.ts` and `.claude/` state were excluded from both checkpoints.
