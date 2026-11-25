import { defineMigration } from '@nocobase/db';

// A ticket merged into another goes on there, and no longer reports a problem with other tickets on its own: merging
// now takes it out of the groups it stood in. Tickets merged before that still stood in theirs, and were shown and
// given to the agents as one more ticket reporting the problem. This takes each out of its groups, as merging does now:
// its places go, and a group left with one ticket and nothing a person said of it (no place rejected) goes too. What
// the remaining tickets share is written again only on the group's next change. The places removed are not kept, so
// it cannot be undone.

export default defineMigration({
  name: '202611250300_take_merged_tickets_out_of_groups',
  irreversible: true,
  async up({ query }) {
    const places = await query
      .selectFrom('supportAgentSuggestions')
      .innerJoin('tickets', 'tickets.id', 'supportAgentSuggestions.ticketId')
      .select([
        'supportAgentSuggestions.id as id',
        'supportAgentSuggestions.value as groupId',
        'supportAgentSuggestions.status as status',
      ])
      .where('supportAgentSuggestions.action', '=', 'linkTask')
      .where('tickets.mergedIntoId', 'is not', null)
      .execute();
    if (!places.length) return;
    const groups = new Set(
      places
        .filter((place) => ['pending', 'accepted'].includes(String(place.status)))
        .map((place) => String(place.groupId)),
    );
    await query
      .deleteFrom('supportAgentSuggestions')
      .where(
        'id',
        'in',
        places.map((place) => String(place.id)),
      )
      .execute();
    for (const groupId of groups) {
      const rest = await query
        .selectFrom('supportAgentSuggestions')
        .select('status')
        .where('action', '=', 'linkTask')
        .where('value', '=', groupId)
        .execute();
      const standing = rest.filter((row) => row.status !== 'rejected');
      if (standing.length <= 1 && standing.length === rest.length) {
        await query
          .deleteFrom('supportAgentSuggestions')
          .where('action', '=', 'linkTask')
          .where('value', '=', groupId)
          .execute();
        await query
          .deleteFrom('supportAgentGroups')
          .where('id', '=', groupId)
          .execute();
      }
    }
  },
});
