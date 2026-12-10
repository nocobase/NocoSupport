import { DemoModeSettings } from '@nocobase/app-plugin-demo-mode/client/settings';
import type { ReactElement } from 'react';

import { PageContainer } from '#components/page-container';

/**
 * Route `/settings/demo-data`, on a public demo deployment (Demo Mode) only: the plugin's read-only page for the demo
 * story it generates, clears and resets, with its status, daily reset and account entry links. An ordinary
 * installation has no such page; it gets the story as sample data (`server/providers/support-sample-data.ts`).
 */
export default function DemoDataPage(): ReactElement {
  return (
    <PageContainer>
      <DemoModeSettings />
    </PageContainer>
  );
}
