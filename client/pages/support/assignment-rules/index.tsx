import { useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ColumnDef } from '@tanstack/react-table';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ArrowUpToLineIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  ShuffleIcon,
  Trash2Icon,
} from 'lucide-react';
import {
  type ReactElement,
  type RefObject,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Link, Outlet, useLocation } from 'react-router';

import { DataTable } from '#components/data-table';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { RecordLink } from '#components/record-link';
import { Button } from '#components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '#components/ui/dropdown-menu';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '#components/ui/empty';
import { Spinner } from '#components/ui/spinner';
import { useListData } from '#hooks/use-list-data';
import { useListLocation } from '#hooks/use-list-location';
import { useTableUrlState } from '#hooks/use-table-url-state';

import { ConfirmSwitch } from '../confirm-switch.js';
import { DeleteDialog, type DeleteTarget } from '../delete-dialog.js';
import { changedRecord, isUncertain, statusOf } from '../errors.js';
import { LoadError } from '../load-error.js';
import { TableSkeleton } from '../skeletons.js';
import {
  type Preset,
  type PresetKey,
  usePresetSwitch,
} from '../workflows/presets-model.js';
import { UnknownLine } from '../workflows/unknown-line.js';
import { useRuleFormat } from './format.js';
import type { AssignmentRule, AssignmentSetting } from './types.js';
import { Hint } from '#components/hint';

const PAGE_SIZES = [50, 100] as const;

/** What the editor pages over the list receive (design §5.2). */
export interface AssignmentRulesOutletContext {
  readonly reload: () => void;
  /** After a create or a save: the rule's menu button takes the focus once the list shows it. */
  readonly focusRule: (id: string) => void;
}

/**
 * Route `/settings/assignment-rules` (preset workflows design §5): who gets a new ticket created without an owner. On
 * creation the first enabled rule, in this order, whose conditions all hold picks the person. The feature's own switch
 * sits above the list; the order is the list's own (no column sorts); moving a rule sends the whole order to the atomic
 * reorder endpoint. Turning the feature or a rule off asks first (I2).
 */
