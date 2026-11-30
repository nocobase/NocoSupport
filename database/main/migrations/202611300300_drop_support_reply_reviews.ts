import { defineMigration } from '@nocobase/db';

// Replies are no longer reviewed after sending (2026-11-30): the same model reviewing what it had sent could not check
// the reply against its sources and shared its blind spots, so its score was no measure worth holding sending to. The
// reviews go, and with them the review runs, queued or done. A poor review had set the automatic reply's sent reply
// to `rejected` with nobody deciding it, counting against it sending again; those are `sent` again, so the bar for
// sending counts only what a person marked wrong and what the customer handed over. A reply a person also marked wrong
// keeps their decision, which records who decided it.
//
// `down` creates the table again, empty, as `202611070090_create_support_reply_reviews` did. The reviews, their runs
// and the rejections they made are not given back: nothing is left to tell them by.

export default defineMigration({
  name: '202611300300_drop_support_reply_reviews',
  async up({ builder, query }) {
    const poor = await query
      .selectFrom('supportReplyReviews')
      .innerJoin(
        'ticketEntries',
        'ticketEntries.id',
        'supportReplyReviews.entryId',
      )
      .select('ticketEntries.agentRunId as runId')
      .where('supportReplyReviews.score', '<=', 2)
      .where('ticketEntries.agentRunId', 'is not', null)
      .execute();
    const runIds = [...new Set(poor.map((row) => String(row.runId)))];
    // In batches: a list of ids is bound value by value.
    for (let from = 0; from < runIds.length; from += 500)
      await query
        .updateTable('supportAgentSuggestions')
        .set({ status: 'sent', decidedAt: null })
        .where('runId', 'in', runIds.slice(from, from + 500))
        .where('action', '=', 'customerReply')
        .where('status', '=', 'rejected')
        .where('decidedById', 'is', null)
        .execute();
    await query
      .deleteFrom('supportAgentRuns')
      .where('capability', '=', 'review')
      .execute();
    await builder.dropCollection('supportReplyReviews');
  },
  async down({ builder }) {
    await builder.createCollection('supportReplyReviews', (c) => {
      c.string('id', { length: 36, nullable: false });
      c.string('runId', { length: 36, nullable: false });
      c.string('ticketId', { length: 36, nullable: false });
      c.string('entryId', { length: 36, nullable: false });
      c.string('authorType', { length: 16, nullable: false });
      c.string('authorId', { length: 255, nullable: true });
      c.integer('score', { nullable: false });
      c.text('issues', { nullable: false });
      c.datetimeTz('createdAt', { nullable: false });
      c.primary('id', { name: 'pk_support_reply_reviews' });
      c.unique('entryId', { name: 'uq_support_reply_reviews_entry' });
      c.index('ticketId', { name: 'ix_support_reply_reviews_ticket' });
      c.index(['authorType', 'createdAt'], {
        name: 'ix_support_reply_reviews_author',
      });
    });
  },
});
