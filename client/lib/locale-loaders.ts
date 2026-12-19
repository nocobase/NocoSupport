import type { LocaleLoaders } from '@nocobase/i18n';

const packs = new Map<string, Promise<Record<string, object>>>();

// All namespace loaders for a language share the same request, including during a switch.
function loadPack(url: string) {
  let pending = packs.get(url);
  if (!pending) {
    pending = fetch(url)
      .then(async (response) => {
        if (!response.ok)
          throw new Error(`Locale request failed (${response.status})`);
        return (await response.json()) as Record<string, object>;
      })
      .catch((error: unknown) => {
        packs.delete(url);
        throw error;
      });
    packs.set(url, pending);
  }
  return pending;
}

export function localeLoaders(
  namespace: string,
  files: Record<string, string>,
): LocaleLoaders {
  return Object.fromEntries(
    Object.entries(files).map(([locale, url]) => [
      locale,
      async () => {
        const resource = (await loadPack(url))[namespace];
        if (!resource)
          throw new Error(`Missing translations for ${namespace} (${locale})`);
        return { default: resource };
      },
    ]),
  );
}
