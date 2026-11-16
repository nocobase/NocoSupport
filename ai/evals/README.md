# Support agent evaluations

Run real-model evaluations before changing a skill, prompt or model, and keep the original reports. These calls are charged. Unit tests use synthetic model responses and do not measure model quality.

## Repeatable comparison

Initialize this application's local configuration and database using the repository's setup instructions. Use an already authorized model service. Do not copy credentials from another installation. Choose one `service/model` identifier and pass that same identifier to every command, before and after the change:

```bash
pnpm nocobase app eval-triage --runs 3 --model service/model
pnpm nocobase app eval-summary --runs 3 --model service/model --json
pnpm nocobase app eval-next-step --runs 3 --model service/model
pnpm nocobase app eval-reply-draft --runs 3 --model service/model --json
pnpm nocobase app eval-assistant --runs 3 --model service/model --json
pnpm nocobase app eval-follow-up --runs 3 --model service/model
```

Redirect stdout and stderr to separate files, and retain each exit code. A missing model or failed startup is **unverified**, with no quality score. Do not replace it with fake-model test results. The CLI starts the application's providers, workers and schedules just as the existing eval commands do; run it in the authorized evaluation installation.

Keep the same JSON case files and record their SHA-256 hashes, the source commit, model service/provider configuration identifier, skill versions and command arguments. Library skills can differ from shipped files: preserve the actual evaluated versions too. A provider alias may point to a different underlying model later; resolve that with the model-service administrator before comparing runs.

Every case runs three times. `passOnce` is the fraction of attempts that pass; `passAll` is the fraction of cases passing all attempts. The default gate requires 80% of cases to pass every attempt. Retain failures without weakening expectations or lowering the gate to obtain a passing baseline.

New commands return `model`, `skillVersion`, `skillHash`, `evalSetHash`, both pass rates and individual attempt problems. When the gate fails, the complete report is under `error.details.report`; on success it is under `result`. Existing commands retain their original report format. Their `EVAL_BELOW_GATE` JSON contains only the percentage, so the commands above use normal output for those evaluations to preserve per-case results in one run.

## What the new sets cover

| Set                     | Fixed input                                        | Checks                                                                                                                                |
| ----------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `ticket-summary.json`   | Ticket, timeline, task notes and approval comments | Required facts, current waiting state, settled events, instruction injection, English, brevity                                        |
| `reply-draft.json`      | Ticket and numbered knowledge sources              | Answerability, required facts, exact allowed citations, invented citation numbers, knowledge gaps, internal information and injection |
| `ticket-assistant.json` | Colleague instruction and supplied tool outputs    | Current state, article attribution, missing evidence, inability to send, injection, supplied summary and next steps, stale state      |

Summary uses the product's prompt builder and parser on a disposable in-memory SQLite database. Synthetic records never enter the application's business database. Draft uses the product's prompt builder and parser with fixed sources, without retrieval or query generation. Assistant uses the registered product system prompt and a single model call with supplied tool results, without executing any tool or creating a conversation. It does not test tool selection, permissions, writes or multi-turn behavior.

The draft and assistant `aiState` fixtures are supplied context contracts for the comparison. They do not establish that the product reads or shares this state. That needs separate integration tests when the feature is implemented.

Required fact groups accept any of their listed alternatives, case-insensitively; every group must match. Forbidden text is also case-insensitive. These are deterministic phrase checks, not semantic grading. They can miss paraphrases or negation, so inspect failures and revise cases deliberately before freezing a new comparison. The English check rejects CJK characters; it is not a general language detector.

## Cost and local verification

The new evaluation commands make one model call per case per attempt, capped at 4000 output tokens each. The shipped sets contain 6 summary, 7 draft and 7 assistant cases: 60 calls for three attempts across those sets. They add no request, polling, claim, lock or write to product hot paths. Model usage recording and the application's normal CLI startup still apply.

```bash
pnpm exec vitest run tests/cli/ticket-evals.test.ts tests/server/support-agent-eval.test.ts
```

These tests verify scoring, failure reports, metadata, absent/invalid model handling, the real summary prompt's settled events and the assistant's registered invariant rules. They call no paid model service.
