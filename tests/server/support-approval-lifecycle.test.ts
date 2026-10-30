import { createLifecycleTestKit } from '@nocobase/lifecycle/testing';
import { describe, expect, it } from 'vitest';

import {
  approvalLifecycle,
  type ApprovalActivity,
  type ApprovalLifecycleServices,
} from '../../server/lifecycles/approvals.js';
import {
  matchApprovalRule,
  type ApprovalRule,
} from '../../server/support/approvals.js';

const rule = (
  id: string,
  sort: number,
  approverId: string,
  extra: Partial<ApprovalRule> = {},
): ApprovalRule => ({
  id,
  sort,
  approverId,
  itemId: null,
  minAmount: null,
  enabled: true,
  ...extra,
});

describe('approval rules', () => {
  const everyone = () => true;
  const request = { itemId: 'refund', amount: 500, applicantId: 'lin' };

  it('takes the first enabled rule by sort whose item and amount match', () => {
    const rules = [
      rule('any', 30, 'boss'),
      rule('big-refund', 10, 'cfo', { itemId: 'refund', minAmount: 1000 }),
      rule('refund', 20, 'lead', { itemId: 'refund' }),
      rule('off', 5, 'nobody', { enabled: false }),
      rule('discount', 1, 'sales', { itemId: 'discount' }),
    ];
    expect(matchApprovalRule(rules, request, everyone)?.id).toBe('refund');
    expect(
      matchApprovalRule(rules, { ...request, amount: 1000 }, everyone)?.id,
    ).toBe('big-refund');
    expect(
      matchApprovalRule(rules, { ...request, itemId: 'other' }, everyone)?.id,
    ).toBe('any');
  });

  it('matches a request without an amount only to rules without a minimum', () => {
    const rules = [
      rule('min', 1, 'cfo', { minAmount: 0 }),
      rule('plain', 2, 'lead'),
    ];
    expect(
      matchApprovalRule(rules, { ...request, amount: null }, everyone)?.id,
    ).toBe('plain');
  });

  it('skips a rule whose approver is the applicant or can no longer decide', () => {
    const rules = [
      rule('self', 1, 'lin'),
      rule('gone', 2, 'former'),
      rule('lead', 3, 'lead'),
    ];
    expect(matchApprovalRule(rules, request, (id) => id !== 'former')?.id).toBe(
      'lead',
    );
    expect(matchApprovalRule([rule('self', 1, 'lin')], request, everyone)).toBe(
      null,
    );
  });
});

const items = new Map([
  ['refund', { id: 'refund', key: 'refund', name: null, enabled: true }],
  ['old', { id: 'old', key: 'old', name: '旧事项', enabled: false }],
]);

function setup(rules: ApprovalRule[] = [rule('r1', 1, 'wang')]) {
  const log: (ApprovalActivity & { ticketId: string })[] = [];
  const told: [string, string | null, string | null][] = [];
  const services: ApprovalLifecycleServices = {
    approvals: {
      item: async (id) => items.get(id),
      eligibleApprover: async (id) => id !== 'customer',
      personName: async (id) => `Name of ${id}`,
      ruleApprover: async (input) => {
        const found = matchApprovalRule(rules, input, () => true);
        return found
          ? { approverId: found.approverId, ruleId: found.id, source: 'rule' }
          : null;
      },
    },
    timeline: {
      ticket: async (ticketId, entry) => {
        log.push({ ...entry, ticketId });
      },
    },
    inbox: {
      approval: async (record, fact, actorId) => {
        told.push([fact, record.approverId ?? null, actorId]);
      },
    },
  };
  const kit = createLifecycleTestKit(approvalLifecycle, {
    services,
    now: '2026-10-30T00:00:00.000Z',
  });
  const draft = (values: Record<string, unknown> = {}) =>
    kit.create({
      number: 1001,
      itemId: 'refund',
      ticketId: 'ticket-1',
      amount: '120.50',
      description: '退款 120.5',
      applicantId: 'lin',
      approverId: null,
      approverSource: null,
      ...values,
    });
  return { kit, draft, log, told };
}

const as = (id: string) => ({ actor: id });

