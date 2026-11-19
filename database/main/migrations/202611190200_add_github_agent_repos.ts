import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// The repositories the agents may read on GitHub through the connection tasks use, chosen apart from the default
// repository new issues go to: a list of `{ fullName, contents }`, at most ten, where `contents` says whether the token
// could read the repository's contents (releases, commits, code) when it was saved. Empty until someone chooses them.
const migration: MigrationDefinition = defineMigration({
  name: '202611190200_add_github_agent_repos',
  async up({ builder }) {
    await builder.alterCollection('supportGithubApps', (collection) => {
      collection.json('agentRepos', { nullable: true });
    });
  },
  async down({ builder }) {
    await builder.alterCollection('supportGithubApps', (collection) => {
      collection.dropField('agentRepos');
    });
  },
});

export default migration;
