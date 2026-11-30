import { defineMigration } from '@nocobase/db';

// The skill `customer-reply` became `auto-reply`, to be named as its card is, Automatic reply, and its eval set, named
// after it, became `auto-reply` too. The evaluations recorded under the old name are the same set's: they move to the
// new name, so the Evaluations page shows one history. A set still queued or running under the old name moves with
// them. `down` gives them the old name back.

const TABLES = ['supportEvalRuns', 'supportEvalJobs'] as const;

export default defineMigration({
  name: '202611300200_rename_customer_reply_eval_set',
  async up({ query }) {
    for (const table of TABLES)
      await query
        .updateTable(table)
        .set({ evalSet: 'auto-reply' })
        .where('evalSet', '=', 'customer-reply')
        .execute();
  },
  async down({ query }) {
    for (const table of TABLES)
      await query
        .updateTable(table)
        .set({ evalSet: 'customer-reply' })
        .where('evalSet', '=', 'auto-reply')
        .execute();
  },
});
