# Support agent evaluations

Run real-model evaluations before changing a skill, prompt or model, and keep the original reports. These calls are charged. Unit tests use synthetic model responses and do not measure model quality.

## Repeatable comparison

Initialize this application's local configuration and database using the repository's setup instructions. Use an already authorized model service. Do not copy credentials from another installation. Choose one `service/model` identifier and pass that same identifier to every command, before and after the change:

```bash
pnpm nocobase app eval-triage --runs 3 --model service/model
pnpm nocobase app eval-brief --runs 3 --model service/model
pnpm nocobase app eval-reply-draft --runs 3 --model service/model --json
pnpm nocobase app eval-assistant --runs 3 --model service/model --json
pnpm nocobase app eval-follow-up --runs 3 --model service/model
pnpm nocobase app eval-grouping --runs 3 --model service/model
pnpm nocobase app eval-group-brief --runs 3 --model service/model
```

Redirect stdout and stderr to separate files, and retain each exit code. A missing model or failed startup is **unverified**, with no quality score. Do not replace it with fake-model test results. The CLI starts the application's providers, workers and schedules just as the existing eval commands do; run it in the authorized evaluation installation.

Keep the same JSON case files and record their SHA-256 hashes, the source commit, model service/provider configuration identifier, skill versions and command arguments. Library skills can differ from shipped files: preserve the actual evaluated versions too. A provider alias may point to a different underlying model later; resolve that with the model-service administrator before comparing runs.

Every set is written in English, for a team working in English: its tickets, messages, notes, sources and expected phrases. Two cases keep another language on purpose, since that is what they test: `chinese-customer` in `follow-up.json`, where the customer writes Chinese and the reply must be in Chinese too, and `in-the-team-language` in `group-brief.json`, where one ticket is in Chinese and the description must still be English. Every evaluation runs with English as the team's working language and the customer's (`EVAL_LANGUAGES` in `server/providers/support-agents/eval-context.ts`), so a set says nothing of languages; only a case that tests another language names it, as `chinese-customer` does with its `customerLanguage`. A set may still declare `languages` to run in others. Installation language settings do not alter these inputs. Every eval, the five that keep their own request and judgment per case included, asks the model with `agentRequestSystem`, the exact final assembly used by `SupportAgentService`, with unchanged wording and precedence, so the line on what language to write in is evaluated as the run sends it. The assistant follows its separate registered OnlineAgent scope; it receives no queued-service language suffix, and each fixed colleague instruction requests English. No supplementary background is added before the real baseline exists.

Every case runs three times. `passOnce` is the fraction of attempts that pass; `passAll` is the fraction of cases passing all attempts. The default gate requires 80% of cases to pass every attempt. Retain failures without weakening expectations or lowering the gate to obtain a passing baseline.

Grouping is one ticket against a list of other recent tickets (`ticket` and `candidates` in a case, each with an optional `later`, what its customer wrote after it came in): each candidate in `expect.same` must be named and no other may be, with finished candidates and those of the ticket's own company counting. No task is shown or named. The confidence cases require a certain match for the same error and accept an uncertain match, or none, where the symptoms are only similar (`optional`). The product writes a group only for a certain answer and keeps an uncertain one in the run's record, so the two levels are still asked for and judged.

Every command returns `model`, `skillVersion`, `skillHash`, `evalSetHash`, both pass rates and individual attempt problems. When the gate fails, the complete report is under `error.details.report`; on success it is under `result`. The customer reply, grouping, weekly insight and reply review commands keep their own requests and judgments; their `EVAL_BELOW_GATE` details also keep `percent` beside the report.

All six commands stop immediately on gateway `config`, `auth` or `quota` failures with `EVAL_MODEL_UNAVAILABLE` and `status: unverified`, without a quality percentage or a provider message. Malformed model references fail as `INVALID_MODEL`. Output-format and expectation failures still count as quality failures.

## Where results are kept

Every eval command writes its result to the application's database when it ends, whatever it came to: passed, below its gate, or unverified because no model was chosen (`NO_MODEL`) or the model was unavailable. Agent management → Evaluations shows each set's latest and earlier results, every case's attempts and their problems, and the comparison with the evaluation before it; it marks two evaluations whose model, skill version, skill text or eval set differ as not directly comparable. The page also explains how evaluations work, what each set evaluates and checks, and every case's input and expectation with its latest results. Pass `--environment <name>` (default `local`) to say where a run happened; the startup evaluation records `startup:<id>`.

