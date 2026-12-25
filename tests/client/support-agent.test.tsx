import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import AgentSettingsPage from '../../client/pages/support/agent/index.js';
import { InsightsThemes } from '../../client/pages/support/insights/themes.js';
import { AgentRunsTable } from '../../client/pages/support/agent/runs.js';
import {
  apiError,
  renderSupport,
  type Grants,
} from '../helpers/support-client.js';
import { expectFailureAbove } from '../helpers/form-failure.js';

afterEach(cleanup);

const copy = enUS.agentSettings;
const runs = enUS.agentRuns;
const lead: Grants = { 'resource:support.agent': ['read', 'update'] };
const reader: Grants = { 'resource:support.agent': ['read'] };
/** One card of the Agent settings, a form named by its title, holding its own Save. */
const card = (name: string) => within(screen.getByRole('form', { name }));

const services = [
  {
    name: 'deepseek',
    models: [{ value: 'deepseek-chat', label: 'DeepSeek · DeepSeek Chat' }],
  },
];

const bar = { sample: 30, unchangedPercent: 90 };
const trustFigures = (met: boolean) => ({
  ...bar,
  decided: 30,
  unchanged: met ? 28 : 20,
  met,
});

function settingsApi(
  given: {
    enabled: boolean;
    model: unknown;
    triage?: string;
    nextStep?: string;
    customerAgent?: string;
  } = {
    enabled: false,
    model: null,
    triage: 'suggest',
    nextStep: 'on',
  },
  options: {
    services?: typeof services;
    onSave?: () => unknown;
    trustMet?: boolean;
  } = {},
) {
  // The server answers every value, merged over its defaults.
  const values = {
    customerAgent: 'off',
    grouping: 'suggest',
    insights: 'on',
    translate: 'on',
    workingLanguage: 'zh-CN',
    customerTrust: bar,
    ...given,
  };
  return vi.fn((call: ApiCall) => {
    if (call.path === 'supportAgentTrust')
      return { data: trustFigures(options.trustMet ?? false) };
    if (call.path === 'supportEvalSets')
      // Triage has a set, the look for the same problem two, and translating none.
      return {
        data: [
          { evalSet: 'ticket-triage', skill: 'ticket-triage', cases: 8 },
          { evalSet: 'ticket-grouping', skill: 'ticket-grouping', cases: 12 },
          {
            evalSet: 'group-brief',
            skill: 'group-brief',
            cases: 1,
          },
          // A set of something no capability's card names is not shown on any.
          { evalSet: 'ticket-assistant', skill: 'ticket-assistant', cases: 9 },
        ],
      };
    if (call.path === 'supportAgentSkills')
      // The library has a place for every skill but the weekly insight's, as when someone deleted it there.
      return {
        data: [
          'ticket-triage',
          'translation',
          'ticket-brief',
          'ticket-investigation',
          'ticket-grouping',
          'auto-reply',
        ].map((slug) => ({
          slug,
          skillId: `id-${slug}`,
          // The library names a skill itself; someone renamed the triage there.
          name: slug === 'ticket-triage' ? 'Triage, renamed' : slug,
        })),
      };
    if (call.path === 'supportSettings/agent' && call.method === 'PUT')
      // Saved as sent, as the server answers.
      return (
        options.onSave?.() ?? {
          data: {
            version: 2,
            values: (call.json as { values: unknown }).values,
          },
        }
      );
    if (call.path === 'supportSettings/agent')
      return { data: { version: 1, values } };
    if (call.path === 'supportAgentStats')
      return {
        data: [
          // Triage set four tags itself; a person took one off.
          {
            action: 'addTag',
            pending: 0,
            accepted: 0,
            edited: 0,
            rejected: 1,
            expired: 0,
            sent: 3,
          },
          {
            action: 'setPriority',
            pending: 0,
            accepted: 0,
            edited: 0,
            rejected: 0,
            expired: 0,
            sent: 0,
          },
          // A draft waits for a person, who sends it as written, changed, or not at all.
          {
            action: 'draftReply',
            pending: 1,
            accepted: 2,
            edited: 1,
            rejected: 1,
            expired: 2,
            sent: 0,
          },
          // The look for the same problem grouped four tickets and one was taken out; of what it was not sure of,
          // people said three were the same problem and one was not, and two wait.
          {
            action: 'linkTask',
            pending: 0,
            accepted: 3,
            edited: 0,
            rejected: 1,
            expired: 0,
            sent: 0,
          },
          {
            action: 'maybeSame',
            pending: 2,
            accepted: 3,
            edited: 0,
            rejected: 1,
            expired: 0,
            sent: 0,
          },
        ],
      };
    if (call.path.startsWith('agents/models'))
      return { data: options.services ?? services };
    throw new Error(`Unexpected call: ${call.path}`);
  });
}

