import { data } from 'franc-min/data.js';
import type { Plugin } from 'vite';
import { LATIN_LANGUAGES } from '../client/pages/support/tickets/detail/reply-languages.js';

// franc-min builds every trigram dictionary before applying "only". Limit the
// reply detector to those same models, keeping script detection and tie order.
// Other importers (including the server) still get the original library.
export function replyModels(): Plugin {
  const suffix = '?reply-models';
  const models = '\0nocosupport:reply-models';
  return {
    name: 'nocosupport:reply-models',
    apply: 'build',
    enforce: 'pre',
    async resolveId(source, importer) {
      if (
        source === 'franc-min' &&
        importer?.endsWith('/tickets/detail/reply-language-data.ts')
      ) {
        const entry = await this.resolve(source, importer, { skipSelf: true });
        if (entry) return entry.id + suffix;
      }
      if (source === './data.js' && importer?.endsWith(suffix)) return models;
    },
    load(id) {
      if (id !== models) return;
      const filtered = Object.fromEntries(
        Object.entries(data).map(([script, languages]) => [
          script,
          Object.fromEntries(
            Object.entries(languages).filter(([code]) =>
              Object.hasOwn(LATIN_LANGUAGES, code),
            ),
          ),
        ]),
      );
      return `export const data = ${JSON.stringify(filtered)};`;
    },
  };
}