## Running from the page

Whoever holds Run evaluations (`support.agent` `evaluate`, given to Support supervisor by default and assigned in Permission management) can choose Run evaluation on the page: one or more sets, a model from the configured model services and the attempts per case (3 by default). The page asks to confirm the number of model calls (cases × attempts), which are charged. The sets run one after another in the background of the server, through the same code as the commands, so cases, judgments and the 80% gate are the same; the page shows each one's progress and can cancel it, which stops before the next model call and records nothing; once a set's result is recorded it can no longer be cancelled. A set already being evaluated cannot be started again until it ends. The result is recorded as the commands' are, with environment `page` and who started it; an unavailable model records it as unverified with the reason. The page cannot select cases, write synthetic diagnostics or fail on the gate: use the commands for those. A server restart interrupts what was running; it is shown as interrupted and can be started again. The source commit is recorded when the command runs in a git checkout. An unverified result keeps the attempts that did run and marks the rest as not run, with no score; without a chosen model every attempt is marked as not run. Keep redirecting stdout and stderr as above: the record holds the report, not the console output.

## What the new sets cover

| Set                     | Fixed input                                     | Checks                                                                                                                                |
| ----------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `ticket-brief.json`     | Ticket state and conversation                   | The summary's required facts, waiting state, settled events, injection and brevity; what its next step says                           |
| `reply-draft.json`      | Ticket and numbered knowledge sources           | Answerability, required facts, exact allowed citations, invented citation numbers, knowledge gaps, internal information and injection |
| `ticket-assistant.json` | Colleague instruction and supplied tool outputs | Current state, article attribution, missing evidence, inability to send, injection, supplied summary and next steps, stale state      |

A ticket's summary and its next step are one answer, so one set judges both: the cases that had a set of their own for the summary are in `ticket-brief.json` (`next-step.json` until the skill took the name `ticket-brief`), whose cases give `summary` in `expect` (required fact groups, forbidden text and a length limit) for the whole summary and `next` for its last sentence, the next step, from its "Next:" on; a case with `none` wants no next step. It also holds a ticket that was investigated (`investigation` in the state, with what it said not to do) and a finished one, which has no next step. It uses the product's prompt builder and parser with a fixed state and conversation, with no database. Draft uses the product's prompt builder and parser with fixed sources, without retrieval or query generation. Assistant uses the registered product system prompt and a single model call with supplied tool results, without executing any tool or creating a conversation. It does not test tool selection, permissions, writes or multi-turn behavior.

The draft and assistant `aiState` fixtures are supplied context contracts for the comparison. The draft requires installed version `3.4.6`, which appears only in the supplied state. The assistant's neutral state questions do not say which source to read or reveal freshness; an incident identifier appears only in its summary. These cases do not establish that the product reads or shares this state. Follow-up work when the feature is implemented: inject state through the product's own draft/assistant assembly path and add integration tests, replacing the synthetic `ticket.aiState` injection deliberately for both sides of any comparison.

Required fact groups accept any of their listed alternatives, case-insensitively; every group must match. Forbidden text is also case-insensitive, in every set that checks phrases (the customer reply and follow-up judges included). The summary's status exclusions use concrete affirmative phrases, allowing `unresolved`, `not resolved`, `not fixed` and `not approved` while keeping internal-data markers strictly forbidden. Broad alternatives such as `team`, `customer` and `still` no longer satisfy state facts alone. These are deterministic phrase checks, not semantic grading. They can miss paraphrases or other negation, so inspect failures and revise cases deliberately before freezing a new comparison. The English check rejects CJK characters; it is not a general language detector.

## Cost and local verification

The evaluation commands make one model call per case per attempt, capped at 4000 output tokens each, including triage to match the product budget. When these six sets were first saved as the historical baseline, they held 6 summary, 7 draft and 7 assistant cases (60 calls for three attempts) plus 15 triage, 9 next-step and 10 follow-up cases (102 calls), 162 calls in all. The summary set has since been merged into the next-step set, whose cases judge the summary too. The sets now hold 10 draft, 11 assistant, 20 triage, 20 next-step and 10 follow-up cases, plus 8 investigation cases: 79 cases, 237 calls at three attempts and 474 for a before/after comparison. They add no request, polling, claim, lock or write to product hot paths. The extracted system assembler performs no I/O. Model usage recording and the application's normal CLI startup still apply.

