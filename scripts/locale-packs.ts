import path from 'node:path';
import { register } from 'tsx/esm/api';
import { normalizePath, type Plugin } from 'vite';

type Loaders = Record<string, () => Promise<{ default: unknown }>>;

// Keep each registered namespace's own list of locales (some rely on fallback).
// Evaluate its merges once at build time instead of shipping a module graph per language.
export function localePacks(root: string): Plugin {
  const client = normalizePath(path.join(root, 'client'));
  const prefix = '\0nocosupport:locale/';
  const packs = new Map<
    string,
    { ref: string; entries: Map<string, unknown> }
  >();
  const createLoader = () => register({ namespace: 'nocosupport-locales' });
  let loader: ReturnType<typeof createLoader>;
  return {
    buildStart() {
      packs.clear();
      loader = createLoader();
    },
    name: 'nocosupport:locale-packs',
    apply(config, env) {
      return (
        env.command === 'build' &&
        !config.build?.lib &&
        !config.build?.ssr &&
        !config.build?.watch
      );
    },
    resolveId(id) {
      if (id.startsWith(prefix)) return id;
    },
    async load(id) {
      if (id.startsWith(prefix)) {
        const pack = packs.get(id.slice(prefix.length));
        if (!pack) throw new Error(`Unknown locale pack ${id}`);
        return `export default import.meta.ROLLUP_FILE_URL_${pack.ref};`;
      }
      const owner =
        id === client + '/locales/index.ts'
          ? 'app'
          : (id.match(
              /\/(?:@nocobase|packages)\/(app-plugin-[^/]+)\/client\/locales\/index\.ts$/,
            )?.[1] ??
            id.match(
              /\/@nocobase\/(app-client|audit)\/dist\/locales\/index\.js$/,
            )?.[1]);
      // Authentication already imports its English error messages statically.
      // Keep its normal loaders so Rollup reuses that module.
      if (!owner || owner === 'app-plugin-authentication') return;

      const { default: loaders } = (await loader.import(
        id,
        import.meta.url,
      )) as { default: Loaders };
      const imports = [
        `import { localeLoaders } from ${JSON.stringify(client + '/lib/locale-loaders.ts')};`,
      ];
      const files: string[] = [];
      for (const [locale, load] of Object.entries(loaders)) {
        let pack = packs.get(locale);
        if (!pack) {
          const ref = this.emitFile({
            type: 'asset',
            name: `translations-${locale}.json`,
          });
          pack = { ref, entries: new Map() };
          packs.set(locale, pack);
        }
        if (pack.entries.has(owner))
          throw new Error(`Duplicate locale namespace ${owner}`);
        pack.entries.set(owner, (await load()).default);
        const variable = 'url' + files.length;
        imports.push(
          `import ${variable} from ${JSON.stringify(prefix + locale)};`,
        );
        files.push(`${JSON.stringify(locale)}:${variable}`);
      }
      return `${imports.join('\n')}\nexport default localeLoaders(${JSON.stringify(owner)}, {${files.join(',')}});`;
    },
    async buildEnd(error) {
      await loader();
      if (error) return;
      for (const { ref, entries } of packs.values()) {
        const namespaces = Object.fromEntries(
          [...entries].sort(([a], [b]) => a.localeCompare(b)),
        );
        this.setAssetSource(ref, JSON.stringify(namespaces));
      }
    },
  };
}
