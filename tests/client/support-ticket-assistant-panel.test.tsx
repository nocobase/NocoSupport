import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactElement, useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import { TicketAssistantPanel } from '../../client/pages/support/tickets/detail/assistant-panel.js';
import {
  type FollowUpTarget,
  TicketAssistantBox,
} from '../../client/pages/support/tickets/detail/ticket-assistant.js';
import type { TicketDetail } from '../../client/pages/support/tickets/types.js';
import { renderSupport } from '../helpers/support-client.js';

afterEach(cleanup);

const copy = enUS.ticketAgent;

const ticket = (handle = true) =>
  ({
    id: 't-1',
    version: 4,
    tags: [{ id: 'tag-0', name: 'Old', color: 'gray' }],
    can: { handle },
  }) as unknown as TicketDetail;

function apiFor(
  insights: Record<string, unknown>,
  onPatch: () => unknown = () => ({ data: ticket() }),
) {
  return vi.fn((call: ApiCall) => {
    if (call.path.endsWith('/agentInsights'))
      return {
        data: {
          enabled: true,
          summary: { state: 'none', text: null },
          triagePending: false,
          customerReply: null,
          ...insights,
        },
      };
    if (call.path.endsWith('/assistant'))
      return { data: { enabled: true, running: false, messages: [] } };
    if (call.method === 'PATCH') return onPatch();
    return { data: {} };
  });
}

/** The panel as the page holds it: Follow up opens the assistant's box, about the output chosen. */
function Page({ handle }: { readonly handle: boolean }): ReactElement {
  const [followUp, setFollowUp] = useState<FollowUpTarget | null>(null);
  return (
    <>
      <TicketAssistantPanel
        ticket={ticket(handle)}
        revision={0}
        onFollowUp={setFollowUp}
      />
      {followUp ? (
        <TicketAssistantBox
          ticketId='t-1'
          onChanged={vi.fn()}
          onClose={() => setFollowUp(null)}
          followUp={followUp}
          onFollowUpDone={() => setFollowUp(null)}
        />
      ) : null}
    </>
  );
}

const render = (
  api: ReturnType<typeof apiFor>,
  options: { handle?: boolean } = {},
) =>
  renderSupport(<Page handle={options.handle ?? true} />, {
    api,
    grants: {},
  });

it('shows nothing while the agents are off and have nothing to say', async () => {
  const api = apiFor({ enabled: false });
  render(api);
  await waitFor(() => expect(api).toHaveBeenCalled());
  expect(screen.queryByRole('region', { name: copy.panelTitle })).toBeNull();
});

it('with nothing said yet, offers no links to elsewhere, the conversation being at the composer', async () => {
  render(apiFor({}));
  const panel = await screen.findByRole('region', { name: copy.panelTitle });
  // The knowledge base and the company's tickets are reached from the sidebar and the customer card: with no
  // investigation to ask for, there are no common actions.
  expect(
    screen.queryByRole('group', { name: copy.sections.actions }),
  ).toBeNull();
  expect(
    screen.queryByRole('button', { name: copy.actions.searchKnowledge }),
  ).toBeNull();
  // Asking the assistant is beside Reply and Note, at the conversation's foot.
  expect(
    screen.queryByRole('group', { name: copy.sections.conversation }),
  ).toBeNull();
  expect(
    screen.queryByRole('group', { name: copy.sections.status }),
  ).toBeNull();
  expect(panel.textContent).not.toContain(copy.skillHint);
});

it('shows the summary as where the ticket stands, and leaves what the investigation found to its note', async () => {
  const at = new Date(Date.now() - 5 * 60_000).toISOString();
  const api = apiFor({
    summary: {
      state: 'ready',
      text: 'CSV export fails with E701, a known defect. Next: offer XLSX.',
      at,
      runId: 'ns-1',
      trigger: 'manual',
      stale: false,
    },
    investigation: {
      state: 'ready',
      runId: 'inv-1',
      trigger: 'ticketCreated',
      at,
      avoid: ['Do not promise a fix date.'],
      sources: [
        { source: 'ticket', status: 'checked' },
        { source: 'companyTickets', status: 'checked', count: 2 },
        { source: 'tasks', status: 'skipped', reason: 'noLinkedTask' },
        {
          source: 'codeAndReleases',
          status: 'skipped',
          reason: 'notSupported',
        },
      ],
      stale: false,
      failure: null,
    },
  });
  render(api);
  expect(
    await screen.findByText(
      'CSV export fails with E701, a known defect. Next: offer XLSX.',
    ),
  ).toBeTruthy();
  // Headed as the summary; the time beside the heading opens the run that wrote it.
  expect(screen.getByRole('heading', { name: copy.summary })).toBeTruthy();
  expect(
    screen
      .getByRole('link', {
        name: new RegExp(`^${enUS.agentSource.view}: `, 'u'),
      })
      .getAttribute('href'),
  ).toContain('agent-runs/ns-1');
  // What not to do is the investigation note's last section, on the timeline, not repeated here.
  expect(screen.queryByText('Do not promise a fix date.')).toBeNull();
  // There is no summary to ask for by itself any more: the next step writes it.
  expect(
    api.mock.calls.some(([call]) => call.path.endsWith('/agentSummary')),
  ).toBe(false);
  // Nothing to follow up on from here: the assistant's conversation is asked from the composer.
  expect(screen.queryByRole('button', { name: copy.followUp })).toBeNull();
});

