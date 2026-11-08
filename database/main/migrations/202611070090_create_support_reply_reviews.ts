import { defineMigration } from '@nocobase/db';

// What a review of a reply sent to a customer found: a score from 1 to 5 and the problems behind it, for the team to
// read. One per reply, whoever wrote it, a colleague or an agent.
export default defineMigration({
  name: '202611070090_create_support_reply_reviews',
  async up({ builder }) {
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
  async down({ builder }) {
    await builder.dropCollection('supportReplyReviews');
  },
});
