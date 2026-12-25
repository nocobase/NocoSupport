import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useState } from 'react';
import {
  useLocation,
  useNavigate,
  useOutletContext,
  useSearchParams,
} from 'react-router';

import { FeedbackForm } from '#components/feedback-form';
import { RouteDialog } from '#components/route-dialog';
import { Button } from '#components/ui/button';
import { Checkbox } from '#components/ui/checkbox';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from '#components/ui/field';
import { Input } from '#components/ui/input';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#components/ui/select';
import { Spinner } from '#components/ui/spinner';
import { useRouteOverlay } from '#components/use-route-overlay';
import { useListData } from '#hooks/use-list-data';

import { reasonOf, statusOf } from '../../errors.js';
import { capabilityOfSkill } from '../capabilities.js';
import type { EvalsOutletContext } from './index.js';
import { FormFailure } from '../../form-failure.js';
import { RequiredMark } from '../../required-mark.js';

const FORM_ID = 'agent-eval-run-form';
const DEFAULT_RUNS = 3;

/** `GET /api/agents/models?kind=chat`: the enabled services with their chat models, labelled as Agent settings lists them. */
interface ModelService {
  readonly name: string;
  readonly models: readonly {
    readonly value: string;
    readonly label: string;
  }[];
}

/**
 * Route `/settings/agent-evals/run`: start evaluations on this page. The sets, a model from the model services and the attempts
 * per case, with the calls to the real model that makes said in the dialog itself, where a second dialog asked to
 * confirm them; they run in the background (`POST /supportEvalJobs`). Only for whoever has the Agent settings' `evaluate`, which the server checks again.
 */
export default function RunEvalDialog(): ReactElement {
  const { t } = useTranslation();
  // Held here for the footer's button, which is outside the form that starts them.
  const [starting, setStarting] = useState(false);
  return (
    <RouteDialog
      title={t('agentEvals.runDialog.title')}
      description={t('agentEvals.runDialog.description')}
      className='sm:max-w-3xl'
      footer={<Footer starting={starting} />}
    >
      <RunEvalForm starting={starting} setStarting={setStarting} />
    </RouteDialog>
  );
}

function Footer({ starting }: { readonly starting: boolean }): ReactElement {
  const { t } = useTranslation();
  const { close } = useRouteOverlay();
  return (
    <>
      <Button
        type='button'
        variant='outline'
        disabled={starting}
        onClick={() => void close()}
      >
        {t('actions.cancel')}
      </Button>
      <Button type='submit' form={FORM_ID} disabled={starting}>
        {starting ? <Spinner data-icon='inline-start' /> : null}
        {starting
          ? t('agentEvals.runDialog.starting')
          : t('agentEvals.runDialog.start')}
      </Button>
    </>
  );
}

