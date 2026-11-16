import { defineMigration } from '@nocobase/db';

// One evaluation of an agent skill against its fixed eval set (ai/evals/), written when an eval command or the startup
// evaluation ends: passed, below its gate, or unverified because no model was chosen or it was unavailable.
// Evaluations do not go through tickets, so they have no supportAgentRuns row. `outcomes` is JSON text: every case with
// every attempt and the problems it was judged to have; attempts an unverified evaluation never ran are marked `notRun`.
export default defineMigration({
  name: '202611161200_create_support_eval_runs',
  async up({ builder }) {
    await builder.createCollection('supportEvalRuns', (c) => {
      c.string('id', { length: 36, nullable: false });
      c.string('evalSet', { length: 64, nullable: false });
      c.string('environment', { length: 128, nullable: false });
      c.string('sourceCommit', { length: 64, nullable: true });
      // Null when no model was chosen, which leaves the evaluation unverified (NO_MODEL).
      c.string('model', { length: 255, nullable: true });
      c.string('skillVersion', { length: 64, nullable: true });
      c.string('skillHash', { length: 64, nullable: true });
      c.string('evalSetHash', { length: 64, nullable: true });
      c.integer('runs', { nullable: false });
      c.integer('cases', { nullable: false });
      c.integer('minPass', { nullable: false });
      // Null when unverified: an evaluation the model never finished has no quality score.
      c.double('passOnce', { nullable: true });
      c.double('passAll', { nullable: true });
      c.boolean('passedGate', { nullable: false });
      c.string('status', { length: 16, nullable: false });
      c.string('failureCode', { length: 64, nullable: true });
      c.datetimeTz('startedAt', { nullable: false });
      c.datetimeTz('finishedAt', { nullable: false });
      c.text('outcomes', { nullable: false });
      c.primary('id', { name: 'pk_support_eval_runs' });
      // The history of one set, newest first, and the run before a given one.
      c.index(['evalSet', 'startedAt'], {
        name: 'ix_support_eval_runs_set_started',
      });
    });
  },
  async down({ builder }) {
    await builder.dropCollection('supportEvalRuns');
  },
});
