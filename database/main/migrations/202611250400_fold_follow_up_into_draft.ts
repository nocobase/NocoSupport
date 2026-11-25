import { defineMigration } from '@nocobase/db';

// What a done task or a decided approval means for the customer is drafted by the reply draft now, as one more thing a
// draft is written on, where it was a capability of its own (`followUp`). Its runs and what people made of them move
// with it, so the draft's page shows one history and one figure: a run becomes a `draft` run, told apart by its
// trigger (`taskCompleted`, `approvalDecided`), and its place in the reply box a `draftReply`. The evaluations recorded
// under the eval set `follow-up` stay as they are: its cases joined the set `reply-draft`, which is another set.
//
// `down` gives back the old names by the same triggers, which only such drafts have.

const TRIGGERS = ['taskCompleted', 'approvalDecided'] as const;

export default defineMigration({
  name: '202611250400_fold_follow_up_into_draft',
  async up({ query }) {
    await query
      .updateTable('supportAgentRuns')
      .set({ capability: 'draft' })
      .where('capability', '=', 'followUp')
      .execute();
    await query
      .updateTable('supportAgentSuggestions')
      .set({ action: 'draftReply' })
      .where('action', '=', 'followUpReply')
      .execute();
  },
  async down({ query }) {
    const runs = await query
      .selectFrom('supportAgentRuns')
      .select('id')
      .where('capability', '=', 'draft')
      .where('trigger', 'in', [...TRIGGERS])
      .execute();
    const ids = runs.map((run) => String(run.id));
    // In batches: a list of ids is bound value by value.
    for (let from = 0; from < ids.length; from += 500) {
      const batch = ids.slice(from, from + 500);
      await query
        .updateTable('supportAgentSuggestions')
        .set({ action: 'followUpReply' })
        .where('action', '=', 'draftReply')
        .where('runId', 'in', batch)
        .execute();
      await query
        .updateTable('supportAgentRuns')
        .set({ capability: 'followUp' })
        .where('id', 'in', batch)
        .execute();
    }
  },
});
