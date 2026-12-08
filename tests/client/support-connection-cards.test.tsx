import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import { DocumentSourcesCard } from '../../client/pages/support/connections/cards.js';
import { renderSupport, type Grants } from '../helpers/support-client.js';

afterEach(cleanup);

// Support's card in the Connections page's agent-read group (`client/service-provider.ts`); the
// page, its groups and the platforms' cards are the Connections plugin's, tested there.
async function setup(grants: Grants) {
  const api = vi.fn((call: ApiCall) => {
    if (call.method === 'GET' && call.path === 'knowledgeSources')
      return { data: [{ enabled: true }, { enabled: false }] };
    return new Response(null, { status: 404 });
  });
  await renderSupport(
    <Routes>
      <Route
        path='/settings/connections'
        element={
          <ul>
            <DocumentSourcesCard />
          </ul>
        }
      />
      <Route path='*' element={null} />
    </Routes>,
    { route: '/settings/connections', grants, api },
  );
  return api;
}

const cardOf = async (title: string) =>
  (await screen.findByText(title)).closest('li') as HTMLElement;

it('counts the document sources in use and opens their page', async () => {
  const read = enUS.connections.agentRead;
  await setup({ 'page:knowledge': ['access'] });
  const card = await cardOf(enUS.knowledgeSources.title);
  expect(
    await within(card).findByText(
      read.documents.sources_one.replace('{{count}}', '1'),
    ),
  ).toBeInTheDocument();
  await userEvent.click(within(card).getByRole('button'));
  expect(screen.getByTestId('location')).toHaveTextContent(
    '/knowledge-sources',
  );
});

it('shows no card to someone who may not read the document sources, and asks nothing', async () => {
  const api = await setup({});
  // Give the permission check its turn before looking.
  await screen.findByTestId('location');
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(screen.queryAllByRole('listitem')).toHaveLength(0);
  expect(
    api.mock.calls.some(([call]) => call.path === 'knowledgeSources'),
  ).toBe(false);
});
