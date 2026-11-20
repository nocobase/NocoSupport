import { defineMigration } from '@nocobase/db';

// A ticket's summary and its next step are one answer of one run now, under one switch, `nextStep`. The agent settings
// record had a switch for each: the summary's (`summary`) is taken out of the record, and the one that stays is on when
// either was, so nobody who had a summary loses it. A record without a `nextStep` of its own had it on by default.
// `down` gives the summary its switch back, set as the one that stayed.

type Values = Record<string, unknown>;

const valuesOf = (value: unknown): Values | null => {
  if (typeof value === 'string') {
    try {
      const parsed: unknown = JSON.parse(value);
      return parsed && typeof parsed === 'object' ? (parsed as Values) : null;
    } catch {
      return null;
    }
  }
  return value && typeof value === 'object' ? (value as Values) : null;
};

export default defineMigration({
  name: '202611200100_merge_agent_summary_into_next_step',
  async up({ query }) {
    const row = await query
      .selectFrom('supportSettings')
      .select('values')
      .where('key', '=', 'agent')
      .executeTakeFirst();
    const values = valuesOf(row?.values);
    if (!values || !('summary' in values)) return;
    const { summary, ...rest } = values;
    const nextStep = rest.nextStep === 'off' ? 'off' : 'on';
    await query
      .updateTable('supportSettings')
      .set({
        values: JSON.stringify({
          ...rest,
          nextStep: summary === 'on' || nextStep === 'on' ? 'on' : 'off',
        }),
      })
      .where('key', '=', 'agent')
      .execute();
  },
  async down({ query }) {
    const row = await query
      .selectFrom('supportSettings')
      .select('values')
      .where('key', '=', 'agent')
      .executeTakeFirst();
    const values = valuesOf(row?.values);
    if (!values || 'summary' in values) return;
    await query
      .updateTable('supportSettings')
      .set({
        values: JSON.stringify({
          ...values,
          summary: values.nextStep === 'off' ? 'off' : 'on',
        }),
      })
      .where('key', '=', 'agent')
      .execute();
  },
});