function RunEvalForm({
  starting,
  setStarting,
}: {
  readonly starting: boolean;
  readonly setStarting: (starting: boolean) => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const navigate = useNavigate();
  const location = useLocation();
  const { sets, jobs, reloadAll } = useOutletContext<EvalsOutletContext>();
  const services = useListData<{ data: ModelService[] }>(
    'agents/models?kind=chat',
  );
  const busy = new Set(jobs.map((job) => job.evalSet));
  // A set's card opens the dialog with that set (`?set=`) already chosen, unless it is under way.
  const [params] = useSearchParams();
  // oxlint-disable-next-line react/hook-use-state -- Keep the initial value for this mount.
  const [initialChosen] = useState<readonly string[]>(() => {
    const named = params.get('set');
    return named &&
      !busy.has(named) &&
      sets.some((set) => set.evalSet === named)
      ? [named]
      : [];
  });
  const [chosen, setChosen] = useState<readonly string[]>(initialChosen);
  // The model the agent uses, as Agent settings has it, is the one chosen until another is: `undefined` while none
  // has been picked here.
  const setting = useListData<{
    data: {
      values: { model: { modelService: string; model: string } | null };
    };
  }>('supportSettings/agent');
  const [picked, setPicked] = useState<string>();
  const [runs, setRuns] = useState(String(DEFAULT_RUNS));
  const [errors, setErrors] = useState<{
    sets?: string;
    model?: string;
    runs?: string;
    root?: string;
  }>({});

  const available = sets.filter((set) => !busy.has(set.evalSet));
  const allChosen =
    available.length > 0 &&
    available.every((set) => chosen.includes(set.evalSet));
  const runCount = Number(runs);
  const runsValid =
    /^\d+$/u.test(runs.trim()) && runCount >= 1 && runCount <= 10;
  const cases = sets
    .filter((set) => chosen.includes(set.evalSet))
    .reduce((sum, set) => sum + set.cases, 0);
  const options = (services.data?.data ?? []).flatMap((service) =>
    service.models.map((option) => ({
      value: `${service.name}/${option.value}`,
      label: option.label,
    })),
  );
  const items = Object.fromEntries(
    options.map((option) => [option.value, option.label]),
  );
  const used = setting.data?.data.values.model;
  const usedValue = used ? `${used.modelService}/${used.model}` : '';
  // A model the settings name that no enabled service offers now is not chosen for them.
  const model = picked ?? (items[usedValue] ? usedValue : '');

  function check(): Promise<void> | undefined {
    const next = {
      sets: chosen.length ? undefined : t('agentEvals.runDialog.setsRequired'),
      model: model ? undefined : t('agentEvals.runDialog.modelRequired'),
      runs: runsValid ? undefined : t('agentEvals.runDialog.runsInvalid'),
    };
    setErrors(next);
    if (!next.sets && !next.model && !next.runs && !starting) return start();
    return undefined;
  }

  async function start(): Promise<void> {
    setStarting(true);
    try {
      await api.request({
        path: 'supportEvalJobs',
        method: 'POST',
        json: {
          // In the page's order, which is the order they run in.
          sets: sets
            .map((set) => set.evalSet)
            .filter((name) => chosen.includes(name)),
          model,
          runs: runCount,
        },
      });
      toaster.show({
        type: 'success',
        title: t('agentEvals.runDialog.started'),
      });
      reloadAll();
      // Within the start, so leaving does not ask to discard what was just started; not `close()`, which waits while a
      // FeedbackForm's save runs.
      await navigate(
        { pathname: '..', search: location.search },
        { replace: true },
      );
    } catch (failure: unknown) {
      setErrors({
        root:
          reasonOf(failure) === 'EVAL_SET_RUNNING'
            ? t('agentEvals.runDialog.alreadyRunning')
            : statusOf(failure) === 403
              ? t('agentEvals.runDialog.forbidden')
              : t('agentEvals.runDialog.failed'),
      });
      reloadAll();
    } finally {
      setStarting(false);
    }
  }

  return (
    <>
      {/* A FeedbackForm, so the dialog knows what is unsaved and that a start is under way: the close after it does not
          ask to discard, and leaving untouched does not either. The attempts are checked by `check`, not the browser. */}
      <FeedbackForm
        id={FORM_ID}
        noValidate
        submitting={starting}
        // The sets in the page's order, so ticking one off and on again changes nothing.
        values={() => ({
          sets: sets
            .map((set) => set.evalSet)
            .filter((name) => chosen.includes(name)),
          model: picked,
          runs,
        })}
        savedValues={{
          sets: initialChosen,
          model: undefined,
          runs: String(DEFAULT_RUNS),
        }}
        onSubmit={(event) => {
          event.preventDefault();
          return check();
        }}
      >
        <FieldGroup>
          {errors.root ? <FormFailure message={errors.root} /> : null}
          <FieldSet data-invalid={Boolean(errors.sets)}>
            {/* Select all and Clear all stand at the row's end, both always there: each is dimmed when it would
                change nothing, with every set chosen or with none. */}
            <div className='flex items-center justify-between gap-3'>
              <FieldLegend variant='label' className='mb-0'>
                {t('agentEvals.runDialog.sets')}
                <RequiredMark />
              </FieldLegend>
              <div className='flex items-center gap-3'>
                <Button
                  type='button'
                  variant='link'
                  size='sm'
                  className='h-auto p-0 font-normal hover:no-underline'
                  disabled={allChosen || !available.length}
                  onClick={() => {
                    setChosen(available.map((set) => set.evalSet));
                    setErrors((current) => ({ ...current, sets: undefined }));
                  }}
                >
                  {t('agentEvals.runDialog.selectAll')}
                </Button>
                <Button
                  type='button'
                  variant='link'
                  size='sm'
                  className='h-auto p-0 font-normal hover:no-underline'
                  disabled={!chosen.length}
                  onClick={() => setChosen([])}
                >
                  {t('agentEvals.runDialog.clearAll')}
                </Button>
              </div>
            </div>
            <div className='grid gap-x-6 gap-y-3 sm:grid-cols-2'>
              {sets.map((set) => {
                const id = `${FORM_ID}-set-${set.evalSet}`;
                const running = busy.has(set.evalSet);
                const capability = capabilityOfSkill(set.skill);
                return (
                  <Field
                    key={set.evalSet}
                    orientation='horizontal'
                    className='items-start'
                  >
                    <Checkbox
                      id={id}
                      className='mt-0.5'
                      checked={chosen.includes(set.evalSet)}
                      disabled={running}
                      onCheckedChange={(checked) => {
                        setChosen((current) =>
                          checked
                            ? [...current, set.evalSet]
                            : current.filter((name) => name !== set.evalSet),
                        );
                        setErrors((current) => ({
                          ...current,
                          sets: undefined,
                        }));
                      }}
                    />
                    <FieldLabel
                      htmlFor={id}
                      className='min-w-0 flex-col items-start gap-0.5 font-normal'
                    >
                      {/* By the skill it evaluates, as its card is headed, and under it the capability that skill
                          belongs to with the set's size: two lines, since on one a long capability name and the
                          skill's each wrapped where they would. A skill no capability follows, as the
                          assistant's, has its size alone. */}
                      <span className='break-words'>{set.skill}</span>
                      <span className='text-xs text-muted-foreground tabular-nums'>
                        {capability ? (
                          <>
                            {/* A space before the dot, so a line too short for both breaks there and the size goes
                                under the name whole, where it took the name's last word with it and left a gap at
                                the line's end. */}
                            {t(`agentSettings.${capability}`)}{' '}
                            <span aria-hidden className='mr-1'>
                              ·
                            </span>
                          </>
                        ) : null}
                        <span className='whitespace-nowrap'>
                          {running
                            ? t('agentEvals.runDialog.underWay')
                            : t('agentEvals.caseCount', { count: set.cases })}
                        </span>
                      </span>
                    </FieldLabel>
                  </Field>
                );
              })}
            </div>
            <FieldError
              errors={[errors.sets ? { message: errors.sets } : undefined]}
            />
          </FieldSet>

          {/* The model and the attempts side by side: two short fields, one row. */}
          <div className='grid gap-x-6 gap-y-5 sm:grid-cols-2'>
            <Field data-invalid={Boolean(errors.model)}>
              <FieldLabel htmlFor={`${FORM_ID}-model`}>
                {t('agentEvals.runDialog.model')}
                <RequiredMark />
              </FieldLabel>
              <Select
                value={model}
                items={items}
                disabled={!options.length}
                onValueChange={(value) => {
                  setPicked(String(value ?? ''));
                  setErrors((current) => ({ ...current, model: undefined }));
                }}
              >
                <SelectTrigger
                  id={`${FORM_ID}-model`}
                  className='w-full'
                  aria-invalid={errors.model ? true : undefined}
                >
                  <SelectValue
                    placeholder={t('agentEvals.runDialog.chooseModel')}
                  />
                </SelectTrigger>
                <SelectContent>
                  {(services.data?.data ?? []).map((service) => (
                    <SelectGroup key={service.name}>
                      {service.models.map((option) => (
                        <SelectItem
                          key={option.value}
                          value={`${service.name}/${option.value}`}
                        >
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  ))}
                </SelectContent>
              </Select>
              {services.data && !options.length ? (
                <FieldDescription>
                  {t('agentEvals.runDialog.noModels')}
                </FieldDescription>
              ) : null}
              <FieldError
                errors={[errors.model ? { message: errors.model } : undefined]}
              />
            </Field>
            <Field data-invalid={Boolean(errors.runs)}>
              <FieldLabel htmlFor={`${FORM_ID}-runs`}>
                {t('agentEvals.runDialog.runs')}
                <RequiredMark />
              </FieldLabel>
              <Input
                id={`${FORM_ID}-runs`}
                type='number'
                inputMode='numeric'
                className='tabular-nums'
                aria-invalid={errors.runs ? true : undefined}
                value={runs}
                onChange={(event) => {
                  setRuns(event.target.value);
                  setErrors((current) => ({ ...current, runs: undefined }));
                }}
              />
              <FieldError
                errors={[errors.runs ? { message: errors.runs } : undefined]}
              />
            </Field>
          </div>

          {/* What starting costs, said here before the button and no longer asked in a second dialog: the calls
              to the real model once the sets, the model and the attempts say how many, and that they are charged
              either way. */}
          <p className='text-sm text-muted-foreground'>
            {chosen.length && model && runsValid
              ? t('agentEvals.runDialog.confirm', {
                  calls: cases * runCount,
                  model: items[model] ?? model,
                  cases,
                  runs: runCount,
                })
              : t('agentEvals.runDialog.cost')}
          </p>
        </FieldGroup>
      </FeedbackForm>
    </>
  );
}