export default function AssignmentRulesPage(): ReactElement {
  const { t } = useTranslation();
  const location = useLocation();
  const api = useApiClient();
  const toaster = useToaster();
  const { refresh } = useAuthentication();
  const format = useRuleFormat();
  const headingRef = useRef<HTMLSpanElement>(null);
  const update = useCan({
    resource: { type: 'settings', id: 'support.assignmentRules' },
    action: 'update',
  });
  const canUpdate = update.can;

  const { active } = useListLocation();
  const request = useListData<{ data: AssignmentRule[] }>('assignmentRules', {
    active,
    keepPreviousData: true,
  });
  const setting = useListData<{ data: AssignmentSetting }>(
    'supportSettings/assignment',
    { active, keepPreviousData: true },
  );
  const rows = request.data?.data;
  const tableState = useTableUrlState({
    active,
    revision: request.revision,
    defaultPageSize: 50,
    pageSizeOptions: PAGE_SIZES,
    sortColumns: [],
    defaultSorting: [],
    rowCount: !request.loading && !request.error ? rows?.length : undefined,
  });
  const { reload, replaceData } = request;
  const loading = request.loading && active;
  const error = tableState.error ?? request.error;
  const [moving, setMoving] = useState(false);
  const movingRef = useRef(false);

  // A moved, created or edited rule's menu button takes the focus at its place (A6), once the list shows it.
  const focusRuleRef = useRef<string | null>(null);
  useEffect(() => {
    const id = focusRuleRef.current;
    if (!id || loading) return;
    const button = document.querySelector<HTMLElement>(
      `[data-rule-menu="${CSS.escape(id)}"]`,
    );
    if (!button) return;
    focusRuleRef.current = null;
    button.focus();
  }, [rows, loading]);
  // A row's Enabled switch after its save: the reload re-renders the row, so focus returns to the new switch unless the
  // user has already moved it elsewhere.
  const focusSwitchRef = useRef<string | null>(null);
  useEffect(() => {
    const id = focusSwitchRef.current;
    if (!id || loading) return;
    const control = document.querySelector<HTMLElement>(
      `[data-rule-switch="${CSS.escape(id)}"] [role="switch"]`,
    );
    if (!control) return;
    focusSwitchRef.current = null;
    const active = document.activeElement;
    if (!active || active === document.body) control.focus();
  }, [rows, loading]);

  const outletContext = useMemo<AssignmentRulesOutletContext>(
    () => ({
      reload,
      focusRule: (id: string) => {
        focusRuleRef.current = id;
        reload();
      },
    }),
    [reload],
  );

  const [deletion, setDeletion] = useState<{
    readonly open: boolean;
    readonly target: DeleteTarget | null;
    readonly next: string | null;
  }>({ open: false, target: null, next: null });
  // After a delete the dialog returns focus to the next row's menu, or to the heading when it was the last row.
  const deletedNextRef = useRef<string | null>(null);
  const afterDeleteRef = useMemo<RefObject<HTMLElement | null>>(
    () => ({
      get current() {
        const id = deletedNextRef.current;
        return (
          (id
            ? document.querySelector<HTMLElement>(
                `[data-rule-menu="${CSS.escape(id)}"]`,
              )
            : null) ?? headingRef.current
        );
      },
    }),
    [],
  );

  const sessionToast = useCallback(
    () =>
      toaster.show({
        type: 'error',
        title: t('status.sessionExpired'),
        action: {
          label: t('actions.signInAgain'),
          onClick: () => void refresh(),
        },
      }),
    [refresh, t, toaster],
  );

  const toggle = useCallback(
    async (rule: AssignmentRule, enabled: boolean): Promise<void> => {
      try {
        await api.request({
          path: `assignmentRules/${encodeURIComponent(rule.id)}`,
          method: 'PATCH',
          json: { version: rule.version, enabled },
        });
        toaster.show({
          type: 'success',
          title: t(
            enabled
              ? 'assignmentRules.enabledToast'
              : 'assignmentRules.disabledToast',
            { name: rule.name },
          ),
        });
      } catch (failure: unknown) {
        const status = statusOf(failure);
        if (status === 401) sessionToast();
        else
          toaster.show({
            type: changedRecord(failure) ? 'info' : 'error',
            title: changedRecord(failure)
              ? t('assignmentRules.rowChanged')
              : status === 403
                ? t('assignmentRules.forbidden')
                : isUncertain(failure)
                  ? t('assignmentRules.rowUnknown', { name: rule.name })
                  : t('support.saveError.failed'),
          });
        if (status === 403)
          requestAnimationFrame(() => headingRef.current?.focus());
      } finally {
        focusSwitchRef.current = rule.id;
        reload();
      }
    },
    [api, reload, sessionToast, t, toaster],
  );

  const move = useCallback(
    async (rule: AssignmentRule, to: number): Promise<void> => {
      // One move at a time: the next waits for this one's answer.
      if (!rows || movingRef.current) return;
      const from = rows.indexOf(rule);
      if (from < 0 || to < 0 || to >= rows.length || from === to) return;
      const order = [...rows];
      order.splice(from, 1);
      order.splice(to, 0, rule);
      focusRuleRef.current = rule.id;
      movingRef.current = true;
      setMoving(true);
      try {
        const { data } = await api.request<{ data: AssignmentRule[] }>({
          path: 'assignmentRules/reorder',
          method: 'POST',
          json: {
            order: order.map((item) => ({
              id: item.id,
              version: item.version,
            })),
          },
        });
        replaceData({ data });
        toaster.show({
          type: 'success',
          title: t('assignmentRules.moved', { name: rule.name }),
        });
      } catch (failure: unknown) {
        const status = statusOf(failure);
        if (status === 401) sessionToast();
        else
          toaster.show({
            type: status === 409 ? 'info' : 'error',
            title:
              status === 409
                ? t('assignmentRules.reorderChanged')
                : status === 403
                  ? t('assignmentRules.forbidden')
                  : t('assignmentRules.reorderUnknown'),
          });
        reload();
      } finally {
        movingRef.current = false;
        setMoving(false);
      }
    },
    [api, reload, replaceData, rows, sessionToast, t, toaster],
  );

  // Auto-assignment saves like the overview's switches (design §3.3, §5.1): 409 re-send once, unknown with Retry, 403 read-only
  // with focus on the Card heading.
  const [featureDenied, setFeatureDenied] = useState(false);
  const featureForbidden = useCallback(() => {
    setFeatureDenied(true);
    requestAnimationFrame(() =>
      document.getElementById(FEATURE_HEADING)?.focus(),
    );
  }, []);
  const feature = usePresetSwitch(setting.reload, featureForbidden);
  const record = setting.data?.data;
  const featurePreset = useMemo<Preset | undefined>(
    () =>
      record
        ? {
            key: 'autoAssignment',
            enabled: record.values.enabled,
            summary: {},
            source: {
              kind: 'setting',
              key: 'assignment',
              version: record.version,
              values: record.values,
            },
            can: { update: canUpdate && !featureDenied },
          }
        : undefined,
    [canUpdate, featureDenied, record],
  );

  const columns = useMemo<ColumnDef<AssignmentRule>[]>(() => {
    const list: ColumnDef<AssignmentRule>[] = [
      {
        id: 'order',
        enableHiding: false,
        enableSorting: false,
        header: t('assignmentRules.columns.order'),
        cell: ({ row }) => (
          <span className='tabular-nums'>{row.index + 1}</span>
        ),
      },
      {
        id: 'name',
        enableHiding: false,
        enableSorting: false,
        header: t('assignmentRules.columns.name'),
        cell: ({ row }) =>
          canUpdate ? (
            <RecordLink
              className='block max-w-56 truncate'
              title={row.original.name}
              to={{
                pathname: `${encodeURIComponent(row.original.id)}/edit`,
                search: location.search,
              }}
            >
              {row.original.name}
            </RecordLink>
          ) : (
            <Hint
              text={row.original.name}
              render={<span className='block max-w-56 truncate' />}
            >
              {row.original.name}
            </Hint>
          ),
      },
      {
        id: 'conditions',
        enableSorting: false,
        header: t('assignmentRules.columns.conditions'),
        cell: ({ row }) => {
          const lines = format.conditions(row.original);
          return (
            <span className='flex max-w-80 flex-col gap-0.5'>
              {lines.map((line) => (
                <Hint
                  key={line}
                  text={line}
                  render={<span className='truncate' />}
                >
                  {line}
                </Hint>
              ))}
            </span>
          );
        },
      },
      {
        id: 'assignTo',
        enableSorting: false,
        header: t('assignmentRules.columns.assignTo'),
        cell: ({ row }) => {
          const text = format.assignTo(row.original);
          return (
            <Hint
              text={text}
              render={<span className='block max-w-72 truncate' />}
            >
              {text}
            </Hint>
          );
        },
      },
      {
        id: 'enabled',
        enableSorting: false,
        header: t('assignmentRules.columns.enabled'),
        cell: ({ row }) =>
          canUpdate ? (
            <span data-rule-switch={row.original.id} className='contents'>
              <ConfirmSwitch
                checked={row.original.enabled}
                label={t('assignmentRules.enableRule', {
                  name: row.original.name,
                })}
                confirmOff={{
                  title: t('assignmentRules.disable.title', {
                    name: row.original.name,
                  }),
                  description: t('assignmentRules.disable.description'),
                  action: t('assignmentRules.disable.confirm'),
                }}
                onChange={(next) => toggle(row.original, next)}
              />
            </span>
          ) : (
            <span className='text-sm text-muted-foreground'>
              {row.original.enabled
                ? t('assignmentRules.state.on')
                : t('assignmentRules.state.off')}
            </span>
          ),
      },
    ];
    if (canUpdate)
      list.push({
        id: 'actions',
        enableHiding: false,
        enableSorting: false,
        header: () => (
          <span className='sr-only'>{t('support.actions.label')}</span>
        ),
        cell: ({ row, table }) => {
          const rule = row.original;
          const index = row.index;
          const last = table.getCoreRowModel().rows.length - 1;
          return (
            <div className='flex justify-end'>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant='ghost'
                      size='icon-sm'
                      className='-mr-1.5'
                      data-rule-menu={rule.id}
                      aria-label={t('assignmentRules.rowActions', {
                        name: rule.name,
                      })}
                    />
                  }
                >
                  <MoreHorizontalIcon />
                </DropdownMenuTrigger>
                <DropdownMenuContent align='end' className='w-auto min-w-40'>
                  <DropdownMenuGroup>
                    <DropdownMenuItem
                      render={
                        <Link
                          to={{
                            pathname: `${encodeURIComponent(rule.id)}/edit`,
                            search: location.search,
                          }}
                        />
                      }
                    >
                      <PencilIcon />
                      {t('support.actions.edit')}
                    </DropdownMenuItem>
                    {/* At the ends the position is the reason (I7): disabled, no tooltip. */}
                    <DropdownMenuItem
                      disabled={index === 0}
                      onClick={() => void move(rule, index - 1)}
                    >
                      <ArrowUpIcon />
                      {t('assignmentRules.moveUp')}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      disabled={index === last}
                      onClick={() => void move(rule, index + 1)}
                    >
                      <ArrowDownIcon />
                      {t('assignmentRules.moveDown')}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      disabled={index === 0}
                      onClick={() => void move(rule, 0)}
                    >
                      <ArrowUpToLineIcon />
                      {t('assignmentRules.moveFirst')}
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
                  <DropdownMenuGroup>
                    <DropdownMenuItem
                      variant='destructive'
                      onClick={() => {
                        const all = table.getCoreRowModel().rows;
                        const next =
                          all[index + 1]?.original.id ??
                          all[index - 1]?.original.id ??
                          null;
                        setDeletion({
                          open: true,
                          next,
                          target: {
                            name: rule.name,
                            path: `assignmentRules/${encodeURIComponent(rule.id)}`,
                          },
                        });
                      }}
                    >
                      <Trash2Icon />
                      {t('support.actions.delete')}
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      });
    return list;
  }, [canUpdate, format, location.search, move, t, toggle]);

  const createButton = (
    <Button
      render={<Link to={{ pathname: 'new', search: location.search }} />}
      nativeButton={false}
    >
      <PlusIcon data-icon='inline-start' />
      {t('assignmentRules.new')}
    </Button>
  );

  let content: ReactElement;
  if (error) content = <LoadError error={error} onRetry={reload} />;
  else if (rows === undefined) content = <TableSkeleton />;
  else if (rows.length === 0)
    content = (
      <Empty className='min-h-48 border border-dashed'>
        <EmptyHeader>
          <EmptyMedia variant='icon'>
            <ShuffleIcon />
          </EmptyMedia>
          <EmptyTitle>{t('assignmentRules.empty.title')}</EmptyTitle>
          <EmptyDescription>
            {canUpdate
              ? t('assignmentRules.empty.description')
              : t('assignmentRules.empty.readOnly')}
          </EmptyDescription>
        </EmptyHeader>
        {canUpdate ? <EmptyContent>{createButton}</EmptyContent> : null}
      </Empty>
    );
  else
    content = (
      <div className={moving ? 'opacity-60' : undefined}>
        <DataTable
          {...tableState}
          columns={columns}
          data={rows}
          getRowId={(row) => row.id}
          showSelectedCount={false}
          loading={loading}
        />
      </div>
    );

  return (
    <PageContainer>
      <PageHeader
        title={
          // After a delete with no row left, or a refusal, focus lands here (A6).
          <span
            ref={headingRef}
            tabIndex={-1}
            className='inline-flex items-center gap-2 outline-none'
          >
            {t('assignmentRules.title')}
            {moving ? (
              <Spinner
                className='size-4 text-muted-foreground'
                aria-label={t('actions.saving')}
              />
            ) : null}
          </span>
        }
        description={t('assignmentRules.description')}
        actions={
          canUpdate && rows !== undefined && !error && rows.length > 0
            ? createButton
            : null
        }
      />
      <FeatureCard
        preset={featurePreset}
        error={featurePreset ? undefined : setting.error}
        onRetry={setting.reload}
        unknown={feature.unknown}
        onSave={feature.save}
      />
      {!update.isPending && !canUpdate ? (
        <p className='text-sm text-muted-foreground'>
          {t('assignmentRules.readOnly')}
        </p>
      ) : null}
      {content}
      <DeleteDialog
        open={deletion.open}
        onOpenChange={(open) =>
          setDeletion((current) => ({ ...current, open }))
        }
        target={deletion.target}
        title={(name) => t('assignmentRules.delete.title', { name })}
        description={t('assignmentRules.delete.description')}
        success={(name) => t('assignmentRules.delete.done', { name })}
        refusals={{
          ASSIGNMENT_RULE_NOT_FOUND: t('assignmentRules.gone'),
        }}
        onDeleted={() => {
          focusRuleRef.current = deletion.next;
          deletedNextRef.current = deletion.next;
          setDeletion((current) => ({ ...current, open: false }));
          reload();
        }}
        onUncertain={reload}
        deletedFocusRef={afterDeleteRef}
      />
      {/* The editor pages cover the list. */}
      <Outlet context={outletContext} />
    </PageContainer>
  );
}

const FEATURE_HEADING = 'assignment-rules-feature-heading';

/** Auto-assignment: the feature's switch and how the rules apply (design §5.1). */
function FeatureCard({
  preset,
  error,
  onRetry,
  unknown,
  onSave,
}: {
  readonly preset: Preset | undefined;
  /** The setting's read failed: the Card says so with Retry instead of showing no switch. */
  readonly error: unknown;
  readonly onRetry: () => void;
  readonly unknown: Partial<Record<PresetKey, boolean | undefined>>;
  readonly onSave: (preset: Preset, wish: boolean) => Promise<void>;
}): ReactElement {
  const { t } = useTranslation();
  const id = useId();
  const enabled = preset?.enabled ?? true;
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2 id={FEATURE_HEADING} tabIndex={-1} className='outline-none'>
            {t('assignmentRules.featureTitle')}
          </h2>
        </CardTitle>
        <CardDescription id={`${id}-description`}>
          {t('workflowPresets.assignment.description')}
        </CardDescription>
        {preset ? (
          <CardAction>
            <ConfirmSwitch
              checked={enabled}
              editable={preset.can.update}
              labelledBy={FEATURE_HEADING}
              describedBy={`${id}-description`}
              confirmOff={{
                title: t('workflowPresets.offTitle', {
                  preset: t('workflowPresets.assignment.title'),
                }),
                description: t('workflowPresets.assignment.offConfirm'),
                action: t('workflowPresets.offButton'),
              }}
              onChange={(next) => onSave(preset, next)}
            />
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent className='flex flex-col gap-1 text-sm text-muted-foreground'>
        {error ? <LoadError error={error} onRetry={onRetry} /> : null}
        {preset ? (
          <UnknownLine preset={preset} unknown={unknown} onSave={onSave} />
        ) : null}
        {preset && !enabled ? (
          <p className='font-medium text-foreground'>
            {t('assignmentRules.featureOff')}
          </p>
        ) : null}
        <p>{t('assignmentRules.explain.order')}</p>
        <p>{t('assignmentRules.explain.fallback')}</p>
        <p>{t('assignmentRules.explain.scope')}</p>
      </CardContent>
    </Card>
  );
}
