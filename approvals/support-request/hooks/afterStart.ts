import { defineHook } from '@nocobase/app-plugin-approvals/hooks';
import type { Values } from '../approval-env';
import { recordOnTicket } from '../lib/record';

export default defineHook<Values, 'afterStart'>({
  id: 'record-submitted',
  title: 'hook.record.title',
  description: 'hook.record.title',
  kind: 'function',
  async run(ctx) {
    await recordOnTicket(ctx, 'submitted', null);
  },
});
