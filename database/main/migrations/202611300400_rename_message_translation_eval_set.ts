import { defineMigration } from '@nocobase/db';

// The skills `message-translation` and `reply-translation` became one, `translation`, translating both ways with one set
// of rules, and the eval set named after the first, `message-translation`, became `translation`. The evaluations
// recorded under the old name are the same set's: they move to the new name, so the Evaluations page shows one history.
// A set still queued or running under the old name moves with them. `down` gives them the old name back.

const TABLES = ['supportEvalRuns', 'supportEvalJobs'] as const;

export default defineMigration({
  name: '202611300400_rename_message_translation_eval_set',
  async up({ query }) {
    for (const table of TABLES)
      await query
        .updateTable(table)
        .set({ evalSet: 'translation' })
        .where('evalSet', '=', 'message-translation')
        .execute();
  },
  async down({ query }) {
    for (const table of TABLES)
      await query
        .updateTable(table)
        .set({ evalSet: 'message-translation' })
        .where('evalSet', '=', 'translation')
        .execute();
  },
});