it('is on by default, and says over the page that nothing works until a model is chosen, and where ticket content goes', async () => {
  const api = settingsApi({ enabled: true, model: null });
  await renderSupport(<AgentSettingsPage />, { api, grants: lead });

  expect(await screen.findByText(copy.enabledHint)).toBeTruthy();
  // The switch stands on the page's heading, outside the parts that save, and is on.
  const toggle = screen.getByRole('switch', { name: copy.enabled });
  expect(toggle.closest('form')).toBeNull();
  expect(toggle.getAttribute('aria-checked')).toBe('true');
  // With models to choose from, the banner says to choose one below, and leads nowhere else.
  const banner = screen.getByRole('alert');
  expect(within(banner).getByText(copy.noModel.title)).toBeTruthy();
  expect(within(banner).getByText(copy.noModel.choose)).toBeTruthy();
  expect(
    within(banner).queryByRole('button', { name: copy.noModel.configure }),
  ).toBeNull();
});

it('leads whoever may set up model services to them when there are none, and shows no banner once a model is chosen', async () => {
  const none = settingsApi({ enabled: true, model: null }, { services: [] });
  await renderSupport(<AgentSettingsPage />, {
    api: none,
    grants: { ...lead, 'resource:agents.services': ['read'] },
  });
  // The way to the model services shows once what the viewer may open has loaded, which can come after the banner
  // itself: wait for it rather than reading the banner the moment it appears.
  const configure = await screen.findByRole('button', {
    name: copy.noModel.configure,
  });
  const banner = configure.closest<HTMLElement>('[role="alert"]');
  if (!banner) throw new Error('The way to the model services is in no alert.');
  expect(within(banner).getByText(copy.noModel.add)).toBeTruthy();
  expect(configure.getAttribute('href')).toMatch(/\/settings\/models$/u);
  cleanup();

  await renderSupport(<AgentSettingsPage />, {
    api: settingsApi({
      enabled: true,
      model: {
        modelService: services[0]!.name,
        model: services[0]!.models[0]!.value,
      },
    }),
    grants: lead,
  });
  await screen.findByText(copy.enabledHint);
  expect(screen.queryByText(copy.noModel.title)).toBeNull();
});

it('says the chosen model is not available once no service offers it any more, as when its service is turned off', async () => {
  await renderSupport(<AgentSettingsPage />, {
    api: settingsApi(
      { enabled: true, model: { modelService: 'ollama', model: 'gone' } },
      { services: [] },
    ),
    grants: lead,
  });
  const banner = await screen.findByRole('alert');
  expect(within(banner).getByText(copy.noModel.unavailable)).toBeTruthy();
  expect(within(banner).getByText(copy.noModel.add)).toBeTruthy();
});

