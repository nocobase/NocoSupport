import { defineMigration } from '@nocobase/db';

// The skill `group-description` became `group-brief` when it began to judge a group's name with what its tickets
// share, and its eval set, named after it, became `group-brief` too. The evaluations recorded under the old name are
// the same set's: they move to the new name, so the Evaluations page shows one history. A set still queued or running
// under the old name moves with them. `down` gives them the old name back.

const TABLES = ['supportEvalRuns', 'supportEvalJobs'] as const;

export default defineMigration({
  name: '202611240100_rename_group_description_eval_set',
  async up({ query }) {
    for (const table of TABLES)
      await query
        .updateTable(table)
        .set({ evalSet: 'group-brief' })
        .where('evalSet', '=', 'group-description')
        .execute();
  },
  async down({ query }) {
    for (const table of TABLES)
      await query
        .updateTable(table)
        .set({ evalSet: 'group-description' })
        .where('evalSet', '=', 'group-brief')
        .execute();
  },
});
