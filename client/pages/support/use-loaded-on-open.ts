import { useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ComponentType, useState } from 'react';

/** A component in a file of its own, loaded once, when what holds it is about to open. */
export interface LoadedOnOpen<Props> {
  readonly load: () => Promise<ComponentType<Props>>;
  readonly loaded: () => ComponentType<Props> | undefined;
}

export function loadedOnOpen<Props>(
  load: () => Promise<ComponentType<Props>>,
): LoadedOnOpen<Props> {
  let component: ComponentType<Props> | undefined;
  return {
    load: async () => (component ??= await load()),
    loaded: () => component,
  };
}

/**
 * Opens a form that is not part of the page's first screen, such as a list's New row: `preload` as its button is
 * pointed at or focused, `open` on the click. What is on the page stays until the form is there, so nothing blinks and
 * the form takes the focus as it appears. Should it fail to load, a toast says so and the next click tries again.
 */
export function useLoadedOnOpen<Props>(source: LoadedOnOpen<Props>): {
  readonly Form: ComponentType<Props> | undefined;
  readonly preload: () => void;
  readonly open: (then: () => void) => void;
} {
  const { t } = useTranslation();
  const toaster = useToaster();
  const [form, setForm] = useState(source.loaded);
  return {
    Form: form,
    preload: () => {
      // A failure here is left to the click, which says so.
      source.load().catch(() => undefined);
    },
    open: (then) => {
      const loaded = source.loaded();
      if (loaded) {
        setForm(() => loaded);
        then();
        return;
      }
      source.load().then(
        (component) => {
          setForm(() => component);
          then();
        },
        () => {
          toaster.show({
            type: 'error',
            title: t('support.error.requestFailed'),
          });
        },
      );
    },
  };
}
