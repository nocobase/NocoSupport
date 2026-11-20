import { useContext, type ReactElement } from 'react';
import { TooltipProvider } from '#components/ui/tooltip';

import { AppHeaderActionsContext } from '../app-header-actions.js';
import { UserMenu } from './user-menu.js';

/** The header's right-hand actions, shared by every authenticated page. */
export function HeaderActions(): ReactElement {
  // Application change (`.agents/rules/shell.md`): the application's own actions, the Inbox button, before the
  // account menu.
  const actions = useContext(AppHeaderActionsContext);
  return (
    <TooltipProvider>
      <div className='flex shrink-0 items-center gap-2'>
        {actions}
        <UserMenu />
      </div>
    </TooltipProvider>
  );
}