it('says under each thing the agent does which skill it follows, by the library’s name for it and linked there, how it is carried out and when it runs', async () => {
  const api = settingsApi({ enabled: true });
  renderSupport(<AgentSettingsPage />, { api, grants: lead });
  await screen.findByRole('switch', { name: copy.triage });
  const factsOf = (capability: string) => {
    const line = document.querySelector(
      `[data-capability-facts="${capability}"]`,
    );
    if (!(line instanceof HTMLElement)) throw new Error(capability);
    return line;
  };
  // One call to the model, with the skill opening in a drawer over the page as the skill library shows it, under the
  // name it has there, so the name clicked is the name found.
  const triage = factsOf('triage');
  await waitFor(() =>
    expect(
      within(triage)
        .getByRole('link', { name: 'Triage, renamed' })
        .getAttribute('href'),
    ).toMatch(/\/skills\/id-ticket-triage$/u),
  );
  // What it does is the list's first row, under the card's name, and not a paragraph of its own.
  expect(within(triage).getByText(copy.facts.labels.description)).toBeTruthy();
  expect(triage.querySelector('dd')!.textContent).toBe(copy.triageHint);
  expect(triage.textContent).toContain(copy.facts.modes.call);
  expect(triage.textContent).toContain(copy.facts.when.triage);
  const skillRow = within(triage).getByRole('link', {
    name: 'Triage, renamed',
  }).parentElement!;
  // Which version is followed is not said here; what follows the name on its line is its eval set.
  expect(skillRow.dataset.skill).toBe('ticket-triage');
  expect(skillRow.firstElementChild!.textContent).toBe('Triage, renamed');
  // Translating either way follows one skill.
  expect(
    [...factsOf('translate').querySelectorAll('[data-skill]')].map(
      (line) => line.firstElementChild!.textContent,
    ),
  ).toEqual(['translation']);
  // What looks things up before answering says so: the investigation and replying to the customer.
  for (const capability of ['investigation', 'customerAgent'] as const) {
    expect(factsOf(capability).textContent).toContain(copy.facts.modes.run);
    expect(factsOf(capability).textContent).toContain(
      copy.facts.when[capability],
    );
  }
  // Every capability has the row, each naming the way it is carried out and no more.
  for (const capability of Object.keys(copy.facts.when)) {
    const row = factsOf(capability);
    const run = [
      'investigation',
      'customerAgent',
      'draft',
      'gapAdvice',
      'assistant',
    ].includes(capability);
    expect(within(row).getByText(copy.facts.labels.skill)).toBeTruthy();
    const mode = within(row).getByText(copy.facts.modes[run ? 'run' : 'call']);
    expect(mode.textContent).toBe(copy.facts.modes[run ? 'run' : 'call']);
  }
  // The eval set that checks a skill stands after it on its line, by its size, opening in a drawer over the page as
  // the skill does: a set follows its skill, so the card has no row of eval sets.
  const setsOf = (slug: string) => {
    const sets = document.querySelector(`[data-skill-eval-sets="${slug}"]`);
    if (!(sets instanceof HTMLElement)) throw new Error(slug);
    return sets;
  };
  expect(within(triage).getAllByText(copy.facts.labels.evalSet).length).toBe(1);
  await waitFor(() =>
    expect(
      within(setsOf('ticket-triage'))
        .getByRole('link', { name: '8 cases' })
        .getAttribute('href'),
    ).toBe('/evals/ticket-triage'),
  );
  expect(setsOf('ticket-triage').textContent).toBe(
    `${copy.facts.labels.evalSet}8 cases`,
  );
  // Each of two skills has its own set beside it, which needs no name there.
  expect(setsOf('ticket-grouping').textContent).toBe(
    `${copy.facts.labels.evalSet}12 cases`,
  );
  expect(setsOf('group-brief').textContent).toBe(
    `${copy.facts.labels.evalSet}1 case`,
  );
  // A skill no set checks says so.
  expect(setsOf('translation').textContent).toBe(
    `${copy.facts.labels.evalSet}${copy.facts.noEvalSet}`,
  );
  // The rules for writing to a customer stand on both cards that write to one, checked with the reply's own skill.
  for (const capability of ['draft', 'customerAgent'] as const) {
    const line = factsOf(capability).querySelector(
      '[data-skill="customer-voice"]',
    );
    expect(line?.textContent).toContain(
      `${copy.facts.labels.evalSet}${copy.facts.evalWithReply}`,
    );
  }
  // A skill the library has no place for is named as it was shipped, without a link.
  const insights = within(factsOf('insights'));
  expect(insights.getByText('weekly-insight').closest('a')).toBeNull();
});

it('turns triage on or off with one switch, saying that it sets tags and priority itself', async () => {
  const api = settingsApi({ triage: 'auto' });
  renderSupport(<AgentSettingsPage />, { api, grants: lead });
  const triage = await screen.findByRole('switch', { name: copy.triage });
  expect(triage.getAttribute('aria-checked')).toBe('true');
  expect(screen.getByText(copy.triageHint)).toBeTruthy();
  const user = userEvent.setup();
  await user.click(triage);
  await user.click(
    card(copy.sections.capabilities).getByRole('button', { name: copy.save }),
  );
  await waitFor(() =>
    expect(
      api.mock.calls.find(([call]) => call.method === 'PUT')?.[0].json,
    ).toMatchObject({ values: { triage: 'off' } }),
  );
});

