import type { ReactElement } from 'react';
import { Navigate } from 'react-router';

/**
 * Route `/settings/mail`: System settings › Mail, the Mail plugin's page, which this application leaves out since
 * 2026-11-30. It goes to the support mailboxes, where each mailbox's sync runs and sends are, so old links keep working.
 */
export default function LegacyMailSettingsRedirect(): ReactElement {
  return <Navigate replace to='/settings/support-mailboxes' />;
}
