import { copyText, useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  CopyIcon,
  ExternalLinkIcon,
  RefreshCwIcon,
  RotateCcw,
  SparklesIcon,
} from 'lucide-react';
import {
  type ReactElement,
  type ReactNode,
  useCallback,
  useState,
} from 'react';
import { Link, useOutletContext, useParams } from 'react-router';

import { RouteDrawer } from '#components/route-drawer';
import { linkHref } from '#lib/link-href';
import { Button } from '#components/ui/button';
import { Skeleton } from '#components/ui/skeleton';
import { Spinner } from '#components/ui/spinner';
import { announceDataChange } from '#hooks/use-data-changes';
import { useListData } from '#hooks/use-list-data';

import { reasonOf } from '../errors.js';
import { LoadError } from '../load-error.js';
import { useTicketFormat } from '../tickets/format.js';
import { articlePath, type GapAdvice, type KnowledgeGap } from './types.js';

/**
 * Route `/knowledge-gaps/:gapId`: one gap in a drawer over the list, with the advice on filling it: where it belongs (an
 * article the knowledge base has, a page of an external document, or a new article), why, the points to answer, the
 * text to paste when the ticket establishes the answer, and what is still to be found out. The advice is asked for when
 * the drawer opens on a gap that has none, by someone who may edit the knowledge base, and again on their word.
 */