it('offers an investigation on the asker’s word while it can be asked for: the first, another, or one on its way', async () => {
  const investigation = {
    state: 'none',
    runId: null,
    at: null,
    avoid: [],
    sources: [],
    stale: false,
    failure: null,
  };
  // An older server, or investigation turned off: nothing to ask for.
  render(apiFor({ investigation }));
  await screen.findByRole('region', { name: copy.panelTitle });
  expect(
    screen.queryByRole('button', { name: copy.actions.investigate }),
  ).toBeNull();
  cleanup();

  // A ticket never looked into, such as one a colleague entered.
  const api = apiFor({ investigation: { ...investigation, on: true } });
  render(api);
  const user = userEvent.setup();
  await user.click(
    await screen.findByRole('button', { name: copy.actions.investigate }),
  );
  await waitFor(() =>
    expect(
      api.mock.calls.some(
        ([call]) =>
          call.path.endsWith('/agentInvestigation') && call.method === 'POST',
      ),
    ).toBe(true),
  );
  cleanup();

  // Looked into already: asked for again.
  render(
    apiFor({
      investigation: {
        ...investigation,
        state: 'ready',
        runId: 'inv-1',
        on: true,
      },
    }),
  );
  expect(
    await screen.findByRole('button', { name: copy.actions.investigateAgain }),
  ).toBeTruthy();
  cleanup();

  // One on its way: said, and not asked for twice.
  render(
    apiFor({ investigation: { ...investigation, state: 'pending', on: true } }),
  );
  expect(
    (
      (await screen.findByRole('button', {
        name: (name) => name.includes(copy.actions.investigating),
      })) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
  cleanup();

  // A new ticket's waits for its triage and its look for the same problem: it says so, rather than seeming under way.
  render(
    apiFor({
      investigation: {
        ...investigation,
        state: 'pending',
        waiting: 'afterOthers',
        on: true,
      },
    }),
  );
  expect(
    (
      (await screen.findByRole('button', {
        name: (name) => name.includes(copy.actions.investigationWaiting),
      })) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
  expect(
    screen.queryByRole('button', {
      name: (name) => name.includes(copy.actions.investigating),
    }),
  ).toBeNull();
});

it('says an investigation is under way, or that it did not finish, with its process', async () => {
  render(
    apiFor({
      investigation: {
        state: 'pending',
        runId: null,
        at: null,
        avoid: [],
        sources: [],
        stale: false,
        failure: null,
      },
    }),
  );
  expect(
    await screen.findByRole('status', { name: copy.investigation.pending }),
  ).toBeTruthy();
  cleanup();
  render(
    apiFor({
      investigation: {
        state: 'failed',
        runId: null,
        at: null,
        avoid: [],
        sources: [],
        stale: false,
        failure: { runId: 'inv-9', code: 'noAccess' },
      },
    }),
  );
  // With why, as its run says it.
  expect(
    await screen.findByText(
      `${copy.investigation.failed} ${enUS.agentRuns.failure.noAccess}`,
    ),
  ).toBeTruthy();
  expect(
    screen
      .getAllByRole('link')
      .some((link) => link.getAttribute('href')?.includes('agent-runs/inv-9')),
  ).toBe(true);
});

const asks = (api: ReturnType<typeof apiFor>) =>
  api.mock.calls.filter(
    ([call]) =>
      call.method === 'POST' && call.path === 'tickets/t-1/agentNextStep',
  );

it('shows the summary and asks once for it and the next step together when either is needed', async () => {
  const api = apiFor({
    summary: { state: 'needed', text: 'Old summary.' },
    nextStep: { state: 'needed', at: null, actions: [] },
  });
  render(api);
  expect(await screen.findByText('Old summary.')).toBeTruthy();
  // One request, one run: the summary has none of its own.
  await waitFor(() => expect(asks(api)).toHaveLength(1));
  expect(
    api.mock.calls.some(([call]) => call.path.endsWith('/agentSummary')),
  ).toBe(false);
  cleanup();
  // A finished ticket wants only its summary, asked for the same way.
  const done = apiFor({ summary: { state: 'needed', text: null } });
  render(done);
  await waitFor(() => expect(asks(done)).toHaveLength(1));
});

it('says the next step in the summary alone, showing none of the actions an earlier run left', async () => {
  render(
    apiFor({
      summary: {
        state: 'ready',
        text: 'Uploads fail over 10 MB. Next: reply with the limit.',
        at: new Date().toISOString(),
        runId: 'run-1',
      },
      nextStep: {
        state: 'ready',
        at: new Date().toISOString(),
        runId: 'run-0',
        actions: [{ suggestionId: 'n-1', kind: 'reply', reason: 'Waiting.' }],
      },
    }),
  );
  expect(
    await screen.findByText(
      'Uploads fail over 10 MB. Next: reply with the limit.',
    ),
  ).toBeTruthy();
  expect(screen.queryByText('Waiting.')).toBeNull();
  expect(
    screen.queryByRole('button', { name: copy.nextStep.kinds.reply }),
  ).toBeNull();
});

it('says when the summary was written, and that a newer one is coming', async () => {
  const at = new Date(Date.now() - 3 * 60_000).toISOString();
  render(apiFor({ summary: { state: 'pending', text: 'Old summary.', at } }));
  expect(await screen.findByText('Old summary.')).toBeTruthy();
  // Beside the heading: when, and the button to write it again turning in place of words saying a newer one comes.
  const heading = screen.getByRole('heading', {
    name: copy.summary,
  }).parentElement!;
  expect(heading.querySelector('time')?.getAttribute('datetime')).toBe(at);
  expect(heading.textContent).not.toContain(copy.summaryUpdating);
  expect(
    within(heading)
      .getByRole('button', { name: copy.summaryUpdating })
      .getAttribute('aria-disabled'),
  ).toBe('true');
});

it('writes an up-to-date summary again on the asker’s word', async () => {
  const at = new Date(Date.now() - 60 * 60_000).toISOString();
  const api = apiFor({
    summary: { state: 'ready', text: 'Old summary.', at },
  });
  render(api);
  const user = userEvent.setup();
  await user.click(
    await screen.findByRole('button', { name: copy.summaryAgain }),
  );
  await waitFor(() =>
    expect(
      // Both halves of the answer are written again by the one run.
      asks(api)[0]?.[0].query,
    ).toEqual({ again: 'true' }),
  );
});

it('offers a failed summary again, without asking by itself', async () => {
  const api = apiFor({ summary: { state: 'failed', text: null } });
  render(api);
  const user = userEvent.setup();
  expect(await screen.findByText(copy.summaryFailed)).toBeTruthy();
  expect(asks(api)).toHaveLength(0);
  await user.click(screen.getByRole('button', { name: copy.retry }));
  await waitFor(() => expect(asks(api)).toHaveLength(1));
});

it('offers nothing of triage to decide: it sets tags and priority itself', async () => {
  render(apiFor({ summary: { state: 'ready', text: 'Locked out.' } }));
  expect(await screen.findByText('Locked out.')).toBeTruthy();
  expect(
    screen.queryByRole('group', { name: copy.sections.waiting }),
  ).toBeNull();
  expect(screen.queryByRole('button', { name: /Outage/ })).toBeNull();
});

it('asks for the summary by itself when its next step is needed', async () => {
  const needed = apiFor({
    nextStep: { state: 'needed', at: null, actions: [] },
  });
  render(needed);
  await waitFor(() =>
    expect(
      needed.mock.calls.some(
        ([call]) =>
          call.method === 'POST' && call.path === 'tickets/t-1/agentNextStep',
      ),
    ).toBe(true),
  );
});

it('says why the customer agent hands the ticket to a person', async () => {
  render(
    apiFor({
      customerReply: {
        runId: 'r-1',
        status: 'succeeded',
        waiting: false,
        handoff: { reason: 'sensitive', note: 'They want a refund.' },
      },
    }),
  );
  expect(await screen.findByText('They want a refund.')).toBeTruthy();
  expect(
    screen.getByText(
      copy.handoffTitle.replace('{{reason}}', copy.handoffReasons.sensitive),
    ),
  ).toBeTruthy();
});

it('words a handover with no note by its reason alone', async () => {
  render(
    apiFor({
      customerReply: {
        runId: 'r-2',
        status: 'succeeded',
        waiting: false,
        handoff: { reason: 'requestedHuman', note: '' },
      },
    }),
  );
  expect(
    await screen.findByText(
      copy.handoffTitle.replace(
        '{{reason}}',
        copy.handoffReasons.requestedHuman,
      ),
    ),
  ).toBeTruthy();
});

it('says the agent replied by itself, and lets whoever handles the ticket mark it wrong', async () => {
  let flagged = false;
  const api = vi.fn((call: ApiCall) => {
    if (call.path.endsWith('/flag')) {
      flagged = true;
      return { data: { flagged: true } };
    }
    return apiFor({
      customerReply: {
        runId: 'r-3',
        status: 'succeeded',
        waiting: false,
        handoff: null,
        sent: true,
        flagged,
      },
    })(call);
  });
  render(api);
  expect(await screen.findByText(copy.sentReply)).toBeTruthy();
  await userEvent
    .setup()
    .click(screen.getByRole('button', { name: copy.flag }));
  expect(await screen.findByText(copy.sentFlagged)).toBeTruthy();
  expect(
    api.mock.calls.some(
      ([call]) =>
        call.method === 'POST' &&
        call.path === 'tickets/t-1/agentReplies/r-3/flag',
    ),
  ).toBe(true);
  expect(screen.queryByRole('button', { name: copy.flag })).toBeNull();
  cleanup();

  render(
    apiFor({
      customerReply: {
        runId: 'r-3',
        status: 'succeeded',
        waiting: false,
        handoff: null,
        sent: true,
        flagged: false,
      },
    }),
    { handle: false },
  );
  expect(await screen.findByText(copy.sentReply)).toBeTruthy();
  expect(screen.queryByRole('button', { name: copy.flag })).toBeNull();
});

it('shows the whole group of tickets that report the same problem, this one first, each with what it is linked to and a way to take it out', async () => {
  const group = {
    suggestionId: 'g-1',
    runId: 'run-9',
    at: '2026-11-20T08:00:00.000Z',
    theme: 'Export times out',
    reason: 'Both spin, then fail.',
    confidence: 'certain',
    others: 3,
    // This ticket itself, listed with the rest.
    own: {
      id: 't-1',
      number: 1,
      title: 'Exports fail for us',
      company: 'Northwind',
      done: false,
      tasks: [],
    },
    // Those the viewer may see, each with the tasks it is linked to. The third is only counted.
    tickets: [
      {
        id: 't-7',
        number: 7,
        title: 'Report will not download',
        company: 'Harbour Freight Lines Ltd',
        companyId: 'c-2',
        companyLogo: null,
        companyShortName: 'Harbour Freight',
        status: 'done',
        substatus: null,
        updatedAt: '2026-11-20T08:00:00.000Z',
        sameCompany: false,
        done: true,
        tasks: [{ id: 'task-1', number: 12 }],
      },
      {
        id: 't-9',
        number: 9,
        title: 'Export spins forever',
        company: 'Northwind',
        // As an older server answers it, without the company's id: the name stands alone.
        sameCompany: true,
        done: false,
        tasks: [],
      },
    ],
  };
  let excluded = false;
  let left = false;
  const api = vi.fn((call: ApiCall) => {
    if (call.path.endsWith('/exclude')) {
      excluded = true;
      return { data: { excluded: true } };
    }
    if (call.path.endsWith('/leave')) {
      left = true;
      return { data: { left: true } };
    }
    return apiFor({
      groups: left
        ? []
        : [
            excluded
              ? { ...group, others: 2, tickets: [group.tickets[0]] }
              : group,
          ],
    })(call);
  });
  render(api);
  expect(await screen.findByText(group.theme)).toBeTruthy();
  // It tells who else reports the problem and asks for nothing: a card of its own after the assistant's, not a part
  // of the panel, and apart from what waits on people.
  const card = screen.getByRole('region', { name: copy.sections.similar });
  expect(within(card).getByText(group.theme)).toBeTruthy();
  // A row shows its company's logo before the name, as every list that names a company does: one for the ticket
  // whose company is known by id, none where only the name came.
  expect(
    within(card).getByText('Harbour Freight').previousElementSibling,
  ).toHaveAttribute('data-slot', 'company-logo');
  expect(card.querySelectorAll('[data-slot="company-logo"]')).toHaveLength(1);
  expect(
    within(screen.getByRole('region', { name: copy.panelTitle })).queryByText(
      group.theme,
    ),
  ).toBeNull();
  expect(
    screen.queryByRole('group', { name: copy.sections.waiting }),
  ).toBeNull();
  // When it was found, and the way to how, at the card's top: a group grows after it is found.
  expect(card.querySelector('time')).toBeTruthy();
  // When it was looked for is itself the way to how: the time alone as one link, named for what it is the time of
  // and what it opens, with no words before it and no second link beside it.
  const found = card.querySelector('a[data-agent-source]');
  expect(found?.querySelector('time')).toBeTruthy();
  expect(found?.getAttribute('aria-label')).toContain(
    `${enUS.agentSource.view}: ${copy.similarAt}`,
  );
  expect(card.textContent).not.toContain(copy.similarAt);
  expect(card.textContent).not.toContain(enUS.agentSource.view);
  // The others are counted and listed, each a way to open it, so the owner can judge whether it is one problem. This
  // ticket itself has no row: the page is it.
  expect(
    screen.getByText(copy.groupOthers_other.replace('{{count}}', '3')),
  ).toBeTruthy();
  const list = within(screen.getByRole('list', { name: copy.groupTickets }));
  expect(
    list.getAllByRole('link').map((link) => link.getAttribute('href')),
  ).toEqual(['/tickets/everything/t-7', '/tickets/everything/t-9']);
  const rows = list.getAllByRole('listitem');
  expect(rows).toHaveLength(2);
  expect(card.textContent).not.toContain('Exports fail for us');
  expect(rows[0]!.textContent).toContain('#7');
  expect(rows[0]!.textContent).toContain('Report will not download');
  expect(rows[0]!.textContent).toContain('Harbour Freight');
  // As the task page lists a task's tickets: its status as an icon named for a screen reader, in place of the word,
  // the name the team uses for the company with the full one on hover, and when it last changed. The task it is
  // linked to is not said, which that ticket's own page shows.
  expect(rows[0]!.querySelector('.sr-only')?.textContent).toBeTruthy();
  // The word is not said again beside the company: it is the icon's own name alone.
  expect(within(rows[0]!).getAllByText(copy.groupTicketDone)).toHaveLength(1);
  expect(within(rows[0]!).getByText('Harbour Freight')).toHaveAttribute(
    'title',
    'Harbour Freight Lines Ltd',
  );
  expect(rows[0]!.querySelector('time')).not.toBeNull();
  expect(rows[0]!.textContent).not.toContain('T-12');
  expect(rows[0]!.textContent).not.toContain(copy.groupSameCompany);
  expect(rows[1]!.textContent).toContain(copy.groupSameCompany);
  expect(rows[1]!.textContent).not.toContain(copy.groupTicketDone);
  // One more reports it than is named here.
  expect(
    screen.getByText(copy.groupUnlisted_one.replace('{{count}}', '1')),
  ).toBeTruthy();

  // Each ticket is judged by itself: saying one is not the same problem takes that one out, once it is confirmed.
  const user = userEvent.setup();
  const out = { name: copy.groupRejectTicket.replace('{{number}}', '9') };
  await user.click(list.getByRole('button', out));
  const asked = within(await screen.findByRole('alertdialog'));
  expect(
    asked.getByText(copy.groupRejectConfirm.title.replace('{{number}}', '9')),
  ).toBeTruthy();
  // Among several, the odd one may be this ticket: the question says how to take that one out instead.
  expect(
    asked.getByText(copy.groupRejectConfirm.leaveHint, { exact: false }),
  ).toBeTruthy();
  // Thought better of: nothing is sent.
  await user.click(
    asked.getByRole('button', { name: copy.groupRejectConfirm.keep }),
  );
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  expect(api.mock.calls.some(([call]) => call.path.endsWith('/exclude'))).toBe(
    false,
  );
  await user.click(list.getByRole('button', out));
  await user.click(
    within(await screen.findByRole('alertdialog')).getByRole('button', {
      name: copy.groupRejectConfirm.confirm,
    }),
  );
  await waitFor(() =>
    expect(
      api.mock.calls.find(
        ([call]) => call.path === 'tickets/t-1/agentGroups/g-1/exclude',
      )?.[0].json,
    ).toEqual({ otherTicketId: 't-9' }),
  );
  await waitFor(() =>
    expect(
      within(
        screen.getByRole('list', { name: copy.groupTickets }),
      ).getAllByRole('listitem'),
    ).toHaveLength(1),
  );

  // This ticket is the odd one: the way out at the end of the count takes it out and leaves the others together,
  // once it is confirmed.
  await user.click(screen.getByRole('button', { name: copy.groupLeave }));
  const leaving = within(await screen.findByRole('alertdialog'));
  expect(leaving.getByText(copy.groupLeaveConfirm.title)).toBeTruthy();
  await user.click(
    leaving.getByRole('button', { name: copy.groupRejectConfirm.confirm }),
  );
  await waitFor(() =>
    expect(
      api.mock.calls.some(
        ([call]) => call.path === 'tickets/t-1/agentGroups/g-1/leave',
      ),
    ).toBe(true),
  );
  await waitFor(() => expect(screen.queryByText(group.theme)).toBeNull());
  cleanup();

  // With one other ticket, taking that one out is the only way offered: leaving would be the same thing.
  render(
    apiFor({
      groups: [{ ...group, others: 1, tickets: [group.tickets[0]] }],
    }),
  );
  await screen.findByText(group.theme);
  expect(screen.queryByRole('button', { name: copy.groupLeave })).toBeNull();
  expect(
    screen.getByRole('button', {
      name: copy.groupRejectTicket.replace('{{number}}', '7'),
    }),
  ).toBeTruthy();
  cleanup();

  // Someone who may not handle the ticket reads it and takes nothing out.
  render(apiFor({ groups: [group] }), { handle: false });
  await screen.findByText(group.theme);
  expect(
    screen.queryByRole('button', {
      name: copy.groupRejectTicket.replace('{{number}}', '9'),
    }),
  ).toBeNull();
  expect(screen.queryByRole('button', { name: copy.groupLeave })).toBeNull();
  cleanup();

  // A grouping is always one the look was sure of: nothing marks it as doubtful and nothing asks to be confirmed,
  // whatever an older server says of how sure it was.
  render(apiFor({ groups: [{ ...group, confidence: 'uncertain' }] }));
  await screen.findByText(group.theme);
  expect(
    within(screen.getByRole('region', { name: copy.sections.similar }))
      .getAllByRole('button')
      .map((button) => button.getAttribute('aria-label') ?? button.textContent),
  ).toEqual([
    copy.groupLeave,
    copy.groupRejectTicket.replace('{{number}}', '7'),
    copy.groupRejectTicket.replace('{{number}}', '9'),
  ]);
});

it('says a group’s description is on its way in its place, and leaves whose word it is to the look’s process', async () => {
  const group = {
    suggestionId: 's-1',
    theme: 'Export headers garbled',
    reason: 'Both exports show garbled headers in Excel.',
    confidence: 'certain',
    confirmedBy: [{ id: 'u-2', name: 'Lee' }],
    others: 1,
    tickets: [
      {
        id: 't-7',
        number: 7,
        title: 'Headers garbled after export',
        company: 'Northwind',
        sameCompany: false,
        done: false,
        tasks: [],
      },
    ],
  };
  // Its tickets just changed: what it said before is not shown while what these share is written.
  render(vi.fn(apiFor({ groups: [{ ...group, describing: true }] })));
  const card = await screen.findByRole('region', {
    name: copy.sections.similar,
  });
  expect(await within(card).findByText(copy.groupDescribing)).toBeTruthy();
  expect(within(card).queryByText(group.reason)).toBeNull();
  // Whose word put the tickets together is not said on the card: the look's process says it.
  const theirs = copy.groupConfirmedBy.replace('{{names}}', 'Lee');
  expect(within(card).queryByText(theirs)).toBeNull();
  cleanup();

  // Written: the description alone.
  render(vi.fn(apiFor({ groups: [{ ...group, describing: false }] })));
  const written = await screen.findByRole('region', {
    name: copy.sections.similar,
  });
  expect(await within(written).findByText(group.reason)).toBeTruthy();
  expect(within(written).queryByText(copy.groupDescribing)).toBeNull();
  expect(within(written).queryByText(theirs)).toBeNull();
});

it('lists the first five of a large group and unfolds the rest in place', async () => {
  const user = userEvent.setup();
  const other = (number: number) => ({
    id: `t-${number}`,
    number,
    title: `Export fails ${number}`,
    company: 'Northwind',
    companyId: 'c-1',
    companyLogo: null,
    sameCompany: false,
    done: false,
    tasks: [],
  });
  const group = {
    suggestionId: 's-1',
    theme: 'Report export times out',
    reason: 'All spin, then fail.',
    confidence: 'certain',
    // Nine others report it: seven the viewer may see, two only counted.
    others: 9,
    own: { ...other(1), title: 'Exports fail for us' },
    tickets: [2, 3, 4, 5, 6, 7, 8].map(other),
  };
  render(vi.fn(apiFor({ groups: [group] })));
  const card = await screen.findByRole('region', {
    name: copy.sections.similar,
  });
  const list = within(card).getByRole('list', { name: copy.groupTickets });
  const titles = () =>
    within(list)
      .getAllByRole('listitem')
      .map((row) => row.textContent ?? '');
  // The first five of the others; the two past them wait behind the way to all of them.
  expect(titles()).toHaveLength(5);
  expect(within(list).queryByText('Export fails 7')).toBeNull();
  const unfold = within(card).getByRole('button', {
    name: copy.groupUnfold_other.replace('{{count}}', '2'),
  });
  expect(unfold).toHaveAttribute('aria-expanded', 'false');
  // Those the viewer may not see stay counted, unfolded or not.
  const unlisted = copy.groupUnlisted_other.replace('{{count}}', '2');
  expect(within(card).getByText(unlisted)).toBeTruthy();

  await user.click(unfold);
  expect(titles()).toHaveLength(7);
  expect(within(list).getByText('Export fails 8')).toBeTruthy();
  expect(within(card).getByText(unlisted)).toBeTruthy();
  // And folds back to the first five.
  await user.click(within(card).getByRole('button', { name: copy.groupFold }));
  expect(titles()).toHaveLength(5);
});

it('lets a colleague look for the same problem from the ticket’s own card of it, and says when the look found none', async () => {
  const api = apiFor({
    similar: { on: true, pending: false, at: null, found: null },
  });
  render(api);
  // The card stands with nothing found, as the ticket’s tasks do with none linked: not looked for yet, said so.
  expect(
    within(
      await screen.findByRole('region', { name: copy.sections.similar }),
    ).getByText(copy.similarNever),
  ).toBeTruthy();
  await userEvent
    .setup()
    .click(
      await screen.findByRole('button', { name: copy.actions.findSimilar }),
    );
  await waitFor(() =>
    expect(
      api.mock.calls.some(
        ([call]) =>
          call.method === 'POST' && call.path === 'tickets/t-1/agentSimilar',
      ),
    ).toBe(true),
  );
  cleanup();
  // On its way: the button waits. It still answers the pointer with its words, and a press asks for nothing.
  const onItsWay = apiFor({
    similar: { on: true, pending: true, at: null, found: null },
  });
  render(onItsWay);
  const waiting = await screen.findByRole('button', {
    name: copy.actions.findingSimilar,
  });
  expect(waiting.getAttribute('aria-disabled')).toBe('true');
  expect(waiting.hasAttribute('disabled')).toBe(false);
  const pointer = userEvent.setup();
  await pointer.hover(waiting);
  await waitFor(() =>
    expect(
      document.querySelector('[data-slot="tooltip-content"]')?.textContent,
    ).toBe(copy.actions.findingSimilar),
  );
  await pointer.click(waiting);
  expect(
    onItsWay.mock.calls.some(
      ([call]) =>
        call.method === 'POST' && call.path === 'tickets/t-1/agentSimilar',
    ),
  ).toBe(false);
  cleanup();
  // Queued behind the ticket's triage, whose tags it reads: it says so, rather than seeming under way already.
  render(
    apiFor({
      triagePending: true,
      similar: {
        on: true,
        pending: true,
        waiting: true,
        at: null,
        found: null,
      },
    }),
  );
  expect(
    await screen.findByRole('button', { name: copy.similarWaitingTriage }),
  ).toBeTruthy();
  expect(
    screen.queryByRole('button', { name: copy.actions.findingSimilar }),
  ).toBeNull();
  cleanup();
  // Looked, and nothing else reports it.
  render(
    apiFor({
      similar: {
        on: true,
        pending: false,
        at: new Date(Date.now() - 60_000).toISOString(),
        found: 0,
      },
    }),
  );
  const none = await screen.findByRole('region', {
    name: copy.sections.similar,
  });
  expect(within(none).getByText(copy.similarEmpty)).toBeTruthy();
  // When it looked, at the card's top, and asking again reads as another look.
  expect(none.querySelector('time')).toBeTruthy();
  expect(
    within(none).getByRole('button', { name: copy.similarAgain }),
  ).toBeTruthy();
  cleanup();
  // Off: no card of it at all.
  render(
    apiFor({ similar: { on: false, pending: false, at: null, found: null } }),
  );
  await screen.findByRole('region', { name: copy.panelTitle });
  expect(
    screen.queryByRole('button', { name: copy.actions.findSimilar }),
  ).toBeNull();
  expect(
    screen.queryByRole('region', { name: copy.sections.similar }),
  ).toBeNull();
  cleanup();

  // With a group found, looking again is on its card, beside when it was last looked for and the way to that look:
  // the later of the look that found the group and this ticket's own.
  const group = {
    suggestionId: 'g-1',
    runId: 'run-1',
    at: '2026-11-20T08:00:00.000Z',
    theme: 'Export times out',
    reason: 'Both spin, then fail.',
    confidence: 'certain',
    others: 1,
    tickets: [
      {
        id: 't-7',
        number: 7,
        title: 'Report will not download',
        company: null,
      },
    ],
  };
  const again = apiFor({
    groups: [group],
    similar: {
      on: true,
      pending: false,
      at: '2026-11-21T08:00:00.000Z',
      runId: 'run-2',
      found: 1,
    },
  });
  render(again);
  const card = await screen.findByRole('region', {
    name: copy.sections.similar,
  });
  expect(
    screen.queryByRole('button', { name: copy.actions.findSimilar }),
  ).toBeNull();
  expect(card.querySelector('time')?.getAttribute('datetime')).toBe(
    '2026-11-21T08:00:00.000Z',
  );
  expect(
    card.querySelector('a[data-agent-source]')?.getAttribute('href'),
  ).toContain('run-2');
  await userEvent
    .setup()
    .click(within(card).getByRole('button', { name: copy.similarAgain }));
  await waitFor(() =>
    expect(
      again.mock.calls.some(
        ([call]) =>
          call.method === 'POST' && call.path === 'tickets/t-1/agentSimilar',
      ),
    ).toBe(true),
  );
  const taking = { name: copy.groupRejectTicket.replace('{{number}}', '7') };
  expect(
    within(card).getByRole('button', taking).hasAttribute('disabled'),
  ).toBe(false);
  cleanup();
  // On its way: the button waits, and so does taking a ticket out of a group the look may change. Off: none.
  render(
    apiFor({
      groups: [group],
      similar: { on: true, pending: true, at: null, found: null },
    }),
  );
  expect(
    (
      await screen.findByRole('button', { name: copy.actions.findingSimilar })
    ).getAttribute('aria-disabled'),
  ).toBe('true');
  expect(screen.getByRole('button', taking).hasAttribute('disabled')).toBe(
    true,
  );
  cleanup();
  render(
    apiFor({
      groups: [group],
      similar: { on: false, pending: false, at: null, found: null },
    }),
  );
  await screen.findByText(group.theme);
  expect(screen.queryByRole('button', { name: copy.similarAgain })).toBeNull();
});

it('lists the tickets the look was not sure of, and tells the server what whoever handles the ticket says of each', async () => {
  const maybeSame = {
    runId: 'run-3',
    reason: 'Both slow; the cause may differ.',
    tickets: [
      {
        suggestionId: 'm-1',
        id: 't-7',
        number: 7,
        title: 'Report will not download',
        company: 'Acme',
        sameCompany: false,
        done: true,
      },
      {
        suggestionId: 'm-2',
        id: 't-9',
        number: 9,
        title: 'Export spins',
        company: null,
        sameCompany: false,
        done: false,
      },
    ],
  };
  const looked = {
    on: true,
    pending: false,
    at: '2026-11-21T08:00:00.000Z',
    runId: 'run-3',
    found: 0,
  };
  const api = apiFor({ maybeSame, similar: looked });
  render(api);
  // Leads, in no group: the card says what the look doubted and why, and not that nothing was found.
  const list = await screen.findByRole('group', { name: copy.maybeSame });
  expect(within(list).getByText(maybeSame.reason)).toBeTruthy();
  expect(within(list).getByText('Report will not download')).toBeTruthy();
  expect(within(list).getByText(copy.groupTicketDone)).toBeTruthy();
  expect(screen.queryByText(copy.similarEmpty)).toBeNull();
  const posted = (path: string) =>
    api.mock.calls.some(
      ([call]) => call.method === 'POST' && call.path === path,
    );
  const user = userEvent.setup();
  await user.click(
    within(list).getByRole('button', {
      name: copy.maybeSameConfirmTicket.replace('{{number}}', '7'),
    }),
  );
  // Either answer is asked for once more before it is sent: nothing is posted on the first press, and cancelling
  // sends nothing.
  const sure = await screen.findByRole('alertdialog', {
    name: copy.maybeSameConfirmAsk.title.replace('{{number}}', '7'),
  });
  expect(posted('tickets/t-1/agentMaybeSame/m-1/confirm')).toBe(false);
  await user.click(
    within(sure).getByRole('button', { name: copy.groupRejectConfirm.keep }),
  );
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  expect(posted('tickets/t-1/agentMaybeSame/m-1/confirm')).toBe(false);
  await user.click(
    within(list).getByRole('button', {
      name: copy.maybeSameConfirmTicket.replace('{{number}}', '7'),
    }),
  );
  await user.click(
    within(await screen.findByRole('alertdialog')).getByRole('button', {
      name: copy.maybeSameConfirmAsk.confirm,
    }),
  );
  await waitFor(() =>
    expect(posted('tickets/t-1/agentMaybeSame/m-1/confirm')).toBe(true),
  );
  await waitFor(() =>
    expect(
      screen
        .getByRole('button', {
          name: copy.maybeSameDismissTicket.replace('{{number}}', '9'),
        })
        .hasAttribute('disabled'),
    ).toBe(false),
  );
  await user.click(
    screen.getByRole('button', {
      name: copy.maybeSameDismissTicket.replace('{{number}}', '9'),
    }),
  );
  const unsure = await screen.findByRole('alertdialog', {
    name: copy.maybeSameDismissAsk.title.replace('{{number}}', '9'),
  });
  expect(posted('tickets/t-1/agentMaybeSame/m-2/dismiss')).toBe(false);
  await user.click(
    within(unsure).getByRole('button', {
      name: copy.maybeSameDismissAsk.confirm,
    }),
  );
  await waitFor(() =>
    expect(posted('tickets/t-1/agentMaybeSame/m-2/dismiss')).toBe(true),
  );
  cleanup();

  // Without the reason, for someone who may not see every ticket it speaks of, it says what kind of lead this is.
  render(
    apiFor({ maybeSame: { ...maybeSame, reason: null }, similar: looked }),
  );
  expect(
    within(
      await screen.findByRole('group', { name: copy.maybeSame }),
    ).getByText(copy.maybeSameHint),
  ).toBeTruthy();
  cleanup();

  // Someone who may not handle the ticket reads the leads and answers none; a look on its way holds the answers.
  render(apiFor({ maybeSame, similar: looked }), { handle: false });
  const read = await screen.findByRole('group', { name: copy.maybeSame });
  expect(within(read).queryAllByRole('button')).toEqual([]);
  cleanup();
  render(apiFor({ maybeSame, similar: { ...looked, pending: true } }));
  const held = await screen.findByRole('group', { name: copy.maybeSame });
  for (const button of within(held).getAllByRole('button'))
    expect(button.hasAttribute('disabled')).toBe(true);
});

it('offers to start the approval a customer’s request calls for, or to set it aside', async () => {
  const asked = {
    suggestionId: 'r-1',
    item: 'refund',
    amount: 1200,
    summary: 'Refund the doubled March fee.',
  };
  let dismissed = false;
  const api = vi.fn((call: ApiCall) => {
    if (call.path.endsWith('/reject')) {
      dismissed = true;
      return { data: { rejected: true } };
    }
    return apiFor({ request: dismissed ? null : asked })(call);
  });
  render(api);
  expect(
    await screen.findByText(
      copy.requestTitle.replace('{{item}}', enUS.approvals.items.refund),
    ),
  ).toBeTruthy();
  expect(screen.getByText(asked.summary)).toBeTruthy();
  expect(
    screen
      .getByRole('button', { name: copy.requestStart })
      .getAttribute('href'),
  ).toContain('new-approval');
  await userEvent
    .setup()
    .click(screen.getByRole('button', { name: copy.requestDismiss }));
  await waitFor(() =>
    expect(
      api.mock.calls.some(
        ([call]) => call.path === 'tickets/t-1/agentSuggestions/r-1/reject',
      ),
    ).toBe(true),
  );
  cleanup();
  render(apiFor({ request: asked }), { handle: false });
  await screen.findByText(asked.summary);
  expect(screen.queryByRole('button', { name: copy.requestStart })).toBeNull();
});

it('links the summary’s time to its process, and shows one being written again turning, with no word of it being out of date', async () => {
  const at = new Date(Date.now() - 60 * 60_000).toISOString();
  render(
    apiFor({
      summary: {
        state: 'ready',
        text: 'Uploads fail over 10 MB.',
        at,
        runId: 'run-s',
        trigger: 'person',
        authorizedBy: { id: 'u-1', name: 'Lee' },
        stale: true,
      },
      nextStep: {
        state: 'ready',
        at,
        runId: 'run-n',
        trigger: 'customerMessage',
        authorizedBy: null,
        stale: false,
        actions: [],
      },
    }),
  );
  expect(await screen.findByText('Uploads fail over 10 MB.')).toBeTruthy();
  const source = enUS.agentSource;
  // The time beside the heading opens its process.
  expect(
    screen
      .getByRole('link', { name: new RegExp(`^${source.view}: `, 'u') })
      .getAttribute('href'),
  ).toContain('agent-runs/run-s');
  // Out of date but not yet asked for again: nothing says so, and it can be written again.
  expect(screen.queryByText(copy.stale)).toBeNull();
  expect(screen.getByRole('button', { name: copy.summaryAgain })).toBeTruthy();
  cleanup();

  // Out of date, as the page asks for it again: the button turns, and still nothing says it is out of date.
  render(
    apiFor({
      summary: {
        state: 'needed',
        text: 'Uploads fail over 10 MB.',
        at,
        runId: 'run-s',
        trigger: 'timelineChanged',
        authorizedBy: null,
        stale: true,
      },
    }),
  );
  expect(await screen.findByText('Uploads fail over 10 MB.')).toBeTruthy();
  expect(screen.queryByText(copy.stale)).toBeNull();
  expect(
    screen.getByRole('button', { name: copy.summaryUpdating }),
  ).toBeTruthy();
});
