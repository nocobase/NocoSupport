// The cards Support adds to the Connections page's groups (`client/service-provider.ts`), for what it connects that is
// not a connection platform: the portal, mailboxes, the web form and the API among the ticket channels, and the
// document sources among what the agents read. Each shows to whoever may read the
// page it opens, and renders nothing for anyone else, which the page takes as a card it has no room for.

import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { Globe } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';
import { Link } from 'react-router';

import { Button } from '#components/ui/button';
import { useListData } from '#hooks/use-list-data';

import {
  ApiChannel,
  ChannelCard,
  FormChannel,
  MailChannel,
  PortalChannel,
} from '../channels/index.js';

const readOf = (id: string) => ({
  resource: { type: 'settings', id },
  action: 'read',
});

/** A card for whoever may read a settings item, nothing for anyone else. */
function Gated({
  item,
  children,
}: {
  readonly item: string;
  readonly children: ReactNode;
}): ReactNode {
  return useCan(readOf(item)).can ? children : null;
}

/** The portal's address, to everyone who may see the page; its settings only to who may read the workflow settings. */
export function PortalCard(): ReactElement {
  const portal = useCan(readOf('support.workflows'));
  return <PortalChannel canRead={portal.can} />;
}

export function MailCard(): ReactNode {
  return (
    <Gated item='support.mailboxes'>
      <MailChannel />
    </Gated>
  );
}

export function FormCard(): ReactNode {
  return (
    <Gated item='support.webForm'>
      <FormChannel />
    </Gated>
  );
}

export function ApiCard(): ReactNode {
  return (
    <Gated item='support.apiClients'>
      <ApiChannel />
    </Gated>
  );
}

/** The other websites whose pages the agents answer from, kept beside the knowledge base. */
function DocumentSources(): ReactElement {
  const { t } = useTranslation();
  const request = useListData<{
    data: readonly { readonly enabled: boolean }[];
  }>('knowledgeSources');
  const rows = request.data?.data;
  const count = rows?.filter((row) => row.enabled).length;
  const name = t('knowledgeSources.title');
  const action =
    count === 0 ? t('integrations.setUp') : t('integrations.manage');
  return (
    <ChannelCard
      icon={<Globe className='size-5' />}
      title={name}
      status={
        count === undefined
          ? undefined
          : count > 0
            ? 'configured'
            : 'notConfigured'
      }
      failed={Boolean(request.error) && !rows}
      onRetry={request.reload}
      lines={[
        {
          label: t('channels.lines.sources'),
          value: count
            ? t('connections.agentRead.documents.sources', { count })
            : '—',
        },
      ]}
    >
      <Button
        variant='outline'
        className='mt-auto w-full'
        nativeButton={false}
        aria-label={`${action} ${name}`}
        render={<Link to='/knowledge-sources' />}
      >
        {action}
      </Button>
    </ChannelCard>
  );
}

/** External documents sit with the knowledge base, under its page grant. */
export function DocumentSourcesCard(): ReactNode {
  const access = useCan({
    resource: { type: 'page', id: 'knowledge' },
    action: 'access',
  });
  return access.can ? <DocumentSources /> : null;
}
