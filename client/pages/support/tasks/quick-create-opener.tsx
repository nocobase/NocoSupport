import { useTranslation } from '@nocobase/i18n/client';
import { PlusIcon } from 'lucide-react';
import { type ReactElement, useState } from 'react';

import { Button } from '#components/ui/button';

import { loadedOnOpen, useLoadedOnOpen } from '../use-loaded-on-open.js';
import { type ExternalMode, FromIntegrationMenu } from './add-task-menu.js';
import type { TaskPlatform } from './platform-copy.js';

const form = loadedOnOpen(() =>
  import('./quick-create.js').then((module) => module.QuickCreateForm),
);

/**
 * New task at the head of the list: clicked, the line opens in place for a title, a description, an owner, a due time and
 * tickets, and Enter in the title creates it, ready for the next one. From an integration → GitHub opens it the same way
 * for a link to an issue or a pull request, whose words the task then takes, or for a new issue: a title and a
 * description that go to GitHub, in a repository beside the owner.
 */
export function QuickCreateTask({
  onChanged,
}: {
  /** A task may have been created: the list reads again. */
  readonly onChanged: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const [open, setOpen] = useState<
    | { readonly mode: 'write' }
    | { readonly mode: ExternalMode; readonly platform: TaskPlatform }
    | null
  >(null);
  // Each new task starts from a fresh form.
  const [round, setRound] = useState(0);
  const loaded = useLoadedOnOpen(form);
  const Form = loaded.Form;
  if (!open || !Form)
    return (
      // New task, and right after it adding one from an integration, the two ways to start one.
      <div
        onPointerEnter={loaded.preload}
        onFocus={loaded.preload}
        className='-mx-4 sm:-mx-6 flex h-12 shrink-0 items-center gap-1 border-b border-b-border px-4 sm:px-6 md:-mx-8 md:px-8'
      >
        <Button
          variant='ghost'
          // Drawn as From an integration is; pulled left by its padding so the plus stays on the rows' left edge.
          className='-ml-2 font-medium text-muted-foreground hover:bg-tint aria-expanded:bg-tint'
          onClick={() => loaded.open(() => setOpen({ mode: 'write' }))}
        >
          <PlusIcon data-icon='inline-start' />
          {t('tasks.new')}
        </Button>
        <FromIntegrationMenu
          onPick={(platform, mode) =>
            loaded.open(() => setOpen({ mode, platform }))
          }
        />
      </div>
    );
  return (
    <Form
      key={`${open.mode}-${'platform' in open ? open.platform : ''}-${round}`}
      following={open.mode === 'follow'}
      opening={open.mode === 'open'}
      platform={'platform' in open ? open.platform : 'github'}
      onChanged={onChanged}
      onCreated={() => setRound((current) => current + 1)}
      onClose={() => setOpen(null)}
    />
  );
}
