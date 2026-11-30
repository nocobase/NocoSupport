import { defineMigration } from '@nocobase/db';

// The evaluations of two eval sets whose skills are gone: `reply-review`, the review after sending removed on
// 2026-11-30 (`202611300300_drop_support_reply_reviews`), and `follow-up`, whose cases joined `reply-draft`
// (`202611250400_fold_follow_up_into_draft`). The Evaluations page lists every set that has evaluations, so they were
// still shown there with nothing left to evaluate; they are deleted, with any job of theirs still queued or running.
//
// `down` gives nothing back: the deleted evaluations are not kept anywhere.

const RETIRED = ['reply-review', 'follow-up'];
const TABLES = ['supportEvalRuns', 'supportEvalJobs'] as const;

export default defineMigration({
  name: '202611300500_delete_retired_eval_sets',
  async up({ query }) {
    for (const table of TABLES)
      await query.deleteFrom(table).where('evalSet', 'in', RETIRED).execute();
  },
  async down() {},
});
