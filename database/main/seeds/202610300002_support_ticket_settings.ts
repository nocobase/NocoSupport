import { defineSeed } from '@nocobase/db';

// The built-in ticket sub-statuses and the counter ticket numbers are taken from. A built-in is created only when no
// sub-status has its key, and the counter only when it is missing, so a repeated run never overwrites what an
// administrator renamed, reordered or disabled, nor a number already given out. A null name shows the translated
// built-in label of the key.

const substatuses = [
  { key: 'new', status: 'pending', isDefault: true, sort: 10 },
  { key: 'inProgress', status: 'pending', isDefault: false, sort: 20 },
  { key: 'waitingInternal', status: 'pending', isDefault: false, sort: 30 },
  { key: 'waitingCustomer', status: 'paused', isDefault: true, sort: 10 },
  { key: 'scheduled', status: 'paused', isDefault: false, sort: 20 },
  { key: 'resolved', status: 'done', isDefault: true, sort: 10 },
  { key: 'closed', status: 'done', isDefault: false, sort: 20 },
];

/** Ticket numbers start at 1001: the counter holds the last number given out. */
const TICKET_NUMBER_COUNTER = { key: 'ticketNumber', value: 1000 };

export default defineSeed({
  name: '202610300002_support_ticket_settings',
  async run(context) {
    const now = new Date();
    const repository = context.repository('ticketSubstatuses');
    for (const item of substatuses) {
      if (await repository.findOne({ filter: { key: item.key } })) continue;
      await repository.createOne({
        values: {
          id: `substatus-${item.key}`,
          key: item.key,
          status: item.status,
          name: null,
          builtIn: true,
          isDefault: item.isDefault,
          sort: item.sort,
          enabled: true,
          createdAt: now,
          updatedAt: now,
        },
      });
    }
    const counter = await context.query
      .selectFrom('supportCounters')
      .select('key')
      .where('key', '=', TICKET_NUMBER_COUNTER.key)
      .executeTakeFirst();
    if (!counter)
      await context.query
        .insertInto('supportCounters')
        .values(TICKET_NUMBER_COUNTER)
        .execute();
  },
});
