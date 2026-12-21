import {
  InboxLayout,
  InboxList,
  type InboxPageProps,
  InboxWorkspace,
  InboxWorkspaceDetail,
  InboxWorkspaceHeader,
} from '@nocobase/app-plugin-notification-in-app/client';
import { useTranslation } from '@nocobase/i18n/client';
import { Settings2Icon } from 'lucide-react';
import {
  type ComponentProps,
  type ReactElement,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Link, useSearchParams } from 'react-router';

import { Button } from '#components/ui/button';

import { supportInboxRegistry } from './registry.js';
import { supportInboxSource } from './source.js';

type InboxView = Parameters<ComponentProps<typeof InboxWorkspace>['render']>[0];

/**
 * Route `/inbox`, opened from the header beside the account menu (`header-button.tsx`): the in-app plugin's inbox with
 * the support feature's source (each item's notice, the approvals waiting on the viewer) and registry (a renderer per
 * notification type).
 */
export default function InboxPage(): ReactElement {
  const { t } = useTranslation();
  const props: InboxPageProps = {
    source: supportInboxSource,
    registry: supportInboxRegistry,
    title: t('navigation.inbox'),
    // No sentence under the title: page headers carry only the title.
    description: false,
    listFooter: <SettingsLink label={t('supportInbox.settingsLink')} />,
  };
  return (
    <InboxWorkspace
      {...props}
      render={(view) => <SupportInboxView view={view} />}
    />
  );
}

/** The way to the viewer's own notification choices (the notification plugin's Personal settings › Notifications). */
function SettingsLink({ label }: { readonly label: string }): ReactElement {
  return (
    <Button
      variant='ghost'
      size='sm'
      render={<Link to='/me/notifications' />}
      nativeButton={false}
    >
      <Settings2Icon data-icon='inline-start' />
      {label}
    </Button>
  );
}

/**
 * The plugin's sections, with what this application keeps of its own (`.agents/rules/components.md`):
 *
 * - An item is selected only once the viewer picks one. The plugin falls back to the first, which reads as opened.
 * - The first load shows no item before its notice, so the server's own wording never flashes in place of the viewer's
 *   language.
 * - A failed refresh or "load more" is said, with a way to retry; the plugin keeps the list and says nothing.
 * - Deleting an item moves the focus to the one shown next.
 */
function SupportInboxView({
  view,
}: {
  readonly view: InboxView;
}): ReactElement {
  const { showsDetail, header, list, detail } = view;
  const { query, onAction, onSelect } = list;
  const [params] = useSearchParams();
  // The entry the address names; the plugin's own is the first one when that is gone from the inbox.
  const chosen =
    detail.selected?.item.id === params.get('item') ? detail.selected : null;
  const selectedId = chosen?.item.id ?? null;

  // The first notices are on their way while the first items refresh; once settled, a later refresh hides nothing.
  const [settled, setSettled] = useState(false);
  if (!settled && list.loaded && !header.refreshing) setSettled(true);

  // The plugin's own keys act on its fallback item while none is selected: j or k picks the first, Enter opens nothing.
  const firstRef = useRef<(() => boolean) | null>(null);
  useEffect(() => {
    firstRef.current = selectedId
      ? null
      : () => {
          const first = detail.selected;
          if (first) onSelect(first);
          return Boolean(first);
        };
  });
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      const selectFirst = firstRef.current;
      if (!selectFirst || event.metaKey || event.ctrlKey || event.altKey)
        return;
      const { target } = event;
      if (
        (target instanceof HTMLElement &&
          (target.isContentEditable ||
            ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) ||
        document.querySelector('[role="dialog"], [role="alertdialog"]')
      )
        return;
      const onPage =
        target === document.body || target === document.documentElement;
      if (event.key === 'Enter' && onPage) event.stopImmediatePropagation();
      else if (['j', 'k'].includes(event.key.toLowerCase())) {
        event.stopImmediatePropagation();
        if (selectFirst()) event.preventDefault();
      }
    }
    // Capturing, so it runs before the plugin's listener on the same target.
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);

  // The item just deleted, until the one selected in its place shows: its card takes the focus the deleted one had.
  const deletedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!deletedRef.current || deletedRef.current === selectedId) return;
    deletedRef.current = null;
    if (selectedId)
      document
        .querySelector<HTMLElement>(
          `[data-inbox-item="${CSS.escape(selectedId)}"] button`,
        )
        ?.focus();
  }, [selectedId]);
  const act: typeof onAction = (entry, action) => {
    if (action === 'delete') deletedRef.current = entry.item.id;
    onAction(entry, action);
  };

  return (
    <InboxLayout
      // An address naming an item no longer in the inbox shows the list, not an empty pane, on a narrow screen.
      showsDetail={showsDetail && (!settled || chosen !== null)}
      header={
        <InboxWorkspaceHeader
          {...header}
          hasFailedDetails={
            header.hasFailedDetails || (list.loaded && query.isError)
          }
          retry={() => {
            header.retry();
            if (query.isError) void query.refetch();
          }}
        />
      }
      list={
        <InboxList
          {...list}
          loaded={list.loaded && settled}
          selectedId={selectedId}
          onAction={act}
        />
      }
      detail={
        <InboxWorkspaceDetail
          {...detail}
          selected={settled ? chosen : null}
          run={act}
        />
      }
    />
  );
}
