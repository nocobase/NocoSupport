// Ejected from @nocobase/app-plugin-notification-in-app@3.0.0-beta.2: client/pages/inbox.tsx (sha256:de292e2a75b1) units: inbox
import { useTranslation } from '@nocobase/i18n/client';
import { useMemo, type ReactElement } from 'react';
import { Navigate, useSearchParams } from 'react-router';

import {
  decisionCategory,
  defaultInboxCategories,
  defaultInboxRegistry,
  InboxLayout,
  InboxList,
  InboxWorkspace,
  InboxWorkspaceDetail,
  InboxWorkspaceHeader,
  useInboxRenderers,
  type InboxRegistry,
} from '@nocobase/app-plugin-notification-in-app/client';

// Application change: no notice here asks for a decision (approvals are decided on their own pages), so the page leaves
// Pending out: its type from the filter, its tab, and its address. Restore the plugin's page once a notice does.
const categories = defaultInboxCategories.filter(
  (category) => category !== decisionCategory,
);

/** Compose the inbox from the registered sources and renderers. */
export default function InboxRoutePage(): ReactElement {
  const { t } = useTranslation('@nocobase/app-plugin-notification-in-app');
  const renderers = useInboxRenderers();
  const registry = useMemo<InboxRegistry>(
    () => ({ ...defaultInboxRegistry, renderers: [...renderers], categories }),
    [renderers],
  );
  const [params] = useSearchParams();
  if (params.get('view') === 'todo') return <Navigate to='/inbox' replace />;
  return (
    <InboxWorkspace
      registry={registry}
      title={t('inbox.title', { defaultValue: 'Inbox' })}
      description={t('inbox.description', {
        defaultValue: 'Notifications and requests sent to you.',
      })}
      render={({ showsDetail, header, list, detail }) => (
        <InboxLayout
          showsDetail={showsDetail}
          header={<InboxWorkspaceHeader {...header} />}
          list={
            // The plugin's list always draws its three tabs, Pending first, with no option to leave one out.
            <div className='contents [&_[data-slot=tabs-trigger]:first-child]:hidden'>
              <InboxList {...list} />
            </div>
          }
          detail={<InboxWorkspaceDetail {...detail} />}
        />
      )}
    />
  );
}
