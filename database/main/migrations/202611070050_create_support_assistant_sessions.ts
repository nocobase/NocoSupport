import { defineMigration } from '@nocobase/db';

// Which conversation with the assistant a person has on a ticket: one each, kept while the ticket lasts. The conversation
// itself is the Agents plugin's.
export default defineMigration({
  name: '202611070050_create_support_assistant_sessions',
  async up({ builder }) {
    await builder.createCollection('supportAssistantSessions', (c) => {
      c.string('id', { length: 36, nullable: false });
      c.string('ticketId', { length: 36, nullable: false });
      c.string('userId', { length: 255, nullable: false });
      c.string('sessionId', { length: 64, nullable: false });
      c.datetimeTz('createdAt', { nullable: false });
      c.primary('id', { name: 'pk_support_assistant_sessions' });
      c.unique(['ticketId', 'userId'], {
        name: 'uq_support_assistant_sessions_ticket_user',
      });
    });
  },
  async down({ builder }) {
    await builder.dropCollection('supportAssistantSessions');
  },
});
