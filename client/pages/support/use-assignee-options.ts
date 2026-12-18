import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useCallback, useEffect, useState } from 'react';

import type { PropertyOption } from '#components/property-fields';
import { sharedFirstRead } from '#hooks/shared-read';

import type { Named } from './types.js';

/**
 * The people an owner can be, for an editable card's owner select: the enabled people `/supportAssignees` answers
 * (up to 500, by name: a select without search lists the whole team), with the current owner kept among them so the value always shows its name. Loaded only
 * while the card may be edited, since the endpoint needs create or edit permission.
 */
export function useAssigneeOptions(
  enabled: boolean,
  current: Named | null,
): readonly PropertyOption[] {
  const api = useApiClient();
  const [people, setPeople] = useState<Named[]>([]);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    // Shared with another select of the page opening at the same time, such as the participants' beside the owner's.
    sharedFirstRead<{ data: Named[] }>(
      api,
      'supportAssignees?limit=500',
      controller.signal,
    ).then(
      ({ data }) => {
        if (!controller.signal.aborted) setPeople(data);
      },
      // Without the list, the select still offers the current owner; a save then reports its own failure.
      () => undefined,
    );
    return () => controller.abort();
  }, [api, enabled]);
  const options = people.map((person) => ({
    value: person.id,
    label: person.name,
  }));
  if (current && !options.some((option) => option.value === current.id))
    options.unshift({ value: current.id, label: current.name });
  return options;
}

/** Confirms a particular's copy button in a toast (design I-7), or says to copy by hand when the browser refused. */
export function useCopyToast(): (copied: boolean) => void {
  const { t } = useTranslation();
  const toaster = useToaster();
  return useCallback(
    (copied: boolean) => {
      toaster.show(
        copied
          ? { type: 'success', title: t('support.copied') }
          : { type: 'error', title: t('support.copyFailed') },
      );
    },
    [t, toaster],
  );
}