it('turns the agent on at once, with the model and the version it read, and asks before turning it off', async () => {
  const model = { modelService: 'deepseek', model: 'deepseek-chat' };
  const api = settingsApi({
    enabled: false,
    model,
    triage: 'suggest',
    nextStep: 'on',
  });
  renderSupport(<AgentSettingsPage />, { api, grants: lead });
  const user = userEvent.setup();

  const toggle = await screen.findByRole('switch', { name: copy.enabled });
  await user.click(toggle);

  // No Save: the switch sends what is saved with the agent on, and nothing else.
  await waitFor(() => {
    const saved = api.mock.calls.find(([call]) => call.method === 'PUT');
    expect(saved?.[0].json).toEqual({
      version: 1,
      values: {
        enabled: true,
        model,
        triage: 'suggest',
        nextStep: 'on',
        customerAgent: 'off',
        grouping: 'suggest',
        insights: 'on',
        translate: 'on',
        workingLanguage: 'zh-CN',
        customerTrust: bar,
      },
    });
  });
  await waitFor(() => expect(toggle.getAttribute('aria-checked')).toBe('true'));

  // Off stops everything it does, so it asks first, and stays on after Cancel.
  await user.click(toggle);
  const asking = await screen.findByRole('alertdialog', {
    name: copy.turnOff.title,
  });
  expect(within(asking).getByText(copy.turnOff.description)).toBeTruthy();
  await user.click(within(asking).getByRole('button', { name: 'Cancel' }));
  expect(toggle.getAttribute('aria-checked')).toBe('true');
  expect(api.mock.calls.filter(([call]) => call.method === 'PUT')).toHaveLength(
    1,
  );
  await user.click(toggle);
  await user.click(
    within(
      await screen.findByRole('alertdialog', { name: copy.turnOff.title }),
    ).getByRole('button', { name: copy.turnOff.confirm }),
  );
  await waitFor(() => {
    const puts = api.mock.calls.filter(([call]) => call.method === 'PUT');
    expect(puts[1]?.[0].json).toMatchObject({
      version: 2,
      values: { enabled: false, model },
    });
  });
});

it('saves the background with the basics, counting up to its 4000-character limit', async () => {
  const model = { modelService: 'deepseek', model: 'deepseek-chat' };
  const api = settingsApi({ enabled: true, model, background: 'Old' });
  renderSupport(<AgentSettingsPage />, { api, grants: lead });
  const user = userEvent.setup();

  const box = (await screen.findByRole('textbox', {
    name: copy.background,
  })) as HTMLTextAreaElement;
  expect(box.value).toBe('Old');
  expect(box.maxLength).toBe(4000);
  expect(screen.getByText('3 / 4000')).toBeTruthy();
  await user.clear(box);
  await user.type(box, 'We sell NocoBase 2.x.');
  expect(screen.getByText('21 / 4000')).toBeTruthy();
  await user.click(
    card(copy.sections.basics).getByRole('button', { name: copy.save }),
  );

  await waitFor(() => {
    const saved = api.mock.calls.find(([call]) => call.method === 'PUT');
    expect(
      (saved![0].json as { values: { background: string } }).values.background,
    ).toBe('We sell NocoBase 2.x.');
  });
});

it('saves each card on its own, leaving what is being changed in another as it is', async () => {
  const model = { modelService: 'deepseek', model: 'deepseek-chat' };
  const api = settingsApi({ enabled: true, model, nextStep: 'on' });
  renderSupport(<AgentSettingsPage />, { api, grants: lead });
  const user = userEvent.setup();

  // Save waits for a change in its own card.
  const basicsSave = (
    await screen.findByRole('form', { name: copy.sections.basics })
  ).querySelector('button[type=submit]')!;
  expect(basicsSave.hasAttribute('disabled')).toBe(true);

  const box = screen.getByRole('textbox', {
    name: copy.background,
  }) as HTMLTextAreaElement;
  await user.type(box, 'We sell NocoBase.');
  await user.click(screen.getByRole('switch', { name: copy.insights }));
  await user.click(
    card(copy.sections.capabilities).getByRole('button', { name: copy.save }),
  );
  await waitFor(() => {
    const saved = api.mock.calls.find(([call]) => call.method === 'PUT');
    // The capabilities' change, over what is saved: what is being typed in the basics is not sent.
    expect(saved?.[0].json).toMatchObject({
      version: 1,
      values: { insights: 'off' },
    });
    expect(
      (saved![0].json as { values: { background?: string } }).values.background,
    ).toBeUndefined();
  });
  // The other card keeps its change, still to save, now over the new version.
  expect(box.value).toBe('We sell NocoBase.');
  await user.click(
    card(copy.sections.basics).getByRole('button', { name: copy.save }),
  );
  await waitFor(() => {
    const puts = api.mock.calls.filter(([call]) => call.method === 'PUT');
    expect(puts[1]?.[0].json).toMatchObject({
      version: 2,
      values: { insights: 'off', background: 'We sell NocoBase.' },
    });
  });
});

it('tells who has no model yet to add a service, and who may only read cannot change anything', async () => {
  const api = settingsApi(undefined, { services: [] });
  renderSupport(<AgentSettingsPage />, { api, grants: reader });

  expect(await screen.findByText(copy.noModels)).toBeTruthy();
  // Whether the agent is on reads as text to who may not change it.
  expect(screen.queryByRole('switch', { name: copy.enabled })).toBeNull();
  expect(screen.getByText(copy.enabled)).toBeTruthy();
  expect(screen.queryByRole('button', { name: copy.save })).toBeNull();
});

