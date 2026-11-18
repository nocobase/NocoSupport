import { defineMigration } from '@nocobase/db';

// A ticket's problem type goes: what kind of problem a ticket is, is said by its tags alone, which an administrator
// names. With the field go what only it produced: the triage suggestions to set it, the timeline activities
// recording its changes, which nothing can name any more, and the results of its evaluation set. `down` restores
// the empty field, not what was removed.
export default defineMigration({
  name: '202611180100_drop_ticket_problem_type',
  async up({ builder, query }) {
    await query
      .deleteFrom('supportAgentSuggestions')
      .where('action', '=', 'setProblemType')
      .execute();
    await query
      .deleteFrom('ticketEntries')
      .where('type', '=', 'activity')
      .where('action', '=', 'problemTypeChanged')
      .execute();
    // Its evaluation set is gone with it: the Evaluations page lists a set by its records.
    await query
      .deleteFrom('supportEvalRuns')
      .where('evalSet', '=', 'problem-type')
      .execute();
    await builder.alterCollection('tickets', (c) => c.dropField('problemType'));
  },
  async down({ builder }) {
    await builder.alterCollection('tickets', (c) => {
      c.string('problemType', { length: 16, nullable: true });
    });
  },
});
