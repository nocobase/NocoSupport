import { useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useRef } from 'react';

import { DiscardScope } from '#components/discard-guard';
import { FeedbackForm } from '#components/feedback-form';
import { SessionExpiredAlert } from '#components/session-expired-alert';
import { Alert, AlertDescription } from '#components/ui/alert';
import { Button } from '#components/ui/button';
import { Card, CardContent } from '#components/ui/card';
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '#components/ui/field';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from '#components/ui/input-group';
import { Separator } from '#components/ui/separator';
import { Spinner } from '#components/ui/spinner';
import { Switch } from '#components/ui/switch';

import { wholeNumber } from './numbers.js';
import {
  GROUP_SPECS,
  type ParameterGroup,
  parameterFieldId,
  parameterHeadingId,
} from './parameter-specs.js';
import {
  type ParameterGroupState,
  textOf,
  useParameterGroup,
} from './use-parameter-group.js';

/**
 * Ticket rules' settings in one card with one Save: the parameter groups are its sections. The server saves a group at a
 * time, so Save checks every changed group first and then saves them one after another; one that fails says so in its
 * own section and keeps its input. A 403 turns the card read-only, focus on the heading of the group refused.
 */
export function TicketRulesCard({
  waiting,
  reopening,
  canUpdate,
  onSaved,
}: {
  readonly waiting: ParameterGroup;
  readonly reopening: ParameterGroup;
  readonly canUpdate: boolean;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const toaster = useToaster();
  const cardRef = useRef<HTMLDivElement>(null);
  const states = [
    useParameterGroup('tickets', waiting, GROUP_SPECS.waitingCustomer, onSaved),
    useParameterGroup('tickets', reopening, GROUP_SPECS.reopening, onSaved),
  ];
  const readOnly =
    !canUpdate || states.some((state) => state.problem === 'forbidden');
  const saving = states.some((state) => state.saving);

  async function save(changed: readonly ParameterGroupState[]): Promise<void> {
    const wrong = changed
      .map((state) => ({ state, field: state.check() }))
      .find((item) => item.field !== null);
    if (wrong?.field) {
      wrong.state.focus(wrong.field);
      return;
    }
    const before = changed[0]?.base.revision;
    const saved: ParameterGroup[] = [];
    for (const state of changed) {
      // The groups share one revision: the save just made moved it for this one too.
      const last = saved.at(-1);
      const answer = await state.save(
        last && state.base.revision === before
          ? { ...state.base, revision: last.revision }
          : state.base,
      );
      if (answer === 'forbidden')
        for (const other of changed) if (other !== state) other.reset();
      if (answer === null || answer === 'forbidden') break;
      saved.push(answer);
    }
    if (saved.length === 0) return;
    toaster.show({
      type: 'success',
      title: t('workflows.params.savedGroup', {
        // Named by the group when another one is still to be saved.
        group:
          saved.length === changed.length && changed.length > 1
            ? t('workflows.title')
            : saved
                .map((group) => t(`workflows.params.groups.${group.key}`))
                .join(', '),
      }),
    });
    onSaved();
  }

  return (
    <Card ref={cardRef}>
      <DiscardScope containerRef={cardRef}>
        <CardContent>
          <FeedbackForm
            noValidate
            className='flex flex-col gap-6'
            values={() => states.map((state) => state.values)}
            savedValues={states.map((state) => state.savedValues)}
            onSubmit={() => save(states.filter((state) => state.dirty))}
          >
            {readOnly ? (
              <p className='text-sm text-muted-foreground'>
                {t('workflows.params.readOnlyHint')}
              </p>
            ) : null}
            {states.flatMap((state, index) => [
              index > 0 ? <Separator key={`${state.group.key}-line`} /> : null,
              <ParameterSection
                key={state.group.key}
                state={state}
                readOnly={readOnly}
                onResave={() => void save([state])}
              />,
            ])}
            {readOnly ? null : (
              <div className='flex justify-end'>
                <Button
                  type='submit'
                  disabled={
                    saving ||
                    !states.some((state) => state.dirty) ||
                    states.some((state) => state.problem === 'changed')
                  }
                  focusableWhenDisabled
                >
                  {saving ? <Spinner data-icon='inline-start' /> : null}
                  {saving ? t('actions.saving') : t('actions.save')}
                </Button>
              </div>
            )}
          </FeedbackForm>
        </CardContent>
      </DiscardScope>
    </Card>
  );
}

/** One parameter group: what it does, what happened to its last save, and its fields. */
function ParameterSection({
  state,
  readOnly,
  onResave,
}: {
  readonly state: ParameterGroupState;
  readonly readOnly: boolean;
  readonly onResave: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const { group, spec, draft, errors, problem, change } = state;
  const days = spec.fields.filter((field) => field.kind === 'days');
  return (
    <section
      aria-labelledby={parameterHeadingId(group.key)}
      className='flex flex-col gap-4'
    >
      <div className='flex flex-col gap-1'>
        <h2
          id={parameterHeadingId(group.key)}
          tabIndex={-1}
          className='text-base font-medium outline-none'
        >
          {t(`workflows.params.groups.${group.key}`)}
        </h2>
        <p className='text-sm text-muted-foreground'>{t(spec.description)}</p>
      </div>
      <FieldGroup>
        {problem === 'session' ? <SessionExpiredAlert /> : null}
        {problem === 'forbidden' ? (
          <Alert variant='destructive'>
            <AlertDescription>
              {t('workflows.params.forbidden')}
            </AlertDescription>
          </Alert>
        ) : null}
        {problem === 'changed' ? (
          <Alert variant='destructive'>
            {/* The column is narrow: the button goes under the sentence. */}
            <AlertDescription className='flex flex-col items-start gap-2'>
              <span>{t('workflows.params.conflict')}</span>
              <Button
                type='button'
                variant='outline'
                size='sm'
                onClick={state.loadLatest}
              >
                {t('workflows.params.loadLatest')}
              </Button>
            </AlertDescription>
          </Alert>
        ) : null}
        {problem === 'savedAfterAll' ? (
          <Alert>
            <AlertDescription>
              {t('workflows.params.sameAsSaved')}
            </AlertDescription>
          </Alert>
        ) : null}
        {problem === 'unknown' || problem === 'notSaved' ? (
          <Alert variant='destructive'>
            <AlertDescription className='flex flex-col items-start gap-2'>
              <span>
                {problem === 'unknown'
                  ? t('workflows.params.unknown')
                  : t('workflows.params.notSavedYet')}
              </span>
              {problem === 'unknown' ? (
                <span className='flex flex-wrap gap-2'>
                  <Button
                    type='button'
                    variant='outline'
                    size='sm'
                    onClick={onResave}
                  >
                    {t('workflows.params.resave')}
                  </Button>
                  <Button
                    type='button'
                    variant='outline'
                    size='sm'
                    onClick={() => void state.checkCurrent()}
                  >
                    {t('workflows.params.checkCurrent')}
                  </Button>
                </span>
              ) : null}
            </AlertDescription>
          </Alert>
        ) : null}
        {errors._ ? (
          <p role='alert' className='text-sm text-destructive'>
            {errors._}
          </p>
        ) : null}

        {spec.fields.map((field) =>
          field.kind === 'switch' ? (
            <Field key={field.key} orientation='horizontal'>
              <Switch
                id={parameterFieldId(group.key, field.key)}
                checked={draft[field.key] === true}
                disabled={readOnly}
                onCheckedChange={(next: boolean) => change(field.key, next)}
              />
              <FieldLabel htmlFor={parameterFieldId(group.key, field.key)}>
                {t('workflows.params.enabled')}
              </FieldLabel>
            </Field>
          ) : null,
        )}
        <div className='flex flex-col gap-6 sm:flex-row sm:flex-wrap'>
          {days.map((field) => (
            <Field
              key={field.key}
              className={days.length > 1 ? 'sm:w-auto' : undefined}
              data-invalid={errors[field.key] ? true : undefined}
            >
              <FieldLabel htmlFor={parameterFieldId(group.key, field.key)}>
                {t(`workflows.params.${field.key}`)}
              </FieldLabel>
              <InputGroup className='sm:w-40'>
                <InputGroupInput
                  id={parameterFieldId(group.key, field.key)}
                  inputMode='numeric'
                  value={textOf(draft[field.key])}
                  disabled={readOnly}
                  aria-invalid={errors[field.key] ? true : undefined}
                  onChange={(event) => change(field.key, event.target.value)}
                  onBlur={(event) => {
                    const number = wholeNumber(event.target.value);
                    if (number !== null) change(field.key, String(number));
                  }}
                />
                <InputGroupAddon align='inline-end'>
                  <InputGroupText>{t('workflows.params.unit')}</InputGroupText>
                </InputGroupAddon>
              </InputGroup>
              {errors[field.key] ? (
                <FieldError>{errors[field.key]}</FieldError>
              ) : null}
            </Field>
          ))}
        </div>
        {spec.note ? (
          <p className='text-sm text-muted-foreground'>{t(spec.note)}</p>
        ) : null}
      </FieldGroup>
    </section>
  );
}
