import { defineHook } from '@nocobase/app-plugin-approvals/hooks';
import type { Values } from '../approval-env';
import { recordOnTicket } from '../lib/record';

/** The supervisor's decision, with its comment, which a draft reply to the customer reads. */
export default defineHook<Values, 'node.supervisor.afterAct'>({
  id: 'record-decision',
  title: 'hook.record.title',
  description: 'hook.record.title',
  kind: 'function',
  when: { action: ['approve', 'reject'] },
  async run(ctx) {
    await recordOnTicket(
      ctx,
      ctx.action === 'approve' ? 'approved' : 'rejected',
      ctx.comment,
    );
  },
});
