import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import { AlertCircleIcon, Settings2Icon } from 'lucide-react';
import { type ReactElement, useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router';

import { InboxPage as InboxBlock } from '#extensions/nocobase-inbox/inbox-page';
import { Alert, AlertDescription, AlertTitle } from '#components/ui/alert';
import { Button } from '#components/ui/button';
import { Spinner } from '#components/ui/spinner';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';

import { statusOf } from '../support/errors.js';
import { APPROVAL_PARAM, useDecisions } from './decisions.js';
import { useSupportInboxRegistry } from './registry.js';
import { supportInboxSource } from './source.js';

/** The width from which the inbox shows the list and the detail side by side (the block's `lg`). */
const WIDE = '(min-width: 64rem)';

/**
 * Route `/inbox` (inbox design §4): the UI Library's inbox block with the support feature's source (each item's notice)
 * and registry (the eight notification types, and Needs my decision as the approvals feed). On a wide screen with decisions
 * waiting and nothing selected, the oldest decision is selected.
 */
export default function InboxPage(): ReactElement {
  const registry = useSupportInboxRegistry();
  usePreselectDecision();
  return (
    <InboxBlock
      source={supportInboxSource}
      registry={registry}
      listFooter={<ListFooter />}
      // No sentence under the title: page headers carry only the title.
      description={false}
    />
  );
}

/** Selects the oldest waiting decision once, on a wide screen with nothing selected (inbox design §4.3). */
function usePreselectDecision(): void {
  const [params, setParams] = useSearchParams();
  const { query } = useDecisions();
  const doneRef = useRef(false);
  const first = query.data?.data[0]?.id;
  useEffect(() => {
    if (doneRef.current || query.data === undefined) return;
    doneRef.current = true;
    if (!first || params.get('item') || params.get(APPROVAL_PARAM)) return;
    if (!window.matchMedia?.(WIDE).matches) return;
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.set(APPROVAL_PARAM, first);
        return next;
      },
      { replace: true },
    );
  }, [first, params, query.data, setParams]);
}

/** Beside the kind filter: the way to Notification settings, and why Needs my decision is missing when it failed to load (§4.4). */
function ListFooter(): ReactElement {
  const { t } = useTranslation();
  const { query } = useDecisions();
  const { refresh } = useAuthentication();
  const status = query.error ? statusOf(query.error) : undefined;
  return (
    <>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              variant='ghost'
              size='icon-sm'
              aria-label={t('supportInbox.settingsLink')}
              render={<Link to='/account/notifications' />}
              nativeButton={false}
            />
          }
        >
          <Settings2Icon />
        </TooltipTrigger>
        <TooltipContent side='bottom'>
          {t('supportInbox.settingsLink')}
        </TooltipContent>
      </Tooltip>
      {query.error ? (
        // One compact alert for every status, its button under the words: the list column is too narrow for the
        // shared alert's corner action (inbox design §4.4).
        <div className='basis-full'>
          <Alert variant='destructive'>
            <AlertCircleIcon />
            <AlertTitle>{t('supportInbox.decisions.loadFailed')}</AlertTitle>
            <AlertDescription>
              <p>
                {status === 401
                  ? t('status.sessionExpired')
                  : status === 403
                    ? t('supportInbox.decisions.forbidden')
                    : t('supportInbox.decisions.failedDescription')}
              </p>
              {status === 403 ? null : (
                <Button
                  variant='outline'
                  size='sm'
                  className='mt-2'
                  disabled={status !== 401 && query.isFetching}
                  focusableWhenDisabled
                  onClick={() =>
                    status === 401 ? void refresh() : void query.refetch()
                  }
                >
                  {status !== 401 && query.isFetching ? (
                    <Spinner data-icon='inline-start' />
                  ) : null}
                  {status === 401
                    ? t('actions.signInAgain')
                    : t('status.retry')}
                </Button>
              )}
            </AlertDescription>
          </Alert>
        </div>
      ) : null}
    </>
  );
}
