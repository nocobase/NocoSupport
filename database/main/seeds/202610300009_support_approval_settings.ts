import { defineSeed } from '@nocobase/db';

// The built-in approval items and the counter approval numbers come from. An item is created only when none has its
// key, and the counter only when it is missing, so a repeated run never overwrites what an administrator renamed,
// reordered or disabled, nor a number already given out. A null name shows the translated built-in label of the key.

const items = ['refund', 'discount', 'extendService', 'outOfScope', 'other'];

/** Approval numbers start at 1001: the counter holds the last number given out. */
const APPROVAL_NUMBER_COUNTER = { key: 'approvalNumber', value: 1000 };

export default defineSeed({
  name: '202610300009_support_approval_settings',
  async run(context) {
    const now = new Date();
    const repository = context.repository('approvalItems');
    for (const [index, key] of items.entries()) {
      if (await repository.findOne({ filter: { key } })) continue;
      await repository.createOne({
        values: {
          id: `approval-item-${key}`,
          key,
          name: null,
          builtIn: true,
          sort: (index + 1) * 10,
          enabled: true,
          createdAt: now,
          updatedAt: now,
        },
      });
    }
    const counter = await context.query
      .selectFrom('supportCounters')
      .select('key')
      .where('key', '=', APPROVAL_NUMBER_COUNTER.key)
      .executeTakeFirst();
    if (!counter)
      await context.query
        .insertInto('supportCounters')
        .values(APPROVAL_NUMBER_COUNTER)
        .execute();
  },
});