it('lists what a capability’s agent did, what came of it and why it failed', async () => {
  const api = vi.fn(() => ({
    data: [
      {
        id: 'r-1',
        capability: 'triage',
        status: 'succeeded',
        ticket: { id: 't-1', number: 1024, title: 'Cannot sign in' },
        authorizedBy: { id: 'u-1', name: 'Lead' },
        // Somebody asked for it.
        trigger: 'person',
        model: 'deepseek-chat',
        attempts: 1,
        failureCode: null,
        result: {
          tags: [{ id: 'tag-1', name: 'Outage', color: 'red' }],
          priority: 'high',
          reason: 'The customer cannot sign in.',
        },
        // What a person took back of it, which the server always answers.
        changed: [],
        createdAt: '2026-11-07T08:00:00.000Z',
        finishedAt: '2026-11-07T08:00:02.000Z',
      },
      {
        id: 'r-2',
        capability: 'triage',
        status: 'failed',
        ticket: null,
        // It ran by itself, on the word of whoever saved the settings last.
        authorizedBy: { id: 'u-2', name: 'Admin' },
        trigger: 'ticketCreated',
        model: 'deepseek-chat',
        attempts: 1,
        failureCode: 'auth',
        result: null,
        changed: [],
        createdAt: '2026-11-07T08:00:00.000Z',
        finishedAt: '2026-11-07T08:00:02.000Z',
      },
    ],
    meta: { total: 2 },
  }));
  renderSupport(<AgentRunsTable capabilities={['triage']} />, {
    api,
    grants: reader,
  });

  expect(await screen.findByText(/Cannot sign in/)).toBeTruthy();
  expect(screen.getByText('Outage')).toBeTruthy();
  // Who started a run stands over when, in one column: the person who asked for it, or that it ran by itself,
  // not the name of whoever's settings it ran on.
  expect(screen.getByRole('columnheader', { name: runs.started })).toBeTruthy();
  expect(
    document.querySelector('[data-run-started="r-1"]')!.firstElementChild!
      .textContent,
  ).toBe('Lead');
  expect(
    document.querySelector('[data-run-started="r-2"]')!.firstElementChild!
      .textContent,
  ).toBe(runs.automatic);
  expect(screen.queryByText('Admin')).toBeNull();
  expect(
    document.querySelector('[data-run-started="r-1"]')!.children.length,
  ).toBe(2);
  expect(screen.getByText(runs.statuses.failed)).toBeTruthy();
  expect(screen.getByText(runs.failure.auth)).toBeTruthy();
  expect(screen.getByText(runs.ticketGone)).toBeTruthy();
  // One capability's runs, as its page on Agent settings asks for them.
  expect(
    (
      api.mock.calls as unknown as [
        { path: string; query?: Record<string, unknown> },
      ][]
    ).some(
      ([call]) =>
        call.path === 'supportAgentRuns' && call.query?.capability === 'triage',
    ),
  ).toBe(true);
});

it('names each run by its skill and version, also where a capability’s page holds more than one kind of run', async () => {
  const run = (id: string, capability: string, skillVersion: string) => ({
    id,
    capability,
    status: 'succeeded',
    ticket: null,
    authorizedBy: null,
    trigger: 'ticketCreated',
    model: 'deepseek-chat',
    skillVersion,
    attempts: 1,
    failureCode: null,
    result: null,
    changed: [],
    createdAt: '2026-11-07T08:00:00.000Z',
    finishedAt: '2026-11-07T08:00:02.000Z',
  });
  const api = vi.fn(() => ({
    data: [
      run('r-1', 'grouping', 'v12'),
      // Followed as shipped, with no version in the library.
      {
        ...run('r-2', 'groupBrief', 'a1b2c3d4e5f6'),
        result: {
          group: {
            theme: 'Reminders sent twice',
            tickets: [{ number: 61 }, { number: 72 }],
          },
          kept: true,
        },
      },
    ],
    meta: { total: 2 },
  }));
  renderSupport(<AgentRunsTable capabilities={['grouping', 'groupBrief']} />, {
    api,
    grants: reader,
  });
  expect(await screen.findByText('ticket-grouping')).toBeTruthy();
  expect(
    screen.getByRole('columnheader', { name: runs.skillVersionColumn }),
  ).toBeTruthy();
  expect(screen.getByText('v12')).toBeTruthy();
  expect(screen.getByText('group-brief')).toBeTruthy();
  expect(screen.getByText(runs.shipped)).toBeTruthy();
  // A group's description is listed by its group, and says when the one there still fitted.
  expect(
    screen.getByText(
      runs.groupWith
        .replace('{{theme}}', 'Reminders sent twice')
        .replace('{{count}}', '2')
        .replace('{{tickets}}', '#61, #72'),
    ),
  ).toBeTruthy();
  expect(screen.getByText(runs.kept)).toBeTruthy();
});

