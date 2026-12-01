import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { Badge } from './ui/badge.js';
import { Button } from './ui/button.js';
import { Field, FieldDescription, FieldLabel } from './ui/field.js';
import { Input } from './ui/input.js';

import { CONNECTIONS_NS } from '../constants.js';
import type { ConnectionSecretsDraft } from '../registry.js';

export interface ConnectionSecretInputProps {
  /** The secret field's name, as the platform registers it. */
  readonly field: string;
  readonly label: string;
  readonly description?: string;
  readonly id?: string;
  readonly secrets: ConnectionSecretsDraft;
  readonly secretsSet: readonly string[];
  readonly onSecretsChange: (secrets: ConnectionSecretsDraft) => void;
  readonly disabled?: boolean;
}

/**
 * A write-only secret field for a platform's connection form: it shows whether a value is saved, never the value. Left
 * empty, the saved value stays; Clear removes it on save.
 */
export function ConnectionSecretInput({
  field,
  label,
  description,
  id = `connection-secret-${field}`,
  secrets,
  secretsSet,
  onSecretsChange,
  disabled = false,
}: ConnectionSecretInputProps): ReactElement {
  const { t } = useTranslation(CONNECTIONS_NS);
  const saved = secretsSet.includes(field);
  const draft = secrets[field];
  const cleared = draft === null;
  const change = (value: string | null | undefined) => {
    const next: Record<string, string | null> = { ...secrets };
    if (value === undefined || value === '') delete next[field];
    else next[field] = value;
    onSecretsChange(next);
  };
  return (
    <Field>
      <div className='flex items-center gap-2'>
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        <Badge variant={saved && !cleared ? 'secondary' : 'outline'}>
          {cleared
            ? t('secret.cleared')
            : saved
              ? t('secret.set')
              : t('secret.notSet')}
        </Badge>
      </div>
      <div className='flex gap-2'>
        <Input
          id={id}
          type='password'
          autoComplete='new-password'
          disabled={disabled}
          value={typeof draft === 'string' ? draft : ''}
          placeholder={saved ? t('secret.keepPlaceholder') : undefined}
          onChange={(event) => change(event.target.value)}
        />
        {saved && !disabled ? (
          <Button
            type='button'
            variant='ghost'
            onClick={() => change(cleared ? undefined : null)}
          >
            {cleared ? t('secret.undoClear') : t('secret.clear')}
          </Button>
        ) : null}
      </div>
      {description ? <FieldDescription>{description}</FieldDescription> : null}
    </Field>
  );
}
