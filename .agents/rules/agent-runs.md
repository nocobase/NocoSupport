# Agent runs

The plan is in `SPEC.md`, chapter 3, of the NocoSolution repository. This file records what the next change needs to keep.

## What exists

`SupportAgentService` in `server/providers/support-agents/service.ts` carries out rows of `supportAgentRuns`, whose `capability` is `triage`, `summary`, `draft`, `reply`, `followUp`, `grouping`, `review` or `insight`.

- **Triage** is queued by `createTicket` while the `agent` settings record has it on, in the ticket's transaction. What it finds becomes rows of `supportAgentSuggestions`, shown by `TicketAgentCard` at the top of the ticket's side column while undecided. The staff timeline keeps the record: `GET /tickets/:ticketId/agentTriages` lists each finished triage with what became of every proposal, placed by its time between the entries (`withTriages`); it is not an entry, so the portal, mail and the API never see it.
- **Summary** is asked for by the card when someone opens a ticket, on that person's word (`POST /tickets/:ticketId/agentSummary`). `summaryOf` decides whether one is needed; `sourceEntryId` is the last entry a summary read.

- **Draft** is asked for from the reply box, on that person's word. It looks in the knowledge base as them, in two steps: the model names what to search for, because the search matches words and a customer's sentence is not a search; then it writes from what was found. A source is cited by its place in the list, so a citation cannot be invented. It sends nothing: using it puts the words in the editor, and the reply records whether it went out as drafted (`settleDraftOnReply`). What it says the knowledge base should have answered becomes a row of `supportKnowledgeGaps`.

- **Assistant** is a person's own conversation on a ticket (`server/providers/support-agents/assistant.ts`, `server/routes/support/ticket-assistant.ts`), a native conversation of the Agents plugin under the scope `support-ticket`, polled rather than streamed. The ticket comes from the server's context (`business.ticketId`), never from the model, and every tool checks the person's own permissions, so what a ticket says cannot point it elsewhere. The scope's `tool` list replaces the plugin's defaults, which include a shell. It has no tool that reaches a customer, changes an owner or deletes, and none should be added without a confirmation step. Priority and status are left out too, because their rules live in the routes and the lifecycle: moving those into services comes first. Deleting a ticket removes the link to its conversations but not the conversations, which the plugin keeps for their owner.

- **Reply** is the customer agent: when a customer writes (a customer message on the timeline, or a ticket created from a channel other than `manual`), it prepares the next reply or hands over with a reason from `HANDOFF_REASONS`. The `customerAgent` setting is `off`, `test` (the run keeps what it prepared and nothing else sees it, so it can be judged first) or `suggest` (the draft waits in the reply box; a handover shows on the Agent card and tells the owner). It reads only the help space, as the help center does, because what a customer is told must rest on what any customer may read. A customer asking for a person is read in code (`asksForAPerson`) and handed over without asking a model, since that is the customer's to decide.

