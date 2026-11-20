import { defineMigration } from '@nocobase/db';

// The skill `next-step` became `ticket-brief` when it began to write a ticket's summary with its next step, and its
// eval set, named after it, became `ticket-brief` too. The evaluations recorded under the old name are the same set's:
// they move to the new name, so the Evaluations page shows one history. A set still queued or running under the old
// name moves with them. `down` gives them the old name back.

const TABLES = ['supportEvalRuns', 'supportEvalJobs'] as const;

export default defineMigration({
  name: '202611200200_rename_next_step_eval_set',
  async up({ query }) {
    for (const table of TABLES)
      await query
        .updateTable(table)
        .set({ evalSet: 'ticket-brief' })
        .where('evalSet', '=', 'next-step')
        .execute();
  },
  async down({ query }) {
    for (const table of TABLES)
      await query
        .updateTable(table)
        .set({ evalSet: 'next-step' })
        .where('evalSet', '=', 'ticket-brief')
        .execute();
  },
});
