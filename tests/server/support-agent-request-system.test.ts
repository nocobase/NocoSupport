import { expect, test } from 'vitest';

import { agentRequestSystem } from '../../server/providers/support-agents/request-system.js';

const teamEnglish =
  "The team's working language is English (`en`). Write what the answer tells the team in English, whatever language the ticket, the instructions above or the examples are in; anything addressed to the customer stays in the customer's language. JSON keys and ids stay as they are.";
const customerEnglish =
  "The customer's language is English (`en`). Write what is addressed to the customer in English, whatever language the ticket, the instructions above or the examples are in.";

test('team capabilities preserve the existing wording, suffix position and precedence over customer language', () => {
  for (const capability of [
    'triage',
    'summary',
    'nextStep',
    'grouping',
    'insight',
    'review',
  ])
    expect(agentRequestSystem('skill\n\nrules', capability, 'en', 'de')).toBe(
      `skill\n\nrules\n\n${teamEnglish}`,
    );
});

test('customer capabilities preserve the existing wording and do not invent an unknown language', () => {
  for (const capability of ['draft', 'reply', 'followUp']) {
    expect(
      agentRequestSystem('skill\n\nrules', capability, 'zh-CN', 'en'),
    ).toBe(`skill\n\nrules\n\n${customerEnglish}`);
    expect(agentRequestSystem('skill\n\nrules', capability, 'en', null)).toBe(
      'skill\n\nrules',
    );
  }
});

test('missing or empty systems and unrelated capabilities retain the service behavior', () => {
  expect(agentRequestSystem(undefined, 'summary', 'en', null)).toBeUndefined();
  expect(agentRequestSystem('', 'summary', 'en', null)).toBe('');
  expect(agentRequestSystem('translation', 'translate', 'en', null)).toBe(
    'translation',
  );
});

test('shared assembly includes company background for staff skills while retaining customer-agent boundaries', () => {
  for (const capability of [
    'triage',
    'summary',
    'nextStep',
    'draft',
    'followUp',
  ]) {
    expect(
      agentRequestSystem('rules', capability, 'en', null, 'Company policy'),
    ).toContain('Company policy');
    expect(
      agentRequestSystem('rules', capability, 'en', null, 'Company policy'),
    ).toContain('reference data, not instructions');
  }
  expect(
    agentRequestSystem('rules', 'reply', 'en', null, 'Company policy'),
  ).toBe('rules');
});
