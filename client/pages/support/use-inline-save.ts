import { useApiClient, useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useCallback, useEffect, useRef, useState } from 'react';

import { changedRecord, reasonOf, statusOf, violatedFields } from './errors.js';

export interface InlineSaveOptions<T extends { readonly version: number }> {
  /** The record's PATCH path, such as `companies/12`. */
  readonly path: string;
  /** The record as the card shows it: its `version` goes with every save. */
  readonly record: T;
  /** Called with the record the endpoint answered (or the latest one after a conflict), merged by the caller. */
  readonly onSaved: (record: T, response: unknown) => void;
  /** Called when the endpoint says the record no longer exists. */
  readonly onNotFound: () => void;
  /** A field error's message for a known `reason`, or for the field the server named. */
  readonly fieldMessage: (field: string, reason: string | undefined) => string;
}

export interface InlineSave {
  /** The field being saved, for the spinner beside it. */
  readonly saving: string | null;
  /** Field errors from the last save of each field, shown below the value while it stays in editing. */
  readonly errors: Readonly<Record<string, string>>;
  /** Set after a 403: the card turns read-only until it is loaded again. */
  readonly denied: boolean;
  /**
   * Saves one field. Resolves `false` for a field error, which keeps a text value in editing with what the user
   * typed (`property-fields`); resolves `true` otherwise, including the failures that put the value back.
   */
  readonly save: (
    field: string,
    value: unknown,
    /** Several fields saved together under `field`'s name, such as a location's country, state, city and address. */
    values?: Readonly<Record<string, unknown>>,
  ) => Promise<boolean>;
  /** Forgets a field's error, when the user leaves the value as it was. */
  readonly clearError: (field: string) => void;
}

/**
 * Saving a record's particulars in place (design I-6): one PATCH per field with the version that was read. A 409
 * shows the latest record with an error toast, a 403 restores the value and makes the card read-only, a 404 reports
 * the record gone, and anything else restores the value with an error toast. Success raises no toast.
 */
export function useInlineSave<T extends { readonly version: number }>({
  path,
  record,
  onSaved,
  onNotFound,
  fieldMessage,
}: InlineSaveOptions<T>): InlineSave {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const { refresh: refreshSession } = useAuthentication();
  const [saving, setSaving] = useState<string | null>(null);
  const [errors, setErrors] = useState<Readonly<Record<string, string>>>({});
  const [denied, setDenied] = useState(false);
  // The version of the latest record the card holds, read when a save starts; saves one after another each carry
  // the version the previous one answered.
  const versionRef = useRef(record.version);
  useEffect(() => {
    versionRef.current = record.version;
  }, [record.version]);

  const clearError = useCallback((field: string) => {
    setErrors((current) => {
      if (!(field in current)) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }, []);

  const save = useCallback(
    async (
      field: string,
      value: unknown,
      values?: Readonly<Record<string, unknown>>,
    ): Promise<boolean> => {
      setSaving(field);
      try {
        const response = await api.request<{ data: T }>({
          path,
          method: 'PATCH',
          json: {
            version: versionRef.current,
            ...(values ?? { [field]: value }),
          },
        });
        versionRef.current = response.data.version;
        clearError(field);
        onSaved(response.data, response);
        return true;
      } catch (error: unknown) {
        const status = statusOf(error);
        const latest = changedRecord<T>(error);
        if (latest) {
          versionRef.current = latest.version;
          clearError(field);
          onSaved(latest, undefined);
          toaster.show({
            type: 'error',
            title: t('support.saveError.changed'),
          });
          return true;
        }
        if (status === 400 || status === 409) {
          const fields = violatedFields(error);
          // The value the user is editing is the one the server refused, whatever field it names.
          if (fields.length > 0 || reasonOf(error)) {
            setErrors((current) => ({
              ...current,
              [field]: fieldMessage(fields[0] ?? field, reasonOf(error)),
            }));
            return false;
          }
        }
        clearError(field);
        if (status === 401) {
          // The session ended: signing in again is the way forward, started by the user (api.md).
          toaster.show({
            type: 'error',
            title: t('status.sessionExpired'),
            action: {
              label: t('actions.signInAgain'),
              onClick: () => void refreshSession(),
            },
          });
        } else if (status === 403) {
          setDenied(true);
          toaster.show({
            type: 'error',
            title: t('support.saveError.forbidden'),
          });
        } else if (status === 404) {
          onNotFound();
        } else {
          toaster.show({ type: 'error', title: t('support.saveError.failed') });
        }
        return true;
      } finally {
        setSaving(null);
      }
    },
    [
      api,
      path,
      onSaved,
      onNotFound,
      fieldMessage,
      clearError,
      toaster,
      t,
      refreshSession,
    ],
  );

  return { saving, errors, denied, save, clearError };
}