export default function KnowledgeGapDrawer(): ReactElement {
  const { gapId = '' } = useParams();
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const format = useTicketFormat();
  const parent = useOutletContext<{ reload?: () => void } | undefined>();
  const edit = useCan({
    resource: { type: 'kb', id: 'kb.knowledge' },
    action: 'edit.all',
  });
  const request = useListData<{ data: KnowledgeGap }>(
    `supportKnowledgeGaps/${encodeURIComponent(gapId)}`,
  );
  // The gap as the last request for advice answered it, until the gap is read again.
  const [advised, setAdvised] = useState<KnowledgeGap | null>(null);
  const gap = advised ?? request.data?.data ?? null;
  const [advising, setAdvising] = useState(false);
  // Why the last request for advice failed: the agents off, no model, or the model's answer.
  const [refusal, setRefusal] = useState<string | null>(null);

  const advise = useCallback(async () => {
    setAdvising(true);
    setRefusal(null);
    try {
      const response = await api.request<{ data: KnowledgeGap }>({
        path: `supportKnowledgeGaps/${encodeURIComponent(gapId)}/advice`,
        method: 'POST',
      });
      setAdvised(response.data);
      parent?.reload?.();
    } catch (caught) {
      const reason = reasonOf(caught);
      setRefusal(
        reason === 'AGENT_OFF' ||
          reason === 'AGENT_GAP_ADVICE_OFF' ||
          reason === 'AGENT_MODEL_REQUIRED' ||
          reason === 'KNOWLEDGE_GAP_RESOLVED'
          ? reason
          : 'failed',
      );
    } finally {
      setAdvising(false);
    }
  }, [api, gapId, parent]);

  // Resolved, or put back among the open ones once resolved.
  const resolve = async (
    action: 'resolve' | 'reopen' = 'resolve',
  ): Promise<void> => {
    try {
      await api.request({
        path: `supportKnowledgeGaps/${encodeURIComponent(gapId)}/${action}`,
        method: 'POST',
      });
      parent?.reload?.();
      announceDataChange({ scopes: ['knowledgeGaps'] });
      setAdvised(null);
      request.reload();
    } catch {
      toaster.show({ type: 'error', title: t('knowledgeGaps.resolveFailed') });
    }
  };

  const canAct = edit.can && gap?.status === 'open';
  // The advice is written from the ticket, so whoever may not view the ticket neither reads nor asks for it.
  const canAdvise = canAct && !gap?.ticketHidden;
  return (
    <RouteDrawer
      title={t('knowledgeGaps.adviceTitle')}
      className='sm:max-w-xl'
      footer={
        canAct ? (
          <div className='flex w-full flex-wrap items-center gap-2'>
            {gap?.advice ? <PrimaryAction advice={gap.advice} /> : null}
            <Button variant='outline' onClick={() => void resolve()}>
              {t('knowledgeGaps.resolve')}
            </Button>
            {gap?.advice ? (
              <Button
                variant='ghost'
                className='ml-auto'
                disabled={advising}
                onClick={() => void advise()}
              >
                {advising ? <Spinner /> : <RefreshCwIcon />}
                {t('knowledgeGaps.adviseAgain')}
              </Button>
            ) : null}
          </div>
        ) : edit.can && gap?.status === 'resolved' ? (
          <Button variant='outline' onClick={() => void resolve('reopen')}>
            <RotateCcw />
            {t('knowledgeGaps.reopen')}
          </Button>
        ) : undefined
      }
    >
      {request.error ? (
        <LoadError error={request.error} onRetry={request.reload} />
      ) : !gap ? (
        <div className='flex flex-col gap-3'>
          <Skeleton className='h-5 w-3/4' />
          <Skeleton className='h-4 w-1/3' />
        </div>
      ) : (
        <div className='flex flex-col gap-6 text-sm'>
          <div className='flex flex-col gap-1'>
            <p className='text-base font-medium'>{gap.question}</p>
            <p className='text-muted-foreground'>
              {gap.ticket ? (
                <Link
                  className='hover:text-primary'
                  to={`/tickets/everything/${encodeURIComponent(gap.ticket.id)}`}
                >
                  {format.number(gap.ticket.number)} {gap.ticket.title}
                </Link>
              ) : null}
              {gap.ticket ? ' · ' : null}
              {format.dateTime(gap.createdAt)}
            </p>
          </div>
          {/* The advice under a heading of its own, apart from the question and its ticket above. */}
          <section
            aria-labelledby='gap-advice-heading'
            className='flex flex-col gap-3'
          >
            <h3 id='gap-advice-heading' className='text-sm font-medium'>
              {t('knowledgeGaps.advice')}
            </h3>
            {advising && !gap.advice ? (
              <div className='flex items-center gap-2 text-muted-foreground'>
                <Spinner />
                {t('knowledgeGaps.advising')}
              </div>
            ) : null}
            {refusal ? (
              <div className='flex flex-wrap items-center gap-2 text-destructive'>
                {t(`knowledgeGaps.refusals.${refusal}`)}
                {refusal === 'failed' ? (
                  <Button
                    variant='outline'
                    size='sm'
                    onClick={() => void advise()}
                  >
                    {t('knowledgeGaps.retry')}
                  </Button>
                ) : null}
              </div>
            ) : null}
            {/* Resolved since the list was read: no advice is asked for, and the drawer says why rather than nothing. */}
            {!gap.advice && !advising && !refusal && gap.status !== 'open' ? (
              <p className='text-muted-foreground'>
                {t('knowledgeGaps.refusals.KNOWLEDGE_GAP_RESOLVED')}
              </p>
            ) : null}
            {/* Asked for on the button, by whoever may act on it: opening the gap asks the model for nothing (decided
                2026-11-30), since a gap is often looked at only to be resolved. */}
            {!gap.advice && !advising && !refusal && canAdvise ? (
              <div className='flex flex-col items-start gap-2'>
                <p className='text-muted-foreground'>
                  {t('knowledgeGaps.noAdviceYet')}
                </p>
                <Button variant='outline' onClick={() => void advise()}>
                  <SparklesIcon className='text-primary' />
                  {t('knowledgeGaps.advise')}
                </Button>
              </div>
            ) : null}
            {!gap.advice &&
            !advising &&
            !refusal &&
            gap.status === 'open' &&
            !canAdvise ? (
              <p className='text-muted-foreground'>
                {t(
                  gap.ticketHidden
                    ? 'knowledgeGaps.ticketHidden'
                    : 'knowledgeGaps.noAdvice',
                )}
              </p>
            ) : null}
            {gap.advice ? (
              <AdviceView advice={gap.advice} advisedAt={gap.advisedAt} />
            ) : null}
          </section>
        </div>
      )}
    </RouteDrawer>
  );
}

/** The way to the place the advice names: the article or external page, or the space a new article goes in. */
function PrimaryAction({
  advice,
}: {
  readonly advice: GapAdvice;
}): ReactElement {
  const { t } = useTranslation();
  // The internal article that has the answer, and the help space to write the public one in.
  if (advice.placement === 'publish' && advice.target)
    return (
      <>
        <Button
          nativeButton={false}
          render={<Link to={`/knowledge?space=help`} target='_blank' />}
        >
          {t('knowledgeGaps.newArticle')}
        </Button>
        <Button
          variant='outline'
          nativeButton={false}
          render={<Link to={articlePath(advice.target)} target='_blank' />}
        >
          {t('knowledgeGaps.openInternalArticle')}
        </Button>
      </>
    );
  if (advice.target?.url)
    return (
      <Button
        nativeButton={false}
        render={
          <a
            href={linkHref(advice.target.url)}
            target='_blank'
            rel='noreferrer'
          />
        }
      >
        <ExternalLinkIcon />
        {t('knowledgeGaps.openPage')}
      </Button>
    );
  if (advice.target)
    return (
      <Button
        nativeButton={false}
        render={<Link to={articlePath(advice.target)} target='_blank' />}
      >
        {t('knowledgeGaps.openArticle')}
      </Button>
    );
  return (
    <Button
      nativeButton={false}
      render={
        <Link
          to={`/knowledge?space=${advice.visibility === 'internal' ? 'internal' : 'help'}`}
          target='_blank'
        />
      }
    >
      {t('knowledgeGaps.newArticle')}
    </Button>
  );
}