it('says what each translation run did: the customer’s language and whether it was translated, the language an acknowledgement goes in, and the language a reply was put into', async () => {
  const run = (
    id: string,
    capability: string,
    result: Record<string, unknown>,
  ) => ({
    id,
    capability,
    status: 'succeeded',
    ticket: null,
    authorizedBy: null,
    trigger: 'ticketCreated',
    model: 'deepseek-chat',
    skillVersion: 'v5',
    attempts: 1,
    failureCode: null,
    result,
    changed: [],
    createdAt: '2026-11-07T08:00:00.000Z',
    finishedAt: '2026-11-07T08:00:02.000Z',
  });
  const api = vi.fn(() => ({
    data: [
      run('r-1', 'translate', { language: 'en', requested: null }),
      run('r-2', 'translate', {
        language: 'ja',
        requested: null,
        text: 'The export fails.',
      }),
      run('r-3', 'translateAck', { language: 'ja', requested: null }),
      run('r-4', 'translateReply', { text: '修正しました。', target: 'ja' }),
    ],
    meta: { total: 4 },
  }));
  renderSupport(
    <AgentRunsTable
      capabilities={['translate', 'translateReply', 'translateAck']}
    />,
    { api, grants: reader },
  );
  const translation = runs.translation;
  expect(
    await screen.findByText(
      `${translation.language.replace('{{language}}', 'English')} · ${translation.notNeeded}`,
    ),
  ).toBeTruthy();
  expect(
    screen.getByText(
      `${translation.language.replace('{{language}}', 'Japanese')} · ${translation.translated}The export fails.`,
    ),
  ).toBeTruthy();
  expect(
    screen.getByText(translation.ack.replace('{{language}}', 'Japanese')),
  ).toBeTruthy();
  expect(
    screen.getByText(
      `${translation.replyInto.replace('{{language}}', 'Japanese')}修正しました。`,
    ),
  ).toBeTruthy();
});

it('says on each capability’s card how people answered its work, with no table of the figures after the cards', async () => {
  renderSupport(<AgentSettingsPage />, { api: settingsApi(), grants: lead });
  // The last row of a card: its rate where people answer its work, then the way to its runs.
  const runsRow = (capability: string) =>
    document.querySelector(`[data-capability-runs="${capability}"]`)!;
  const rateOf = (capability: string) =>
    document.querySelector(`[data-capability-acceptance="${capability}"]`)
      ?.textContent;
  const linkOf = (capability: string) =>
    within(runsRow(capability) as HTMLElement)
      .getByRole('link', { name: copy.facts.runs })
      .getAttribute('href');
  const accepted = copy.facts.labels.acceptance;
  // Nobody accepts what triage sets itself: three of the four tags still stand, which is what tells how it did.
  // Its tags and priorities are one rate; each one's own figure is on the page the line ends with.
  await waitFor(() => expect(rateOf('triage')).toBe(`${accepted}75%`));
  expect(runsRow('triage').textContent).toBe(
    `${accepted}75%${copy.facts.runs}`,
  );
  expect(linkOf('triage')).toContain('results/triage');
  // A draft is counted by what people decided of it; pending and overtaken ones are left out. It has a switch, so a
  // team can keep from using it; its page has its figure and its runs.
  expect(rateOf('draft')).toBe(`${accepted}50%`);
  expect(linkOf('draft')).toContain('results/draft');
  expect(screen.getByRole('switch', { name: copy.draft })).toBeTruthy();
  // The advice on filling knowledge gaps, a card of its own, is switched as a draft is.
  expect(screen.getByRole('switch', { name: copy.gapAdvice })).toBeTruthy();
  // The look for the same problem says what it grouped; what it was not sure of is on its page.
  expect(rateOf('grouping')).toBe(`${accepted}75%`);
  expect(linkOf('grouping')).toContain('results/similar');
  // What nobody answers has no rate: a ticket's summary says its next step in words, with nothing to answer.
  // Its last row is the way to its runs alone, every card having a page of its own.
  for (const capability of [
    'investigation',
    'translate',
    'insights',
    'nextStep',
  ]) {
    expect(rateOf(capability)).toBeUndefined();
    expect(runsRow(capability).textContent).toBe(copy.facts.runs);
    expect(linkOf(capability)).toContain(`results/${capability}`);
  }
  // The figures are on the cards alone: only the two parts that save have a title.
  expect(
    screen.getAllByRole('heading', { level: 2 }).map((one) => one.textContent),
  ).toEqual([copy.sections.basics, copy.sections.capabilities]);
});

