import { useTranslation } from '@nocobase/i18n/client';
import { KeyRound } from 'lucide-react';
import type { ReactElement } from 'react';
import { Link } from 'react-router';

import { DropdownMenuItem } from '#components/ui/dropdown-menu';

/** The account menu's way to one's own password (`client/user-menu.ts`). */
export function ChangePasswordMenuItem(): ReactElement {
  const { t } = useTranslation();
  return (
    <DropdownMenuItem render={<Link to='/account/password' />}>
      <KeyRound />
      {t('navigation.changePassword')}
    </DropdownMenuItem>
  );
}