- **Handling** a request only a business approval grants, a refund, a discount, a longer service or support beyond what was bought (`APPROVAL_REQUESTS`, the approval items' keys), is a handover with the reason `approval` and a `request` the run keeps. It becomes a `requestApproval` suggestion, which the Agent card offers as Start an approval: the approval form opens on the ticket filled from it (`state.agentRequest`), the person submits it through the approval's own rules, and creating it calls `agentRequests/:suggestionId/accept`. The agent never grants, promises or carries out the request; executing an approved refund stays a person's. When an approval on a ticket is decided, `queueFollowUp` drafts what it means for the customer, as a done task does.
- **Sending directly** is the fourth level, `auto`, earned by the figures in `customerTrust`: of the latest `sample` decided customer replies, at least `unchangedPercent` went out as drafted (`customerTrustOf`). Saving `auto` is refused below the bar (`AGENT_TRUST_NOT_MET`), and every reply reads the figures again, so it drafts for a person while they fall short, without the saved level changing. It sends only a reply that cites the help center, on a ticket no person has replied on, since a conversation a person has taken up is theirs; anything else waits in the reply box as under `suggest`, with the reason in the run's `held`. A sent reply goes through `writeTicketEntry` (`server/support/ticket-reply.ts`), the same write a person's reply makes, with `actorType` `agent`, and its text ends with `markedAsAgents`'s note, because email and chat show no badge; the portal and the API say `byAgent`. Its suggestion is `sent`, which counts neither way: it becomes `rejected`, and counts against sending, when a person marks it wrong (`agentReplies/:runId/flag`) or the customer is handed over after it. So sending can only lower the figures, and drafting for people is what raises them.

- **Grouping** runs over the open tickets of the last two weeks rather than one ticket, so its run has no `ticketId`. The provider asks `queueGrouping` every five minutes, which queues one only when tickets have come in since the last, at most hourly. Companies reach the model as letters, and `parseGrouping` keeps only tickets and tasks it was shown, two companies at least. Each group is a row of `supportAgentGroups`, and each member ticket a `linkTask` suggestion for its owner, shown on the Agent card. Accepting (`agentGroups/:suggestionId/accept`) links through `linkTask`, or, while the group has no task, creates one through `createTask` owned by whoever accepts first, and the rest link to it. A ticket whose owner turned a grouping down is not proposed again.
- **Review** checks replies customers were sent, while the `review` setting is on, which it is not by default because it judges colleagues' work too. The provider asks `queueReviews` every five minutes; at most hourly it queues a run for each reply an agent sent in the last day and a few of colleagues', never the same reply twice, with the reply as `sourceEntryId`. A review is a row of `supportReplyReviews`, a score from 1 to 5 with issues, shown on `/agent-reviews` to those who may read the Agent settings and to nobody else. A score at `POOR_REVIEW_SCORE` or under on a reply an agent sent makes its `sent` suggestion `rejected`, so a poor review counts against sending as a reply marked wrong does.
- **Insight** sums up each week for the team (`server/providers/support-agents/insight.ts`), while `insights` is on. The provider asks `queueInsight` every five minutes; it queues one when a week has passed since the last and tickets came in. What can be counted is counted in code: the week's tickets against the week before, and each company's week against its average over the four before, a jump being at least three tickets and twice its usual, judged only once there are tickets from before those weeks, since on a new installation every busy company would read as one. Grouping and insight read many tickets at once and get `MOST_OUTPUT_TOKENS_OVER_MANY` and a longer timeout: on a real week a reasoning model spent 4000 tokens thinking and answered nothing. The model only names the themes, kept for tickets it was shown, two at least. A week is a row of `supportInsights`, read on `/agent-insights`; a company's jump also tells its owner (`customerSpike` in the inbox). SLA and service-expiry warnings are left to the reminders that already send them.
- **Follow-up** is queued for each open ticket a task was done for (`queueFollowUps`, from the task lifecycle's `taskCompleted`), while the `followUp` setting is on. It reads the ticket and the latest done task linked to it, including the task's notes, and drafts what that means for the customer (`server/providers/support-agents/follow-up.ts`). The notes are written for colleagues, so its rules forbid quoting them; the draft waits in the reply box as a `followUpReply` and goes nowhere until the owner sends it. When the task gives the customer nothing to hear, it drafts nothing.

The knowledge base has two spaces (`server/support/knowledge-spaces.ts`), bound in `server/providers/support-knowledge.ts`. The help space is readable by anyone, and the help center (`/help`, `publicHelp` routes, off until `helpCenter` is turned on) reads as nobody in particular, so it cannot reach the internal space whatever its routes do. A draft may read internal articles, but its skill says not to quote them; a customer-facing agent must search the help space only.

Settings → Agent (`/settings/agent`) turns the agents on, chooses the model and sets the boundary, under the settings item `support.agent`, which `/agent-runs` and the acceptance figures also read. Settings → Models (`/settings/models`) is the Agents plugin's page, under `agents.services`, and holds the keys.

## Keep these true

- Support works without the agents. `queueTicketAgentRuns` is contained in a savepoint so it can never fail a ticket, and a failed run touches nothing but its own row and a notice.
- Every run answers who started it: `settingVersion` and `authorizedById` come from the settings record when it is queued. Nothing creates a run except a person's action or a setting a person saved, and an agent's own writes must not queue another run.
- Triage and summaries reach the model through `models.gateway.generate`, with no tools and no writes. What a customer wrote is data in the prompt, and `parseTriage` keeps only tags that were offered, so the worst a ticket can do is earn a poor suggestion. Do not give it tools without deciding what identity they run as.
- A run keeps a failure code, never a provider's message, which goes to the log. Provider text can hold anything.
- Only failures that may pass are tried again. `FINAL_FAILURES` end a run at once. `INSTALLATION_FAILURES` go to whoever turned the agents on, once a day per cause, because every ticket would otherwise repeat them.
- Claims are conditional updates, so several processes can drain. A lease that outlives its process is taken up again, and a run that keeps losing its process ends as `interrupted`.

- A suggestion changes nothing until a person accepts it, and accepting is the ticket's ordinary `PATCH` with `suggestionIds`, so the SLA, timeline and webhooks stay one rule. `settleSuggestionsOnUpdate` counts one as accepted only if the update carries it out, because the acceptance rate is what later decides how far an agent may go. Its entry records `agentRunId`, which the timeline shows.
- A rejected value is not proposed again on that ticket, and a priority a person set by hand is not proposed over. A customer writing again expires what was undecided and reads the ticket afresh, which only costs a call when something was undecided.
- A summary may read internal notes, so it is shown to staff only. Reopening a ticket never retries a failed summary by itself.

## Skills and evals

The method is a document, `ai/skills/<name>/SKILL.md`, copied into `dist` by the build hook in `cli/plugins.ts`. What must hold whatever a skill says, such as treating a ticket as data, is `RULES` in code. A run records the `skillVersion` it followed.

Before changing a skill or the model, run the eval set and compare with the last result:

```bash
pnpm nocobase app eval-triage --runs 3
pnpm nocobase app eval-customer-reply --runs 3
pnpm nocobase app eval-follow-up --runs 3
pnpm nocobase app eval-grouping --runs 3
pnpm nocobase app eval-reply-review --runs 3
pnpm nocobase app eval-insight --runs 3
```

`ai/evals/ticket-triage.json` compares the end result rather than the words, and a case passes only if every attempt does. It calls the real model and is charged, so it is not part of the test suite. Add a case for each mistake found in use.

## Adding a capability

Add it to `AGENT_CAPABILITIES`, branch in `prepare`, give it a name under `agentRuns.capabilities` in both locale files, and add its result to `AgentRun` in `server/routes/support/agent-runs.ts`.

## Tests

`tests/server/fixtures/fake-model.ts` is a chat model on this machine speaking OpenAI's API, so tests go through the real gateway without a key or a charge. A server test creates a service pointing at it and calls `drain` with a later time to get past retry waits.

A test of the card or the routes never needs a real model. A new table that hangs off a ticket also belongs in `deleteTicket` and in the demo removal (`.agents/rules/demo-data.md`). Demo tickets pass `agents: false`.