function Part({
  title,
  children,
  action,
}: {
  readonly title: string;
  readonly children: ReactNode;
  readonly action?: ReactNode;
}): ReactElement {
  return (
    <section className='flex flex-col gap-2'>
      <div className='flex items-center justify-between gap-2'>
        <h3 className='text-xs font-medium text-muted-foreground'>{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

/** The advice: where, why, what to answer, the text when there is one, and what is still unknown. */
function AdviceView({
  advice,
  advisedAt,
}: {
  readonly advice: GapAdvice;
  readonly advisedAt: string | null;
}): ReactElement {
  const { t } = useTranslation();
  const toaster = useToaster();
  const format = useTicketFormat();
  const copy = (): void => {
    if (!advice.content) return;
    void copyText(advice.content).then((success) => {
      toaster.show({
        type: success ? 'success' : 'error',
        title: t(success ? 'knowledgeGaps.copied' : 'knowledgeGaps.copyFailed'),
      });
    });
  };
  return (
    <div className='flex flex-col gap-6'>
      <Part title={t('knowledgeGaps.where')}>
        <div className='flex flex-col gap-1'>
          <p className='font-medium'>
            <AdviceSummary advice={advice} />
          </p>
          {advice.section ? (
            <p className='text-muted-foreground'>
              {t('knowledgeGaps.section', { section: advice.section })}
            </p>
          ) : null}
          {advice.reason ? (
            <p className='text-muted-foreground'>{advice.reason}</p>
          ) : null}
        </div>
      </Part>
      {advice.outline.length > 0 ? (
        <Part title={t('knowledgeGaps.outline')}>
          <ul className='list-disc space-y-1 pl-5'>
            {advice.outline.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        </Part>
      ) : null}
      <Part
        title={t('knowledgeGaps.content')}
        action={
          advice.content ? (
            <Button variant='ghost' size='sm' onClick={copy}>
              <CopyIcon />
              {t('knowledgeGaps.copy')}
            </Button>
          ) : null
        }
      >
        {advice.content ? (
          <div className='rounded-md border bg-muted/40 px-3 py-2 whitespace-pre-wrap'>
            {advice.content}
          </div>
        ) : (
          <p className='text-muted-foreground'>
            {t('knowledgeGaps.noContent')}
          </p>
        )}
      </Part>
      {advice.unknowns.length > 0 ? (
        <Part title={t('knowledgeGaps.unknowns')}>
          <ul className='list-disc space-y-1 pl-5'>
            {advice.unknowns.map((question) => (
              <li key={question}>{question}</li>
            ))}
          </ul>
        </Part>
      ) : null}
      {advisedAt ? (
        <p className='text-xs text-muted-foreground'>
          {t('knowledgeGaps.advisedAt', { time: format.dateTime(advisedAt) })}
        </p>
      ) : null}
    </div>
  );
}

/**
 * The advice in one line, as the list's column says it: add to an article or page, write a public one from an internal
 * article, or write a new one.
 */
export function AdviceSummary({
  advice,
}: {
  readonly advice: GapAdvice;
}): ReactElement {
  const { t } = useTranslation();
  const key =
    advice.placement === 'new'
      ? advice.visibility === 'internal'
        ? 'newInternal'
        : 'newPublic'
      : advice.placement;
  if (advice.placement === 'publish')
    return (
      <>
        {t(
          `knowledgeGaps.placements.${advice.title ? 'publish' : 'publishUntitled'}`,
          {
            source: advice.target?.title ?? '',
            title: advice.title ?? '',
            interpolation: { escapeValue: false },
          },
        )}
      </>
    );
  const title =
    advice.placement === 'new' ? advice.title : (advice.target?.title ?? null);
  return (
    <>
      {title
        ? t(`knowledgeGaps.placements.${key}`, {
            title,
            interpolation: { escapeValue: false },
          })
        : t(`knowledgeGaps.placements.${key}Untitled`)}
    </>
  );
}
