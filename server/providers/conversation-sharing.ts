import type { Application } from '@nocobase/app-server/application';
import { agentsToken } from '@nocobase/app-plugin-agents/server/tokens';
import type { DatabaseConnection } from '@nocobase/db';
import { ServiceProvider } from '@nocobase/service-provider';

/** The application's directory of people for the agents plugin, which owns no user model: sharing and names. */
export default class ConversationSharingProvider extends ServiceProvider<Application> {
  public readonly name = 'app/conversation-sharing';
  public override async boot(): Promise<void> {
    // A composition without the agents plugin has no directory to provide.
    if (!this.app.container.has(agentsToken)) return;
    // Colleagues only: a customer's portal account is a person too, and must never be offered a conversation that
    // carries internal notes and investigations.
    const colleagues = async (
      conn: DatabaseConnection,
      query?: { id?: string; q?: string; offset: number; limit: number },
    ) => {
      let select = conn.query
        .selectFrom('user')
        .leftJoin(
          'supportCustomerAccounts',
          'supportCustomerAccounts.userId',
          'user.id',
        )
        .select(['user.id', 'user.name'])
        .where('user.kind', '=', 'person')
        .where('user.disabledAt', 'is', null)
        .where('user.deletedAt', 'is', null)
        .where('supportCustomerAccounts.userId', 'is', null)
        .orderBy('user.name', 'asc')
        .orderBy('user.id', 'asc');
      if (query?.id) select = select.where('user.id', '=', query.id);
      if (query?.q) {
        const text = `%${query.q.toLowerCase()}%`;
        select = select.where((eb) =>
          eb(eb.fn.lower('user.name'), 'like', text),
        );
      }
      if (query) select = select.limit(query.limit).offset(query.offset);
      const rows = await select.execute();
      return rows.map((row) => ({
        id: String(row.id),
        name: String(row.name),
      }));
    };
    this.app.container.resolve(agentsToken).people.provide({
      list: (conn) => colleagues(conn),
      search: colleagues,
      names: async (conn, ids) =>
        ids.length
          ? new Map(
              (
                await conn
                  .repository<{ id: string; name: string }>('user')
                  .findMany({
                    filter: (f) => f.or(ids.map((id) => f.string('id').eq(id))),
                    select: (s) => s.fields('id', 'name'),
                  })
              ).map((user) => [user.id, user.name]),
            )
          : new Map(),
      inactive: async (conn, ids) =>
        ids.length
          ? new Set(
              (
                await conn.repository<{ id: string }>('user').findMany({
                  filter: (f) =>
                    f.and([
                      f.or(ids.map((id) => f.string('id').eq(id))),
                      f.or([
                        f.date('disabledAt').notEmpty(),
                        f.date('deletedAt').notEmpty(),
                      ]),
                    ]),
                  select: (s) => s.fields('id'),
                })
              ).map((user) => user.id),
            )
          : new Set(),
    });
  }
}
