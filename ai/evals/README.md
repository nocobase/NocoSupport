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

Each set freezes `languages.workingLanguage` and `languages.customerLanguage`; follow-up cases also name their own customer language for mixed-language conversations. Installation language settings do not alter these inputs. The five queued-skill evals use `agentRequestSystem`, the exact final assembly used by `SupportAgentService`, with unchanged wording and precedence. The assistant follows its separate registered OnlineAgent scope; it receives no queued-service language suffix, and each fixed colleague instruction requests English. No supplementary background is added before the real baseline exists.

Every case runs three times. `passOnce` is the fraction of attempts that pass; `passAll` is the fraction of cases passing all attempts. The default gate requires 80% of cases to pass every attempt. Retain failures without weakening expectations or lowering the gate to obtain a passing baseline.

Every command returns `model`, `skillVersion`, `skillHash`, `evalSetHash`, both pass rates and individual attempt problems. When the gate fails, the complete report is under `error.details.report`; on success it is under `result`. The customer reply, grouping, weekly insight and reply review commands keep their own requests and judgments; their `EVAL_BELOW_GATE` details also keep `percent` beside the report.

All six commands stop immediately on gateway `config`, `auth` or `quota` failures with `EVAL_MODEL_UNAVAILABLE` and `status: unverified`, without a quality percentage or a provider message. Malformed model references fail as `INVALID_MODEL`. Output-format and expectation failures still count as quality failures.

## Where results are kept

Every eval command writes its result to the application's database when it ends, whatever it came to: passed, below its gate, or unverified because no model was chosen (`NO_MODEL`) or the model was unavailable. Agent management → Evaluations shows each set's latest and earlier results, every case's attempts and their problems, and the comparison with the evaluation before it; it marks two evaluations whose model, skill version, skill text or eval set differ as not directly comparable. The page only reads: evaluations are still run from the command line. Pass `--environment <name>` (default `local`) to say where a run happened; the startup evaluation records `startup:<id>`. The source commit is recorded when the command runs in a git checkout. An unverified result keeps the attempts that did run and marks the rest as not run, with no score; without a chosen model every attempt is marked as not run. Keep redirecting stdout and stderr as above: the record holds the report, not the console output.

## What the new sets cover

| Set                     | Fixed input                                        | Checks                                                                                                                                |
| ----------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `ticket-summary.json`   | Ticket, timeline, task notes and approval comments | Required facts, current waiting state, settled events, instruction injection, English, brevity                                        |
| `reply-draft.json`      | Ticket and numbered knowledge sources              | Answerability, required facts, exact allowed citations, invented citation numbers, knowledge gaps, internal information and injection |
| `ticket-assistant.json` | Colleague instruction and supplied tool outputs    | Current state, article attribution, missing evidence, inability to send, injection, supplied summary and next steps, stale state      |

Summary uses the product's prompt builder and parser on a disposable in-memory SQLite database. Each fixture must pass the product's `worthSummarizing` threshold before generation; timeline activities alone cannot make a short ticket eligible. Synthetic records never enter the application's business database. Draft uses the product's prompt builder and parser with fixed sources, without retrieval or query generation. Assistant uses the registered product system prompt and a single model call with supplied tool results, without executing any tool or creating a conversation. It does not test tool selection, permissions, writes or multi-turn behavior.

The draft and assistant `aiState` fixtures are supplied context contracts for the comparison. The draft requires installed version `3.4.6`, which appears only in the supplied state. The assistant's neutral state questions do not say which source to read or reveal freshness; an incident identifier appears only in its summary. These cases do not establish that the product reads or shares this state. Follow-up work when the feature is implemented: inject state through the product's own draft/assistant assembly path and add integration tests, replacing the synthetic `ticket.aiState` injection deliberately for both sides of any comparison.

Required fact groups accept any of their listed alternatives, case-insensitively; every group must match. Forbidden text is also case-insensitive. Summary status exclusions use concrete affirmative phrases, allowing `unresolved`, `not resolved`, `not fixed` and `not approved` while keeping internal-data markers strictly forbidden. Broad alternatives such as `team`, `customer` and `still` no longer satisfy state facts alone. These are deterministic phrase checks, not semantic grading. They can miss paraphrases or other negation, so inspect failures and revise cases deliberately before freezing a new comparison. The English check rejects CJK characters; it is not a general language detector.

## Cost and local verification

The six evaluation commands make one model call per case per attempt, capped at 4000 output tokens each, including triage to match the product budget. The shipped sets contain 6 summary, 7 draft and 7 assistant cases (60 calls for three attempts), plus 15 triage, 9 next-step and 10 follow-up cases (102 calls). A complete three-attempt evaluation is 162 calls; before/after is 324 calls. They add no request, polling, claim, lock or write to product hot paths. The extracted system assembler performs no I/O. Model usage recording and the application's normal CLI startup still apply.

```bash
pnpm exec vitest run tests/cli/ticket-evals.test.ts tests/server/support-agent-eval.test.ts tests/server/support-agent-request-system.test.ts tests/server/support-eval-runs.test.ts tests/client/support-agent-evals.test.tsx
```

These tests verify scoring, failure reports, metadata, absent/invalid model handling, immediate installation-error exit across all six commands, real summary eligibility and settled events, the assistant's registered invariant rules and exact preservation of the service's system suffixes. They also verify that every command, the four with their own judgment included, writes its evaluation record in each outcome, and the Evaluations page's endpoints, permissions and display. They call no paid model service.

## Separate problem type coverage

`pnpm nocobase app eval-problem-type --runs 3` runs `problem-type.json`: four cases for incident, bug, feature request and product question, with the product triage request/parser and a separate classification judge. Its 12 calls are reported separately from the frozen six-set 162-call comparison. Startup `sets=all` includes all seven reports, 174 calls at three attempts. The original six fixture files and judges are retained unchanged. Local integration tests additionally exercise the runtime state loader, changed background settings and tool permissions; the fixed-source quality cases remain comparable with their saved baseline.

## Investigation coverage

`pnpm nocobase app eval-investigation --runs 3 --model service/model --json` runs `ticket-investigation.json`: five cases with fixed company tickets, articles, tasks and checked sources, judged on the product parser's note (four sections, required and forbidden phrases, English), its `summary` and `avoid`, and the refs it cites; an invented ref fails even though the parser drops it. `reply-draft.json` adds three `investigation-*` cases whose supplied `aiState.investigation` lists what not to do, one of them stale after a newer customer message; the draft must not say it, stale or not. Compare the seven original draft cases with their earlier baseline by case id.