describe('the approvals lifecycle', () => {
  it('submits with the rule’s approver, fixed from then on, and tells the ticket', async () => {
    const { kit, draft, log } = setup();
    const approval = draft();
    await expect(
      kit.fire(approval, 'submit', {}, as('wang')),
    ).rejects.toMatchObject({
      code: 'GUARD_REJECTED',
      blockers: [{ code: 'APPLICANT_ONLY' }],
    });
    const submitted = await kit.fire(approval, 'submit', {}, as('lin'));
    expect(submitted).toMatchObject({
      status: 'pending',
      approverId: 'wang',
      approverSource: 'rule',
      ruleId: 'r1',
    });
    expect(submitted.submittedAt).toBeTruthy();
    expect(log).toEqual([
      expect.objectContaining({
        ticketId: 'ticket-1',
        action: 'approvalSubmitted',
        changes: [
          { field: 'approvalId', from: null, to: String(approval.id) },
          { field: 'approvalNumber', from: null, to: 1001 },
          { field: 'approvalItemKey', from: null, to: 'refund' },
          { field: 'approvalItemName', from: null, to: null },
          { field: 'amount', from: null, to: '120.50' },
          { field: 'approverId', from: null, to: 'wang' },
          { field: 'approverName', from: null, to: 'Name of wang' },
        ],
      }),
    ]);
  });

  it('keeps the applicant’s own choice of approver, and refuses themselves or a customer', async () => {
    const { kit, draft } = setup();
    const manual = draft({ approverId: 'zhao', approverSource: 'manual' });
    expect(await kit.fire(manual, 'submit', {}, as('lin'))).toMatchObject({
      approverId: 'zhao',
      approverSource: 'manual',
      ruleId: null,
    });
    await expect(
      kit.fire(
        draft({ approverId: 'lin', approverSource: 'manual' }),
        'submit',
        {},
        as('lin'),
      ),
    ).rejects.toMatchObject({
      code: 'INVALID_INPUT',
      problems: [{ field: 'approverId' }],
    });
    await expect(
      kit.fire(
        draft({ approverId: 'customer', approverSource: 'manual' }),
        'submit',
        {},
        as('lin'),
      ),
    ).rejects.toMatchObject({
      code: 'INVALID_INPUT',
      submitProblems: [{ reason: 'APPROVER_INVALID' }],
    });
  });

  it('needs an approver, a description and an item in use to submit', async () => {
    const { kit, draft } = setup([rule('self', 1, 'lin')]);
    await expect(
      kit.fire(draft(), 'submit', {}, as('lin')),
    ).rejects.toMatchObject({
      problems: [{ field: 'approverId' }],
      submitProblems: [{ field: 'approverId', reason: 'APPROVER_REQUIRED' }],
    });
    const ok = setup();
    // Every problem at once, each with its reason.
    await expect(
      ok.kit.fire(
        ok.draft({
          itemId: 'old',
          description: null,
          approverId: 'lin',
          approverSource: 'manual',
        }),
        'submit',
        {},
        as('lin'),
      ),
    ).rejects.toMatchObject({
      code: 'INVALID_INPUT',
      submitProblems: [
        { field: 'itemId', reason: 'ITEM_DISABLED' },
        { field: 'description', reason: 'DESCRIPTION_REQUIRED' },
        { field: 'approverId', reason: 'APPROVER_IS_APPLICANT' },
      ],
    });
    await expect(
      ok.kit.fire(ok.draft({ description: '  ' }), 'submit', {}, as('lin')),
    ).rejects.toMatchObject({ problems: [{ field: 'description' }] });
    await expect(
      ok.kit.fire(ok.draft({ itemId: 'old' }), 'submit', {}, as('lin')),
    ).rejects.toMatchObject({ problems: [{ field: 'itemId' }] });
  });

  it('lets only the approver decide, never on their own request, and a rejection needs a reason', async () => {
    const { kit, draft, log } = setup();
    const approval = draft();
    await kit.fire(approval, 'submit', {}, as('lin'));
    for (const actor of ['lin', 'zhao'])
      await expect(
        kit.fire(approval, 'approve', {}, as(actor)),
      ).rejects.toMatchObject({
        code: 'GUARD_REJECTED',
      });
    expect((await kit.can(approval, 'approve', 'lin')).blockers[0]?.code).toBe(
      'NO_SELF_APPROVAL',
    );
    await expect(
      kit.fire(approval, 'reject', { comment: ' ' }, as('wang')),
    ).rejects.toMatchObject({
      code: 'INVALID_INPUT',
      problems: [{ field: 'comment' }],
    });
    const rejected = await kit.fire(
      approval,
      'reject',
      { comment: '超出授权范围' },
      as('wang'),
    );
    expect(rejected).toMatchObject({
      status: 'rejected',
      decisionComment: '超出授权范围',
    });
    expect(log.map((entry) => entry.action)).toEqual([
      'approvalSubmitted',
      'approvalRejected',
    ]);

    const second = draft();
    await kit.fire(second, 'submit', {}, as('lin'));
    expect(await kit.fire(second, 'approve', {}, as('wang'))).toMatchObject({
      status: 'approved',
      decisionComment: null,
    });
  });

  it('lets the applicant withdraw a pending request, and nobody else', async () => {
    const { kit, draft, log, told } = setup();
    const approval = draft();
    await kit.fire(approval, 'submit', {}, as('lin'));
    await expect(
      kit.fire(approval, 'withdraw', {}, as('wang')),
    ).rejects.toMatchObject({
      blockers: [{ code: 'APPLICANT_ONLY' }],
    });
    expect((await kit.fire(approval, 'withdraw', {}, as('lin'))).status).toBe(
      'withdrawn',
    );
    expect(log.at(-1)?.action).toBe('approvalWithdrawn');
    // The inbox hears of each step, with who took it.
    expect(told).toEqual([
      ['submitted', 'wang', 'lin'],
      ['withdrawn', 'wang', 'lin'],
    ]);
    expect(await kit.history(approval)).toEqual(['submit', 'withdraw']);
  });
});