it('lists everything the one agent can do in one card, replying to the customer among it and marked as facing the customer', async () => {
  const model = { modelService: 'deepseek', model: 'deepseek-chat' };
  renderSupport(<AgentSettingsPage />, {
    api: settingsApi({ enabled: true, model }),
    grants: lead,
  });
  await screen.findByRole('form', { name: copy.sections.capabilities });
  // Two cards save: the basics every capability shares, and the capabilities.
  expect(screen.getAllByRole('form').length).toBe(2);
  const list = card(copy.sections.capabilities);
  // A part has its title and no line under it.
  expect(document.querySelectorAll('form > p, form > div > p').length).toBe(0);
  for (const name of [
    copy.triage,
    copy.grouping,
    copy.investigation,
    copy.translate,
    copy.nextStep,
    copy.insights,
    copy.draft,
    copy.gapAdvice,
    copy.assistant,
  ])
    expect(list.getByRole('switch', { name })).toBeTruthy();
  // The assistant's answers are each colleague's own conversation: its card has no runs page.
  expect(
    document.querySelector('[data-capability-runs="assistant"]'),
  ).toBeNull();
  expect(
    document.querySelector('[data-capability-runs="draft"]'),
  ).not.toBeNull();
  // A level in place of a switch, named as the capability is, with the one mark of its kind on the page.
  expect(list.getByRole('combobox', { name: copy.customerAgent })).toBeTruthy();
  expect(list.getAllByText(copy.customerFacing).length).toBe(1);
  expect(list.getByText(copy.customerAgentHint)).toBeTruthy();
});

it('offers sending directly only once the figures meet the bar, and says how far they are', async () => {
  const model = { modelService: 'deepseek', model: 'deepseek-chat' };
  const short = settingsApi({ enabled: true, model });
  renderSupport(<AgentSettingsPage />, { api: short, grants: lead });
  const user = userEvent.setup();

  expect(await screen.findByText(copy.trust.notYet)).toBeTruthy();
  expect(screen.getByText('67% / 90%')).toBeTruthy();
  await user.click(screen.getByRole('combobox', { name: copy.customerAgent }));
  expect(
    (
      await screen.findByRole('option', {
        name: new RegExp(`^${copy.customerLevels.auto}`),
      })
    ).getAttribute('aria-disabled'),
  ).toBe('true');
  cleanup();

  const met = settingsApi({ enabled: true, model }, { trustMet: true });
  renderSupport(<AgentSettingsPage />, { api: met, grants: lead });
  expect(await screen.findByText(copy.trust.met)).toBeTruthy();
  await user.click(screen.getByRole('combobox', { name: copy.customerAgent }));
  await user.click(
    await screen.findByRole('option', {
      name: new RegExp(`^${copy.customerLevels.auto}`),
    }),
  );
  await user.click(
    card(copy.sections.capabilities).getByRole('button', { name: copy.save }),
  );
  await waitFor(() => {
    const saved = met.mock.calls.find(([call]) => call.method === 'PUT');
    expect(saved?.[0].json).toMatchObject({
      values: { customerAgent: 'auto', customerTrust: bar },
    });
  });
});

it('asks for the bar to send directly only once replying to the customer works', async () => {
  const model = { modelService: 'deepseek', model: 'deepseek-chat' };
  renderSupport(<AgentSettingsPage />, {
    api: settingsApi({ enabled: true, model }),
    grants: lead,
  });
  const user = userEvent.setup();

  // Off: how far the figures are is said, with nothing to set.
  expect(await screen.findByText(copy.trust.notYet)).toBeTruthy();
  expect(screen.queryByLabelText(copy.trust.sample)).toBeNull();
  await user.click(screen.getByRole('combobox', { name: copy.customerAgent }));
  await user.click(
    await screen.findByRole('option', {
      name: new RegExp(`^${copy.customerLevels.suggest}`),
    }),
  );
  expect(screen.getByLabelText(copy.trust.sample)).toBeTruthy();
  expect(screen.getByLabelText(copy.trust.percent)).toBeTruthy();
});

it('says when sending was turned on but the figures have since fallen, and when the server refuses it', async () => {
  const model = { modelService: 'deepseek', model: 'deepseek-chat' };
  renderSupport(<AgentSettingsPage />, {
    api: settingsApi({ enabled: true, model, customerAgent: 'auto' }),
    grants: lead,
  });
  expect(await screen.findByText(copy.trust.fellBack)).toBeTruthy();
  cleanup();

  const refused = settingsApi(
    { enabled: true, model },
    {
      trustMet: true,
      onSave: () => apiError(400, 'AGENT_TRUST_NOT_MET'),
    },
  );
  renderSupport(<AgentSettingsPage />, { api: refused, grants: lead });
  const user = userEvent.setup();
  await user.click(
    await screen.findByRole('combobox', { name: copy.customerAgent }),
  );
  await user.click(
    await screen.findByRole('option', {
      name: new RegExp(`^${copy.customerLevels.auto}`),
    }),
  );
  await user.click(
    card(copy.sections.capabilities).getByRole('button', { name: copy.save }),
  );
  expect(await screen.findByText(copy.trust.notMet)).toBeTruthy();
});

