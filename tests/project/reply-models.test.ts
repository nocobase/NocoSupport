import path from 'node:path';
import { runInNewContext } from 'node:vm';
import { francAll } from 'franc-min';
import { build } from 'vite';
import { expect, it } from 'vitest';

import { LATIN_LANGUAGES } from '../../client/pages/support/tickets/detail/reply-languages.js';
import { replyModels } from '../../scripts/reply-models.js';

it('keeps reply language rankings identical to franc-min with the original allow list', async () => {
  const input = path.resolve(
    import.meta.dirname,
    '../../client/pages/support/tickets/detail/reply-language-data.ts',
  );
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [
      replyModels(),
      {
        name: 'isolate-reply-detector',
        load(id) {
          if (id === input)
            return "import { francAll } from 'franc-min'; globalThis.rank = francAll;";
        },
      },
    ],
    build: {
      write: false,
      rollupOptions: { input, output: { format: 'iife' } },
    },
  });
  if ('on' in output || Array.isArray(output))
    throw new Error('Expected a single build');
  const chunk = output.output.find((item) => item.type === 'chunk');
  if (!chunk) throw new Error('Missing detector');
  expect(Object.keys(chunk.modules)).toContain('\0nocosupport:reply-models');
  const browser = { rank: francAll };
  runInNewContext(chunk.code, browser);
  expect(browser.rank).not.toBe(francAll);
  const options = { only: Object.keys(LATIN_LANGUAGES), minLength: 20 };
  for (const words of [
    'Please send us the latest version of your application.',
    'Gracias por la información que nos ha proporcionado.',
    'Nous travaillons à une solution et vous tiendrons au courant.',
    'لم يتم حل المشكلة حتى الآن، يرجى المحاولة مرة أخرى.',
    '1234',
  ]) {
    expect(browser.rank(words, options)).toEqual(francAll(words, options));
  }
});
