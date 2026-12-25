import { useTranslation } from '@nocobase/i18n/client';
import { useEffect, useState, type ReactElement } from 'react';

import type { InboxPartProps } from '@nocobase/app-plugin-notification-in-app/client';
import { Button } from '#components/ui/button';

import { DetailSkeleton } from '../../support/skeletons.js';

type Bodies = typeof import('./bodies.js');
type BodyName = keyof Bodies;

let loaded: Bodies | undefined;

/**
 * An item's body, loaded when the first item is opened: the renderers are registered as the application starts, on
 * every page, while only the inbox shows a body, whose cards bring the property fields and their pickers with them.
 * It waits under the skeleton a body shows while it reads its record. Should it fail to load, its place says so and
 * offers to try again.
 */
function LazyBody({
  name,
  ...props
}: InboxPartProps<null> & { readonly name: BodyName }): ReactElement {
  const { t } = useTranslation();
  const [bodies, setBodies] = useState(() => loaded);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (bodies || failed) return;
    let live = true;
    import('./bodies.js').then(
      (module) => {
        loaded = module;
        if (live) setBodies(module);
      },
      () => {
        if (live) setFailed(true);
      },
    );
    return () => {
      live = false;
    };
  }, [bodies, failed]);
  if (bodies) {
    const Body = bodies[name];
    return <Body {...props} />;
  }
  if (failed)
    return (
      <div
        role='alert'
        className='flex flex-wrap items-center justify-between gap-2 rounded-lg border p-4 text-sm text-muted-foreground'
      >
        {t('support.error.requestFailed')}
        <Button variant='outline' size='sm' onClick={() => setFailed(false)}>
          {t('status.retry')}
        </Button>
      </div>
    );
  return (
    <div className='rounded-lg border p-4'>
      <DetailSkeleton rows={5} />
    </div>
  );
}

type BodyProps = InboxPartProps<null>;

export function ApprovalCommentBody(props: BodyProps): ReactElement {
  return <LazyBody name='ApprovalCommentBody' {...props} />;
}

export function ChannelGroupBody(props: BodyProps): ReactElement {
  return <LazyBody name='ChannelGroupBody' {...props} />;
}

export function CustomerSpikeBody(props: BodyProps): ReactElement {
  return <LazyBody name='CustomerSpikeBody' {...props} />;
}

export function KnowledgeSyncBody(props: BodyProps): ReactElement {
  return <LazyBody name='KnowledgeSyncBody' {...props} />;
}

export function ServiceBody(props: BodyProps): ReactElement {
  return <LazyBody name='ServiceBody' {...props} />;
}

export function TaskBody(props: BodyProps): ReactElement {
  return <LazyBody name='TaskBody' {...props} />;
}

export function TicketBody(props: BodyProps): ReactElement {
  return <LazyBody name='TicketBody' {...props} />;
}
