import { defineHook } from '@nocobase/app-plugin-approvals/hooks';
import type { Values } from '../approval-env';
import { recordOnTicket } from '../lib/record';

/** A withdrawal, or a termination with its reason; decisions are recorded by the supervisor step (`node.supervisor.afterAct`). */
export default defineHook<Values, 'afterEnd'>({
  id: 'record-ended',
  title: 'hook.record.title',
  description: 'hook.record.title',
  kind: 'function',
  when: { outcome: ['withdrawn', 'terminated'] },
  async run(ctx) {
    await recordOnTicket(
      ctx,
      ctx.outcome === 'terminated' ? 'terminated' : 'withdrawn',
      ctx.comment,
    );
  },
});
