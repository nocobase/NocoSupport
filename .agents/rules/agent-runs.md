# Agent runs

The plan is in `SPEC.md`, chapter 3, of the NocoSolution repository. This file records what the next change needs to keep.

## What exists

`SupportAgentService` in `server/providers/support-agents/service.ts` carries out rows of `supportAgentRuns`. `queueTicketAgentRuns` in `server/support/agent-runs.ts` writes one from `createTicket`, in the ticket's transaction, while the `agent` settings record is on. Triage is the only capability so far, and its result stays on the run: nothing changes on the ticket until suggestions reach people.

Settings → Agent (`/settings/agent`) turns the agents on and chooses the model, under the settings item `support.agent`, which `/agent-runs` also reads. Settings → Models (`/settings/models`) is the Agents plugin's page, under `agents.services`, and holds the keys. Knowledge stays unregistered until something uses it.

## Keep these true

- Support works without the agents. `queueTicketAgentRuns` is contained in a savepoint so it can never fail a ticket, and a failed run touches nothing but its own row and a notice.
- Every run answers who started it: `settingVersion` and `authorizedById` come from the settings record when it is queued. Nothing creates a run except a person's action or a setting a person saved, and an agent's own writes must not queue another run.
- Triage reaches the model through `models.gateway.generate`, with no tools and no writes. What a customer wrote is data in the prompt, and `readTriage` keeps only tags that exist, so the worst a ticket can do is earn a poor suggestion. Do not give it tools without deciding what identity they run as.
- A run keeps a failure code, never a provider's message, which goes to the log. Provider text can hold anything.
- Only failures that may pass are tried again. `FINAL_FAILURES` end a run at once. `INSTALLATION_FAILURES` go to whoever turned the agents on, once a day per cause, because every ticket would otherwise repeat them.
- Claims are conditional updates, so several processes can drain. A lease that outlives its process is taken up again, and a run that keeps losing its process ends as `interrupted`.

## Adding a capability

Add it to `AGENT_CAPABILITIES`, branch in `carryOut`, give it a name under `agentRuns.capabilities` in both locale files, and add its result to `AgentRun` in `server/routes/support/agent-runs.ts`.

## Tests

`tests/server/fixtures/fake-model.ts` is a chat model on this machine speaking OpenAI's API, so tests go through the real gateway without a key or a charge. A server test creates a service pointing at it and calls `drain` with a later time to get past retry waits.

A new table that hangs off a ticket also belongs in `deleteTicket` and in the demo removal (`.agents/rules/demo-data.md`). Demo tickets pass `agents: false`.