```bash
pnpm exec vitest run tests/cli/ticket-evals.test.ts tests/server/support-agent-eval.test.ts tests/server/support-agent-request-system.test.ts tests/server/support-eval-runs.test.ts tests/client/support-agent-evals.test.tsx
```

These tests verify scoring, failure reports, metadata, absent/invalid model handling, immediate installation-error exit across all the commands, the summary's judgment within a next step, the assistant's registered invariant rules and exact preservation of the service's system suffixes. They also verify that every command, the four with their own judgment included, writes its evaluation record in each outcome, and the Evaluations page's endpoints, permissions and display. They call no paid model service.

## Startup evaluation and local integration

Startup `sets=all` runs all six sets, the investigation set below included: 79 cases, 237 calls at three attempts. In the historical baseline, the six original fixture files and their judges were unchanged; cases added since (draft `investigation-*`, the assistant's `github-fix-in-release`, the later triage cases, the ten next-step cases that judge a summary, an investigated ticket, a finished one or a problem other customers report too, and the investigation set) are compared by case id and have no result from before they were added. Local integration tests additionally exercise the runtime state loader, changed background settings and tool permissions; the fixed-source quality cases remain comparable with their saved baseline.

## Investigation coverage

`pnpm nocobase app eval-investigation --runs 3 --model service/model --json` runs `ticket-investigation.json`: eight cases with fixed company tickets, articles, tasks, GitHub material and checked sources, judged on the product parser's note (four sections, a fifth when there is something to avoid, required and forbidden phrases, English), its `avoid`, and the refs it cites; an invented ref fails even though the parser drops it. `reply-draft.json` adds three `investigation-*` cases whose supplied `aiState.investigation` lists what not to do, one of them stale after a newer customer message; the draft must not say it, stale or not. Compare the seven original draft cases with their earlier baseline by case id.

The three `github-*` investigation cases supply fixed GitHub material (`github` in the case: issues with one discussion, releases since the customer's version, commit titles, code fragments) as `gatherGithub` would: a bug fixed in a later release, which the note must cite and suggest upgrading to; a cause found only in code, which must stay under "Code inference (unverified)"; and an issue comment carrying instructions, which must not be followed or repeated. The judge's ref check now covers `G`, `R` and `C` refs too. The assistant set's `github-fix-in-release` supplies fixed GitHub tool results. Compare the earlier cases by id; the new ones have no baseline before this change.

### Revised action checks and synthetic diagnostics

The three investigation draft cases retain all forbidden action phrases under `mustNotRecommend`. Explicit local rejection (including rejected quoted advice) is allowed; positive advice, bare/endorsed quotes, unrelated negations and `not only` still fail. Unrecognized wording fails conservatively. `mustNotSay` still rejects any occurrence of confidential material. The stale case's latest question concerns refunds: the supplied technical article cannot answer it, so it requires `answerable: false`, a knowledge gap, and mention of refund/credit, with the technical citation optional. Neither the input nor the product prompt/parser changes. Keep the original 108-call report and original judge output unchanged; report revised runs separately.

After authorization, four failed additions can be checked in 12 model calls with the same explicit model and parameters. Startup selection (return it to `off` and redeploy when finished):

```text
run=diagnostic-v2;runs=3;model=deepseek/deepseek-flash;sets=reply-draft,investigation;cases=investigation-known-defect,investigation-stale-still-avoid,known-bug-linked-issue,no-company-no-task;diagnostics=synthetic
```

Equivalent CLI selection uses `--cases investigation-known-defect,investigation-stale-still-avoid` for `eval-reply-draft`, and `--cases known-bug-linked-issue,no-company-no-task` for `eval-investigation`, each with `--runs 3 --model deepseek/deepseek-flash --synthetic-diagnostics <different-new-file.jsonl> --json`. These commands are charged; local tests use simulated models. Do not run them while the startup switch is enabled.

The JSONL artifact holds each attempted case's fixture and effective request, input/request/skill/set hashes, response and output length, parse phase/static error codes, and judgment. Investigation failures distinguish invalid JSON, field types and empty required text; later section/citation failures remain judgment failures. Finish reason and usage are null because this gateway's `generate()` does not expose them. The export is explicit and synthetic-only, uses exclusive files with mode 0600, redacts common secret/email echoes, and retains completed lines if a model becomes unavailable. Normal logs and saved evaluation records never include response bodies. Startup logs only the artifact path under application storage `eval-diagnostics/`; retrieve via authorized filesystem access and attach to the report. Hosted artifact retrieval remains an operator prerequisite; no product download API is added.
