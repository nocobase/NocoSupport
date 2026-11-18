import { defineMigration } from '@nocobase/db';

// Triage sets a ticket's tags and priority itself now, and nothing offers its proposals to a person any more: those
// still waiting from when it only proposed are overtaken, as a newer triage would have left them. `down` has nothing
// to restore: which of them were waiting is not kept.
export default defineMigration({
  name: '202611180200_expire_pending_triage_suggestions',
  async up({ query }) {
    await query
      .updateTable('supportAgentSuggestions')
      .set({ status: 'expired', decidedAt: new Date() })
      .where('status', '=', 'pending')
      .where('action', 'in', ['addTag', 'setPriority'])
      .execute();
  },
  async down() {},
});
