import { defineMigration } from '@nocobase/db';

// The support agents' methods as skills of the Agents plugin's library, where people read and edit them: one row for
// each skill NocoSupport ships, naming the library skill it became and what was last put there, so a skill nobody has
// edited can be brought up to a newer release while one somebody edited stays as they left it.
export default defineMigration({
  name: '202611080040_create_support_agent_skills',
  async up({ builder }) {
    await builder.createCollection('supportAgentSkills', (c) => {
      c.string('slug', { length: 64, nullable: false });
      c.string('skillId', { length: 64, nullable: false });
      c.string('shippedHash', { length: 64, nullable: true });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
      c.primary('slug', { name: 'pk_support_agent_skills' });
    });
  },
  async down({ builder }) {
    await builder.dropCollection('supportAgentSkills');
  },
});
