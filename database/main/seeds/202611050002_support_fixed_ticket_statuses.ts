import { defineSeed } from '@nocobase/db';

// Tickets have five fixed statuses: the settings dictionary's built-ins below, on every installation. The earlier
// built-ins and any an administrator added stay as disabled rows, so that a timeline which names them still reads, and
// the tickets in them move to the status that means the same.

const statuses = [
  { key: 'pending', status: 'pending', sort: 10 },
  { key: 'waitingCustomer', status: 'paused', sort: 20 },
  { key: 'scheduled', status: 'paused', sort: 30 },
  { key: 'resolved', status: 'done', sort: 40 },
  { key: 'closed', status: 'done', sort: 50 },
];
const DEFAULTS = new Set(['pending', 'waitingCustomer', 'resolved']);
const idOf = (key: string) => `substatus-${key}`;

export default defineSeed({
  name: '202611050002_support_fixed_ticket_statuses',
  async run(context) {
    const now = new Date();
    const repository = context.repository('ticketSubstatuses');
    for (const item of statuses) {
      if (await repository.findOne({ filter: { key: item.key } })) continue;
      await repository.createOne({
        values: {
          id: idOf(item.key),
          key: item.key,
          status: item.status,
          name: null,
          builtIn: true,
          isDefault: false,
          sort: item.sort,
          enabled: true,
          createdAt: now,
          updatedAt: now,
        },
      });
    }
    const keys = statuses.map((item) => item.key);
    await context.query
      .updateTable('ticketSubstatuses')
      .set({ enabled: false, isDefault: false, updatedAt: now })
      .where('key', 'not in', keys)
      .execute();
    for (const item of statuses)
      await context.query
        .updateTable('ticketSubstatuses')
        .set({
          status: item.status,
          name: null,
          builtIn: true,
          enabled: true,
          isDefault: DEFAULTS.has(item.key),
          sort: item.sort,
          updatedAt: now,
        })
        .where('key', '=', item.key)
        .execute();

    const rows = await context.query
      .selectFrom('ticketSubstatuses')
      .select(['id', 'key'])
      .where('key', 'in', keys)
      .execute();
    const id = (key: string) =>
      String(rows.find((row) => row.key === key)?.id);
    await context.query
      .updateTable('tickets')
      .set({ substatusId: id('pending') })
      .where('status', '=', 'pending')
      .execute();
    await context.query
      .updateTable('tickets')
      .set({ substatusId: id('waitingCustomer') })
      .where('status', '=', 'paused')
      .where('pausedUntil', 'is', null)
      .where('substatusId', '!=', id('waitingCustomer'))
      .execute();
    await context.query
      .updateTable('tickets')
      .set({ substatusId: id('scheduled') })
      .where('status', '=', 'paused')
      .where('pausedUntil', 'is not', null)
      .where('substatusId', '!=', id('scheduled'))
      .execute();
    await context.query
      .updateTable('tickets')
      .set({ substatusId: id('resolved') })
      .where('status', '=', 'done')
      .where('substatusId', 'not in', [id('resolved'), id('closed')])
      .execute();
  },
});
