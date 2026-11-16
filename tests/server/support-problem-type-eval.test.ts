import { readFile } from 'node:fs/promises';
import { expect, test } from 'vitest';
import { problemTypeEval } from '../../server/providers/support-agents/eval-problem-type.js';
import { PROBLEM_TYPES } from '../../server/support/ai-values.js';

test('separate problem type cases cover four classifications without changing the original triage judge', async () => {
  const set = JSON.parse(
    await readFile(
      new URL('../../ai/evals/problem-type.json', import.meta.url),
      'utf8',
    ),
  );
  expect(set.cases.map((item: { expect: string }) => item.expect)).toEqual([
    ...PROBLEM_TYPES,
  ]);
  const prepare = await problemTypeEval.prepare({
    skill: { text: 'Triage', version: 'test' },
    agents: {} as never,
    set,
  });
  for (const item of set.cases) {
    const { request, judge } = await prepare(item);
    expect(request.system).toContain('problemType');
    expect(
      judge(
        JSON.stringify({
          tagIds: [],
          priority: 'normal',
          problemType: item.expect,
          reason: 'classification',
        }),
      ),
    ).toEqual([]);
    expect(
      judge(
        JSON.stringify({
          tagIds: [],
          priority: 'normal',
          reason: 'missing classification',
        }),
      ),
    ).toHaveLength(1);
  }
});
