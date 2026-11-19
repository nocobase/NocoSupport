import { defineMigration } from '@nocobase/db';

// Evaluations started from the Evaluations page. `supportEvalRuns.startedById` names who started one (null for the
// command line and the startup evaluation). `supportEvalJobs` holds the evaluations still queued or running, one row
// per eval set at most: its primary key is the set, so the same set never runs twice at once, in any process. A row is
// deleted when its evaluation ends, whatever it came to; the result itself is the `supportEvalRuns` row, written under
// the job's `id`. `heartbeatAt` moves on before every model call of the batch's running set; a batch none of whose rows
// moved for a while was interrupted (its process stopped) and may be started again.
export default defineMigration({
  name: '202611190200_create_support_eval_jobs',
  async up({ builder }) {
    await builder.alterCollection('supportEvalRuns', (c) => {
      c.string('startedById', { length: 64, nullable: true });
    });
    await builder.createCollection('supportEvalJobs', (c) => {
      c.string('evalSet', { length: 64, nullable: false });
      c.string('id', { length: 36, nullable: false });
      // The sets started together run one after another, in `position` order.
      c.string('batchId', { length: 36, nullable: false });
      c.integer('position', { nullable: false });
      c.string('model', { length: 255, nullable: false });
      c.integer('runs', { nullable: false });
      c.string('startedById', { length: 64, nullable: false });
      c.datetimeTz('createdAt', { nullable: false });
      // Null while it waits for the sets before it in its batch.
      c.datetimeTz('startedAt', { nullable: true });
      // Model calls made so far, of `total` (cases × runs).
      c.integer('done', { nullable: false });
      c.integer('total', { nullable: false });
      c.boolean('cancelRequested', { nullable: false });
      c.datetimeTz('heartbeatAt', { nullable: false });
      c.primary('evalSet', { name: 'pk_support_eval_jobs' });
      c.index('batchId', { name: 'ix_support_eval_jobs_batch' });
    });
  },
  async down({ builder }) {
    await builder.dropCollection('supportEvalJobs');
    await builder.alterCollection('supportEvalRuns', (c) => {
      c.dropField('startedById');
    });
  },
});
