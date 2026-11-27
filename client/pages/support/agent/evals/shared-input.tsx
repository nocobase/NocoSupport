import { useTranslation } from '@nocobase/i18n/client';
import { Fragment, type ReactElement, type ReactNode } from 'react';

import { useLanguageName } from '../../languages.js';
import { TAG_GROUND } from './types.js';
import { Hint } from '#components/hint';

interface Languages {
  readonly workingLanguage?: string;
  readonly customerLanguage?: string | null;
}
interface Tag {
  readonly id: string;
  readonly name: string;
  readonly description?: string;
}
interface Source {
  readonly docId: string;
  readonly title: string;
  readonly version?: number | string;
  readonly scope?: string;
  readonly excerpt?: string;
}

/**
 * What a set gives every case besides its own input, as people read it: a few labelled lines on a grey ground, as
 * the set's facts above them are. Its languages by name, the tags it may propose as the cases'
 * expectations show them with what each is for, and the knowledge sources it may cite. Anything else a set adds is
 * shown as JSON.
 */
export function SharedInput({
  shared,
}: {
  readonly shared: Readonly<Record<string, unknown>>;
}): ReactElement {
  const { t } = useTranslation();
  const languageName = useLanguageName();
  // The language by its name; its tag is the tooltip.
  const language = (tag: string | null | undefined): ReactNode =>
    tag ? (
      <Hint text={tag} render={<span />}>
        {languageName(tag)}
      </Hint>
    ) : (
      '—'
    );
  const rows: { key: string; label: string; value: ReactNode }[] = [];
  for (const [key, value] of Object.entries(shared)) {
    if (key === 'languages' && value && typeof value === 'object') {
      const languages = value as Languages;
      rows.push(
        {
          key: 'workingLanguage',
          label: t('agentEvals.setPage.sharedKeys.workingLanguage'),
          value: language(languages.workingLanguage),
        },
        {
          key: 'customerLanguage',
          label: t('agentEvals.setPage.sharedKeys.customerLanguage'),
          value: language(languages.customerLanguage),
        },
      );
    } else if (key === 'tags' && listOf(value, ['id', 'name']))
      rows.push({
        key,
        label: t('agentEvals.setPage.sharedKeys.tags'),
        value: (
          <ul className='flex flex-wrap gap-1.5'>
            {(value as Tag[]).map((tag) => (
              // The cases name a tag by its id, shown as their expectations show it; what it is for is the tooltip.
              <Hint
                key={tag.id}
                text={
                  tag.description
                    ? t('agentEvals.setPage.sharedKeys.tagTitle', {
                        name: tag.name,
                        description: tag.description,
                      })
                    : tag.name
                }
                render={<li className={TAG_GROUND} />}
              >
                {tag.id}
              </Hint>
            ))}
          </ul>
        ),
      });
    else if (key === 'sources' && listOf(value, ['docId', 'title']))
      rows.push({
        key,
        label: t('agentEvals.setPage.sharedKeys.sources'),
        value: (
          <ul className='flex flex-col gap-1'>
            {(value as Source[]).map((source) => (
              <li key={source.docId}>
                {source.title}
                <span className='ml-2 text-muted-foreground'>
                  {source.version === undefined ? null : (
                    <span className='mr-2 tabular-nums'>v{source.version}</span>
                  )}
                  {source.scope ? (
                    <span className='mr-2'>
                      {t(`knowledge.spaces.${source.scope}`, {
                        defaultValue: source.scope,
                      })}
                    </span>
                  ) : null}
                  {source.excerpt}
                </span>
              </li>
            ))}
          </ul>
        ),
      });
    else
      rows.push({
        key,
        label: key,
        value: (
          <pre className='overflow-auto rounded-md bg-muted p-3 font-mono text-xs whitespace-pre-wrap'>
            {JSON.stringify(value, null, 2)}
          </pre>
        ),
      });
  }
  return (
    <dl className='grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-lg bg-muted/50 px-3 py-2 text-sm'>
      {rows.map(({ key, label, value }) => (
        <Fragment key={key}>
          <dt className='whitespace-nowrap text-muted-foreground'>{label}</dt>
          <dd className='min-w-0'>{value}</dd>
        </Fragment>
      ))}
    </dl>
  );
}

/** Whether a value is a list of records that each name these fields, as rows of them need. */
function listOf(value: unknown, fields: readonly string[]): boolean {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        item !== null &&
        typeof item === 'object' &&
        fields.every(
          (field) =>
            typeof (item as Record<string, unknown>)[field] === 'string',
        ),
    )
  );
}
