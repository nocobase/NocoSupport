import { defineMigration } from '@nocobase/db';

// Why a customer reply's own words would keep it from going out by itself (`notGrounded`, `askedBefore`), on the draft
// it left for a person: null where sending would have sent it. The bar for sending counts only the drafts with none, so
// a trial is judged by what sending would send. Drafts before this are read from their runs: those that did not rest
// on a source, and were no courtesy, are not grounded. Asking only did not exist yet.
export default defineMigration({
  name: '202611300100_add_support_agent_suggestion_held',
  // Dropping a column rebuilds the table on SQLite; foreign key checks can only be set aside outside a transaction.
  transaction: false,
  async up({ builder, query }) {
    await builder.alterCollection('supportAgentSuggestions', (c) => {
      c.string('held', { length: 16, nullable: true });
    });
    const rows = await query
      .selectFrom('supportAgentSuggestions')
      .innerJoin(
        'supportAgentRuns',
        'supportAgentRuns.id',
        'supportAgentSuggestions.runId',
      )
      .select([
        'supportAgentSuggestions.id as id',
        'supportAgentRuns.result as result',
      ])
      .where('supportAgentSuggestions.action', '=', 'customerReply')
      .where('supportAgentSuggestions.status', '!=', 'sent')
      .execute();
    const held: string[] = [];
    for (const row of rows) {
      let result: unknown = row.result;
      // Stored as JSON text on some dialects, and once more as a string within it.
      for (let i = 0; i < 2 && typeof result === 'string'; i += 1) {
        try {
          result = JSON.parse(result);
        } catch {
          result = null;
        }
      }
      const value = (result ?? {}) as {
        courtesy?: unknown;
        answerable?: unknown;
        citations?: unknown;
      };
      if (value.courtesy === true) continue;
      const cited =
        Array.isArray(value.citations) && value.citations.length > 0;
      if (value.answerable !== true || !cited) held.push(String(row.id));
    }
    for (let i = 0; i < held.length; i += 200)
      await query
        .updateTable('supportAgentSuggestions')
        .set({ held: 'notGrounded' })
        .where('id', 'in', held.slice(i, i + 200))
        .execute();
  },
  async down({ builder }) {
    await builder.alterCollection('supportAgentSuggestions', (c) => {
      c.dropField('held');
    });
  },
});
