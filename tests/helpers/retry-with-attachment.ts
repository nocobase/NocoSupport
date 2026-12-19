import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect } from 'vitest';
import {
  readDraft,
  readDraftExtras,
  writeDraft,
  writeDraftExtras,
} from '../../client/pages/support/tickets/drafts.js';
import { draftFile } from './legacy-draft.js';

export async function retryWithAttachment({
  text,
  current,
  other,
  sendLabel,
  allowRetry,
  requests,
}: {
  text: HTMLElement;
  current: string;
  other: string;
  sendLabel: string;
  allowRetry: () => void;
  requests: () => unknown[];
}) {
  const user = userEvent.setup();

  const otherFile = draftFile('other', 'private.txt', 'text/plain');
  writeDraft('agent-1', other, 'Other ticket');
  writeDraftExtras('agent-1', other, { files: [otherFile] });
  await user.type(text, 'Retry this');
  await user.upload(
    screen.getByTestId('attach-files-input'),
    new File(['abc'], 'retry.txt', { type: 'text/plain' }),
  );
  expect(await screen.findByText('retry.txt')).toBeVisible();
  const send = screen.getByRole('button', {
    name: sendLabel,
  });
  await waitFor(() =>
    expect(send).not.toHaveAttribute('aria-disabled', 'true'),
  );
  await user.click(send);
  expect(await screen.findByText('Up to 3 files')).toBeVisible();
  expect(text).toHaveValue('Retry this');
  expect(screen.getByText('retry.txt')).toBeVisible();
  allowRetry();
  await user.click(send);
  await waitFor(() => expect(screen.queryByText('retry.txt')).toBeNull());
  const attempts = requests();
  expect(attempts).toHaveLength(2);
  expect(attempts[0]).toMatchObject({
    content: 'Retry this',
    fileIds: [expect.any(String)],
  });
  expect(attempts[1]).toEqual(attempts[0]);
  expect(readDraft('agent-1', current)).toBe('');
  expect(readDraftExtras('agent-1', current).files).toBeUndefined();
  expect(readDraft('agent-1', other)).toBe('Other ticket');
  expect(readDraftExtras('agent-1', other).files).toEqual([otherFile]);
  writeDraft('agent-1', other, '');
  writeDraftExtras('agent-1', other, { files: [] });
}