it('shows each week with its themes, linked tickets and the customers whose tickets jumped', async () => {
  const insights = enUS.agentInsights;
  const api = vi.fn((_call: ApiCall) => ({
    data: [
      {
        id: 'w-1',
        periodStart: '2026-11-01T00:00:00.000Z',
        periodEnd: '2026-11-08T00:00:00.000Z',
        tickets: 12,
        previousTickets: 8,
        themes: [
          {
            theme: 'Export times out',
            note: 'A help article would answer most.',
            tickets: [
              { id: 't-1', number: 1024, title: 'Export' },
              { id: 't-2', number: 1025, title: 'Download' },
            ],
          },
        ],
        spikes: [
          {
            company: { id: 'c-1', name: 'Harbour Freight' },
            tickets: 6,
            usual: 1.5,
          },
        ],
        createdAt: '2026-11-08T00:00:00.000Z',
      },
    ],
    meta: { total: 1, page: 1, pageSize: 8 },
  }));
  renderSupport(<InsightsThemes />, { api, grants: reader });

  // A theme by its name, with how many tickets beside it.
  const theme = (await screen.findByText('Export times out')).closest('li')!;
  expect(theme.textContent).toMatch(/^2/u);
  expect(screen.getByText('A help article would answer most.')).toBeTruthy();
  expect(
    screen.getByText(
      insights.count_other
        .replace('{{count}}', '12')
        .replace('{{previous}}', '8'),
    ),
  ).toBeTruthy();
  expect(
    screen.getByRole('link', { name: 'Harbour Freight' }).getAttribute('href'),
  ).toContain('/companies/c-1');
  expect(screen.getAllByRole('link', { name: /1024|1025/ })).toHaveLength(2);
});

it('offers investigating new tickets among the capabilities, on unless turned off, saying what it looks up', async () => {
  const model = { modelService: 'deepseek', model: 'deepseek-chat' };
  const api = settingsApi({ enabled: true, model, nextStep: 'on' });
  renderSupport(<AgentSettingsPage />, { api, grants: lead });
  const user = userEvent.setup();
  await screen.findByRole('form', { name: copy.sections.capabilities });
  const toggle = card(copy.sections.capabilities).getByRole('switch', {
    name: copy.investigation,
  });
  // An older record has no value: on, as the server reads it.
  expect(toggle.getAttribute('aria-checked')).toBe('true');
  expect(screen.getByText(copy.investigationHint)).toBeTruthy();
  await user.click(toggle);
  await user.click(
    card(copy.sections.capabilities).getByRole('button', { name: copy.save }),
  );
  await waitFor(() =>
    expect(
      api.mock.calls.find(([call]) => call.method === 'PUT')?.[0].json,
    ).toMatchObject({ values: { investigation: 'off' } }),
  );
});

it('asks before leaving with a change not saved, and says a failed save above the fields', async () => {
  const model = { modelService: 'deepseek', model: 'deepseek-chat' };
  renderSupport(
    <>
      <Link to='/elsewhere'>Elsewhere</Link>
      <Routes>
        <Route path='/agent-settings' element={<AgentSettingsPage />} />
        <Route path='/elsewhere' element={<p>Another page</p>} />
      </Routes>
    </>,
    {
      api: settingsApi(
        { enabled: true, model },
        { onSave: () => apiError(400) },
      ),
      grants: lead,
      route: '/agent-settings',
    },
  );
  const user = userEvent.setup();
  const box = await screen.findByRole('textbox', { name: copy.background });
  await user.type(box, 'We sell printers.');
  await user.click(
    card(copy.sections.basics).getByRole('button', { name: copy.save }),
  );
  expectFailureAbove(
    await screen.findByText(enUS.supportEdit.saveFailed),
    card(copy.sections.basics).getAllByRole('combobox')[0]!,
  );
  await user.click(screen.getByRole('link', { name: 'Elsewhere' }));
  const question = within(await screen.findByRole('alertdialog'));
  expect(screen.queryByText('Another page')).toBeNull();
  await user.click(
    question.getByRole('button', { name: enUS.settings.confirm }),
  );
  expect(await screen.findByText('Another page')).toBeTruthy();
});
