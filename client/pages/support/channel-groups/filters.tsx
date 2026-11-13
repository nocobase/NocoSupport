import { useTranslation } from '@nocobase/i18n/client';
import { useMemo } from 'react';

import type { FilterDimension, FilterKeyword } from '#components/filter-menu';
import { useUrlSearch } from '#hooks/use-url-search';

import { CompanyLogo } from '../companies/company-logo.js';
import type { ImGroup } from '../im-channel/types.js';

/** The filters' own parameters: what Clear filters removes. The words are `q`. */
const FILTERS = ['kind', 'company', 'messages'] as const;
/** A group with no company yet, among the companies. */
const UNBOUND = 'unbound';
const KINDS = ['internal', 'external'] as const;
const MESSAGES = ['waiting', 'failed'] as const;

export interface GroupFilters {
  readonly dimensions: FilterDimension[];
  readonly keyword: FilterKeyword;
  /** The groups the filters leave; every group while none is applied. */
  readonly rows: ImGroup[] | undefined;
  readonly filtered: boolean;
  readonly clear: () => void;
}

/**
 * A group channel's filters, in the address as on the other lists: the group's name, internal or external where the
 * channel has them, its company (or none yet), and whether messages wait or failed. The page has every group already,
 * so they are filtered here rather than asked of the server again.
 */
export function useGroupFilters(
  groups: readonly ImGroup[] | undefined,
  showKind: boolean,
): GroupFilters {
  const { t } = useTranslation();
  const { searchParams, search, inputProps, updateParams, clear } =
    useUrlSearch();
  const kindParam = showKind ? searchParams.get('kind') : null;
  const kind = KINDS.find((value) => value === kindParam);
  const company = searchParams.get('company') || undefined;
  const messagesParam = searchParams.get('messages');
  const messages = MESSAGES.find((value) => value === messagesParam);

  const set = (name: string, value: string | null): void =>
    updateParams((params) => {
      if (value) params.set(name, value);
      else params.delete(name);
    });

  // The companies the groups are bound to, each once, by name.
  const companies = useMemo(() => {
    const seen = new Map<string, NonNullable<ImGroup['company']>>();
    for (const group of groups ?? [])
      if (group.company) seen.set(group.company.id, group.company);
    return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [groups]);

  const words = search.trim().toLowerCase();
  const rows = useMemo(
    () =>
      groups?.filter(
        (group) =>
          (!words ||
            (group.name ?? '').toLowerCase().includes(words) ||
            (group.company?.name ?? '').toLowerCase().includes(words)) &&
          (!kind || group.external === (kind === 'external')) &&
          (!company ||
            (company === UNBOUND
              ? !group.company
              : group.company?.id === company)) &&
          (!messages ||
            (messages === 'waiting' ? group.waiting > 0 : group.failed > 0)),
      ),
    [groups, words, kind, company, messages],
  );

  const dimensions: FilterDimension[] = [
    ...(showKind
      ? [
          {
            key: 'kind',
            label: t('imChannel.fields.kind'),
            options: KINDS.map((value) => ({
              value,
              label: t(`imChannel.${value}`),
            })),
            value: kind ?? null,
            onChange: (value: string | null) => set('kind', value),
          },
        ]
      : []),
    {
      key: 'company',
      label: t('imChannel.fields.company'),
      options: [
        { value: UNBOUND, label: t('imChannel.unbound') },
        ...companies.map((item) => ({
          value: item.id,
          label: item.name,
          // As the rows show a company: its logo.
          icon: (
            <CompanyLogo
              company={item}
              size='sm'
              className='size-5 [&_svg]:size-3'
            />
          ),
        })),
      ],
      value: company ?? null,
      valueLabel: company ? t('tickets.filters.unknown') : undefined,
      onChange: (value) => set('company', value),
    },
    {
      key: 'messages',
      label: t('imChannel.fields.messages'),
      options: MESSAGES.map((value) => ({
        value,
        label: t(`imChannel.filters.${value}`),
      })),
      value: messages ?? null,
      onChange: (value) => set('messages', value),
    },
  ];

  return {
    dimensions,
    keyword: {
      applied: search,
      inputProps,
      onClear: () => clear(),
      placeholder: t('listToolbar.searchIn.groups'),
    },
    rows,
    filtered: Boolean(words || kind || company || messages),
    clear: () =>
      clear((params) => {
        for (const name of FILTERS) params.delete(name);
      }),
  };
}
