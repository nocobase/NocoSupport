import type { ApiCall } from '@nocobase/app-testing/client';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import AttachmentSettingsPage from '../../client/pages/support/attachment-settings/index.js';
import AttachmentFilesTab from '../../client/pages/support/attachment-settings/files.js';
import { invalidateUploadPolicy } from '../../client/pages/support/attachments/policy.js';
import { Composer } from '../../client/pages/support/tickets/detail/composer.js';
import { MessageCard } from '../../client/pages/support/tickets/detail/timeline.js';
import {
  writeDraft,
  writeDraftExtras,
} from '../../client/pages/support/tickets/drafts.js';
import type { TicketDetail } from '../../client/pages/support/tickets/types.js';
import {
  apiError,
  fakeFileRepositories,
  renderSupport,
} from '../helpers/support-client.js';
import { draftFile, editorDraft } from '../helpers/legacy-draft.js';

// Attachments (attachments design): the composer's files, the timeline's files, and Settings → Attachments.

// A browser's editing does not run in jsdom: the composer is typed into a stand-in for the rich text area.
vi.mock('#components/rich-text-editor', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  RichTextEditor: (await import('../helpers/rich-text-stand-in.js'))
    .RichTextStandIn,
}));

const policy = {
  maxFileSize: 20 * 1024 * 1024,
  maxFiles: 3,
  blockedExtensions: ['exe', 'svg'],
  unattachedRetentionHours: 24,
};

const ticket = {
  id: 't-1',
  number: 1001,
  status: 'pending',
  available: [],
  portalVisible: true,
  portalAudience: 'contact',
} as unknown as TicketDetail;

const file = (name: string, size = 10, type = 'text/plain') =>
  new File(['x'.repeat(size)], name, { type });

let posted: ApiCall[] = [];
let entryAnswer: (call: ApiCall) => unknown;
const api = vi.fn((call: ApiCall): unknown => {
  if (call.method === 'GET' && call.path === 'uploadPolicy')
    return { data: policy };
  if (call.method === 'POST' && call.path === 'tickets/t-1/entries') {
    posted.push(call);
    return entryAnswer(call);
  }
  return apiError(404, 'NOT_HANDLED');
});

const waitingCustomer = {
  id: 'sub-wait',
  key: 'waitingCustomer',
  name: null,
  status: 'paused',
  needsPausedUntil: false,
  isDefault: true,
} as const;
const pausable = {
  ...ticket,
  available: [{ name: 'pause', to: ['paused'], allowed: true, blockers: [] }],
} as unknown as TicketDetail;

async function renderComposer(
  files?: ReturnType<typeof fakeFileRepositories>,
  withPause = false,
  shown: TicketDetail = ticket,
) {
  const view = await renderSupport(
    <Routes>
      <Route
        path='/tickets/all/t-1'
        element={
          <Composer
            ticket={withPause ? pausable : shown}
            pausedDefault={withPause ? waitingCustomer : undefined}
            onPosted={() => undefined}
            onStale={() => undefined}
            onForbidden={() => undefined}
            onNotFound={() => undefined}
          />
        }
      />
    </Routes>,
    {
      route: '/tickets/all/t-1',
      grants: { 'composite:support.tickets': ['view', 'handle'] },
      api,
      files,
    },
  );
  // It rests as its actions until one is chosen.
  await userEvent.click(
    await screen.findByRole('tab', {
      name: enUS.tickets.composer.modes.reply,
    }),
  );
  return view;
}

const input = () =>
  screen.getByTestId('attach-files-input') as HTMLInputElement;

/** A file is listed under the text once uploaded, never written into it. */
const listed = async (name: string) => {
  await waitFor(() => expect(screen.getByText(name)).toBeVisible());
  expect(
    (screen.getByRole('textbox') as HTMLTextAreaElement).value,
  ).not.toContain('attachment://');
};

/** Chooses what the send button does, answering the button. */
async function chooseReplyAndPause(
  user: ReturnType<typeof userEvent.setup>,
): Promise<HTMLElement> {
  await user.click(
    screen.getByRole('button', { name: enUS.tickets.composer.send.more }),
  );
  await user.click(await screen.findByRole('menuitem', { name: /^Reply & /u }));
  return screen.findByRole('button', { name: /^Reply & /u });
}

beforeEach(() => {
  for (const key of Object.keys(localStorage))
    if (key.endsWith(':support:reply-action')) localStorage.removeItem(key);
  invalidateUploadPolicy();
  api.mockClear();
  posted = [];
  entryAnswer = (call) => ({
    data: {
      entries: [
        {
          id: 'e-1',
          ticketId: 't-1',
          at: new Date().toISOString(),
          type: (call.json as { type: string }).type,
          actorType: 'person',
          actorId: 'agent-1',
          actor: null,
          content: (call.json as { content: string }).content,
          action: null,
          changes: null,
          customerVisible: true,
        },
      ],
      ticket,
    },
  });
});

describe('composer files', () => {
  it('lists a reply’s files under its text on every ticket and sends them with or without words', async () => {
    // Portal and mail tickets (no chat source) and each chat alike.
    for (const source of [
      undefined,
      'slack',
      'feishu',
      'discord',
      'teams',
      'whatsapp',
      'wechat',
    ]) {
      const user = userEvent.setup();
      const view = await renderComposer(undefined, false, {
        ...ticket,
        ...(source ? { source } : {}),
      } as TicketDetail);
      await user.upload(input(), file('screen.png', 10, 'image/png'));
      await listed('screen.png');
      expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe(
        '',
      );
      expect(screen.queryByText(/were not sent/u)).not.toBeInTheDocument();
      const sent = posted.length;
      await user.click(
        screen.getByRole('button', { name: enUS.tickets.composer.send.reply }),
      );
      await waitFor(() => expect(posted).toHaveLength(sent + 1));
      expect(posted.at(-1)?.json).toMatchObject({
        type: 'reply',
        content: '',
        fileIds: [expect.stringMatching(/^upload-/u)],
      });
      view.unmount();
    }
  });

  it('sends a Feishu reply’s words, images and other files together, and says an image over 10 MB follows as a file', async () => {
    const user = userEvent.setup();
    await renderComposer(undefined, false, {
      ...ticket,
      source: 'feishu',
    } as TicketDetail);
    const largeImage = () =>
      screen.queryByText(
        enUS.tickets.composer.feishuLargeImage.replace('{{size}}', '10 MB'),
      );
    await user.type(screen.getByRole('textbox'), '日志和截图在这里');
    await user.upload(input(), [
      file('screen.png', 10, 'image/png'),
      file('log.txt'),
    ]);
    await listed('screen.png');
    await listed('log.txt');
    expect(largeImage()).not.toBeInTheDocument();
    await user.upload(
      input(),
      file('photo.jpg', 11 * 1024 * 1024, 'image/jpeg'),
    );
    await waitFor(() => expect(largeImage()).toBeVisible());
    const sendButton = screen.getByRole('button', {
      name: enUS.tickets.composer.send.reply,
    });
    await waitFor(() =>
      expect(sendButton).not.toHaveAttribute('aria-disabled', 'true'),
    );
    await user.click(sendButton);
    await waitFor(() => expect(posted).toHaveLength(1));
    expect(posted[0]?.json).toMatchObject({
      type: 'reply',
      content: '日志和截图在这里',
      fileIds: [
        expect.stringMatching(/^upload-/u),
        expect.stringMatching(/^upload-/u),
        expect.stringMatching(/^upload-/u),
      ],
    });
  });

  it('keeps the files under the text when switching between reply and note', async () => {
    const user = userEvent.setup();
    await renderComposer();
    await user.upload(input(), file('log.txt'));
    await listed('log.txt');
    await user.click(
      screen.getByRole('tab', { name: enUS.tickets.composer.modes.note }),
    );
    await listed('log.txt');
    await user.click(
      screen.getByRole('tab', { name: enUS.tickets.composer.modes.reply }),
    );
    await listed('log.txt');
  });

  it.each(['reply', 'note'] as const)(
    'brings a %s draft’s files back under the text, taken out of the text the editor wrote, brackets in their names and all',
    async (mode) => {
      const [image, log, odd] = [
        draftFile('f-image', 'review [prod].png', 'image/png'),
        draftFile('f-log', 'trace [v2].log', 'text/plain'),
        draftFile('f-odd', 'a]b.png', 'image/png'),
      ];
      // Shown once signed in, as on the ticket page: the draft is the signed-in person's.
      function Later() {
        const [shown, setShown] = useState(false);
        return shown ? (
          <Composer
            ticket={ticket}
            pausedDefault={undefined}
            onPosted={() => undefined}
            onStale={() => undefined}
            onForbidden={() => undefined}
            onNotFound={() => undefined}
          />
        ) : (
          <button type='button' onClick={() => setShown(true)}>
            Open
          </button>
        );
      }
      const user = userEvent.setup();
      await renderSupport(
        <Routes>
          <Route path='/tickets/all/t-1' element={<Later />} />
        </Routes>,
        {
          route: '/tickets/all/t-1',
          grants: { 'composite:support.tickets': ['view', 'handle'] },
          api,
        },
      );
      const open = await screen.findByRole('button', { name: 'Open' });
      const draft = editorDraft([image, log, odd]);
      // What the editor itself saved before files went under the text: an image's name as it is, a link's escaped.
      expect(draft).toContain('![review [prod].png](attachment://f-image)');
      expect(draft).toContain('[trace \\[v2\\].log](attachment://f-log)');
      expect(draft).toContain('![a]b.png](attachment://f-odd)');
      writeDraft('agent-1', 't-1', draft);
      writeDraftExtras('agent-1', 't-1', { mode, files: [image, log, odd] });
      await user.click(open);
      await listed('review [prod].png');
      await listed('trace [v2].log');
      await listed('a]b.png');
      const text = screen.getByRole('textbox') as HTMLTextAreaElement;
      expect(text.value).toBe('See here and then');
      await user.click(
        screen.getByRole('button', { name: 'Remove "trace [v2].log"' }),
      );
      await waitFor(() =>
        expect(screen.queryByText('trace [v2].log')).not.toBeInTheDocument(),
      );
      await user.click(
        screen.getByRole('button', {
          name: enUS.tickets.composer.send[mode],
        }),
      );
      await waitFor(() => expect(posted).toHaveLength(1));
      expect(posted[0]?.json).toMatchObject({
        type: mode,
        content: 'See here and then',
        fileIds: ['f-image', 'f-odd'],
      });
      expect(JSON.stringify(posted[0]?.json)).not.toContain('attachment://');
    },
  );

  it('keeps an internal note’s tab with a draft of files alone, left and come back to', async () => {
    // Leaving the ticket and coming back: the composer goes and comes again within the app.
    function Toggled() {
      const [shown, setShown] = useState(true);
      return (
        <>
          <button type='button' onClick={() => setShown((value) => !value)}>
            Toggle
          </button>
          {shown ? (
            <Composer
              ticket={ticket}
              pausedDefault={undefined}
              onPosted={() => undefined}
              onStale={() => undefined}
              onForbidden={() => undefined}
              onNotFound={() => undefined}
            />
          ) : null}
        </>
      );
    }
    const user = userEvent.setup();
    await renderSupport(
      <Routes>
        <Route path='/tickets/all/t-1' element={<Toggled />} />
      </Routes>,
      {
        route: '/tickets/all/t-1',
        grants: { 'composite:support.tickets': ['view', 'handle'] },
        api,
      },
    );
    await user.click(
      await screen.findByRole('tab', {
        name: enUS.tickets.composer.modes.note,
      }),
    );
    await user.upload(input(), file('log.txt'));
    await listed('log.txt');
    const toggle = screen.getByRole('button', { name: 'Toggle' });
    await user.click(toggle);
    await user.click(toggle);
    await listed('log.txt');
    expect(
      screen.getByRole('tab', { name: enUS.tickets.composer.modes.note }),
    ).toHaveAttribute('aria-selected', 'true');
    await user.click(
      screen.getByRole('button', { name: enUS.tickets.composer.send.note }),
    );
    await waitFor(() => expect(posted).toHaveLength(1));
    expect(posted[0]?.json).toMatchObject({
      type: 'note',
      content: '',
      fileIds: [expect.stringMatching(/^upload-/u)],
    });
  });

  it('says before sending which files a chat will not take, as the server sends them', async () => {
    const user = userEvent.setup();
    const view = await renderComposer(undefined, false, {
      ...ticket,
      source: 'discord',
    } as TicketDetail);
    const tooLarge = () =>
      screen.queryByText(
        enUS.tickets.composer.chatFileTooLarge
          .replace('{{size}}', '10 MB')
          .replace('{{channel}}', 'Discord'),
      );
    await user.upload(input(), file('log.txt'));
    await waitFor(() => expect(screen.getByText('log.txt')).toBeVisible());
    expect(tooLarge()).not.toBeInTheDocument();
    await user.upload(input(), file('dump.zip', 11 * 1024 * 1024));
    await waitFor(() => expect(tooLarge()).toBeVisible());
    // A note stays here: nothing to warn of.
    await user.click(
      screen.getByRole('tab', { name: enUS.tickets.composer.modes.note }),
    );
    expect(tooLarge()).not.toBeInTheDocument();
    view.unmount();

    // Teams documents need selected-site authorization; small images can go inline.
    await renderComposer(undefined, false, {
      ...ticket,
      source: 'teams',
    } as TicketDetail);
    const imagesOnly = () =>
      screen.queryByText(
        enUS.tickets.composer.teamsFiles.replace('{{size}}', '60 KB'),
      );
    await user.upload(input(), file('screen.png', 10, 'image/png'));
    await waitFor(() => expect(screen.getByText('screen.png')).toBeVisible());
    expect(imagesOnly()).toBeVisible();
    await user.upload(input(), file('log.txt'));
    await waitFor(() => expect(imagesOnly()).toBeVisible());
  });

  it('tells that each file uses one of WeChat’s few messages', async () => {
    const user = userEvent.setup();
    await renderComposer(undefined, false, {
      ...ticket,
      source: 'wechat',
    } as TicketDetail);
    const hint = () =>
      screen.queryByText(enUS.tickets.composer.wechatFileMessages);
    expect(hint()).not.toBeInTheDocument();
    await user.upload(input(), file('log.txt'));
    await waitFor(() => expect(hint()).toBeVisible());
  });

  it('lists a note’s file under its text, says who sees it, and sends it even without words', async () => {
    const user = userEvent.setup();
    await renderComposer();
    await user.upload(input(), file('screen.png', 10, 'image/png'));
    await listed('screen.png');
    // As a note, it says they stay internal.
    await user.click(
      screen.getByRole('tab', { name: enUS.tickets.composer.modes.note }),
    );
    expect(screen.getByText(enUS.tickets.composer.hint.note)).toBeVisible();
    await user.click(
      screen.getByRole('button', { name: enUS.tickets.composer.send.note }),
    );
    await waitFor(() => expect(posted).toHaveLength(1));
    expect(posted[0]?.json).toMatchObject({
      type: 'note',
      content: '',
      fileIds: [expect.stringMatching(/^upload-/u)],
    });
  });

  it('keeps the send button grey when there is neither text nor a file', async () => {
    const user = userEvent.setup();
    await renderComposer();
    const send = screen.getByRole('button', {
      name: enUS.tickets.composer.send.reply,
    });
    expect(send).toHaveAttribute('aria-disabled', 'true');
    await user.click(send);
    expect(posted).toHaveLength(0);
  });

  it('refuses a blocked type and too many files before uploading, with the numbers from the policy', async () => {
    const user = userEvent.setup({ applyAccept: false });
    await renderComposer();
    await user.upload(input(), [
      file('setup.exe'),
      file('a.txt'),
      file('b.txt'),
      file('c.txt'),
      file('d.txt'),
    ]);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      '"setup.exe" wasn\'t attached: This type of file isn\'t allowed.',
    );
    expect(alert).toHaveTextContent("Up to 3 files; 1 more wasn't attached.");
    await listed('c.txt');
    expect(screen.queryByText('d.txt')).not.toBeInTheDocument();
  });

  it('shows a failed upload with its reason and a retry, and holds the send', async () => {
    const user = userEvent.setup();
    await renderComposer(
      fakeFileRepositories(() => Promise.reject(new Error('network'))),
    );
    await user.upload(input(), file('big.bin'));
    expect(
      await screen.findByText(enUS.attachments.reason.failed),
    ).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Upload "big.bin" again' }),
    ).toBeVisible();
    expect(screen.getByText(enUS.attachments.fixFailed)).toBeVisible();
    expect(
      screen.getByRole('button', { name: enUS.tickets.composer.send.reply }),
    ).toHaveAttribute('aria-disabled', 'true');
  });

  it('marks files the server could not attach and keeps the text', async () => {
    const user = userEvent.setup();
    entryAnswer = () =>
      apiError(400, 'FILE_NOT_ATTACHABLE', { metadata: { fileIds: [] } });
    await renderComposer();
    await user.type(screen.getByRole('textbox'), 'See attached');
    await user.upload(input(), file('log.txt'));
    await listed('log.txt');
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: enUS.tickets.composer.send.reply }),
      ).not.toHaveAttribute('aria-disabled', 'true'),
    );
    await user.click(
      screen.getByRole('button', { name: enUS.tickets.composer.send.reply }),
    );
    expect(
      await screen.findByText(enUS.attachments.reason.notAttachable),
    ).toBeVisible();
    expect(screen.getByRole('textbox')).toHaveValue('See attached');
  });
});

describe('reply and pause with files', () => {
  it('says a refused file on 回复并设为…, marks the chip and focuses its ×, not "the ticket changed"', async () => {
    const user = userEvent.setup();
    entryAnswer = () =>
      apiError(400, 'FILE_NOT_ATTACHABLE', { metadata: { fileIds: [] } });
    await renderComposer(undefined, true);
    await user.type(screen.getByRole('textbox'), 'With a log');
    await user.upload(input(), file('log.txt'));
    await listed('log.txt');
    const pause = await chooseReplyAndPause(user);
    await waitFor(() =>
      expect(pause).not.toHaveAttribute('aria-disabled', 'true'),
    );
    await user.click(pause);
    expect(
      await screen.findByText(enUS.attachments.reason.notAttachable),
    ).toBeVisible();
    expect(screen.queryByText(enUS.tickets.composer.stateChanged)).toBeNull();
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Remove "log.txt"' }),
      ).toHaveFocus(),
    );
  });

  it('says the file limit on 回复并设为… as a file error', async () => {
    const user = userEvent.setup();
    entryAnswer = () => apiError(400, 'TOO_MANY_ATTACHMENTS');
    await renderComposer(undefined, true);
    await user.upload(input(), file('a.txt'));
    await listed('a.txt');
    const pause = await chooseReplyAndPause(user);
    await waitFor(() =>
      expect(pause).not.toHaveAttribute('aria-disabled', 'true'),
    );
    await user.click(pause);
    expect(await screen.findByText('Up to 3 files')).toBeVisible();
    expect(screen.queryByText(enUS.tickets.composer.stateChanged)).toBeNull();
  });
});

describe('timeline files', () => {
  it('shows an entry’s files under its text, images as thumbnails only when safe', async () => {
    await renderSupport(
      <MessageCard
        icon={null}
        label='Reply'
        meta={[]}
        at='2026-10-30T08:00:00.000Z'
        format={
          {
            dateTime: () => 'now',
            fullDateTime: () => 'now',
          } as never
        }
        files={[
          {
            id: 'f-1',
            filename: 'photo.png',
            ext: 'png',
            mimeType: 'image/png',
            size: 2048,
            createdAt: '2026-10-30T08:00:00.000Z',
            updatedAt: '2026-10-30T08:00:00.000Z',
            contentUrl: '/uploads/support/f-1.png',
            inline: true,
          },
          {
            id: 'f-2',
            filename: 'drawing.svg',
            ext: 'svg',
            mimeType: 'application/octet-stream',
            size: 100,
            createdAt: '2026-10-30T08:00:00.000Z',
            updatedAt: '2026-10-30T08:00:00.000Z',
            contentUrl: '/uploads/support/f-2.svg',
            inline: false,
          },
        ]}
      >
        {''}
      </MessageCard>,
      { route: '/', grants: {}, api },
    );
    expect(await screen.findByRole('img', { name: 'photo.png' })).toBeVisible();
    // Not inline: a chip with a download, never an image.
    expect(screen.queryByRole('img', { name: 'drawing.svg' })).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Download "drawing.svg"' }),
    ).toBeVisible();
  });
});

describe('设置 → 附件 → 文件', () => {
  const rows = [
    {
      id: 'a-1',
      filename: 'contract.pdf',
      ext: 'pdf',
      mimeType: 'application/pdf',
      size: 1024 * 1024,
      createdAt: '2026-10-30T08:00:00.000Z',
      updatedAt: '2026-10-30T08:00:00.000Z',
      contentUrl: '/uploads/support/a-1.pdf',
      inline: true,
      owner: { type: 'ticket', id: 't-1', label: '#1001', entryId: null },
      uploadedBy: { id: 'u-1', name: 'Wang Fang' },
    },
    {
      id: 'a-2',
      filename: 'secret.pdf',
      ext: 'pdf',
      mimeType: 'application/pdf',
      size: 10,
      createdAt: '2026-10-30T07:00:00.000Z',
      updatedAt: '2026-10-30T07:00:00.000Z',
      contentUrl: '/uploads/support/a-2.pdf',
      inline: true,
      owner: { type: 'approval', id: 'ap-1', label: null, entryId: null },
      uploadedBy: { id: 'u-2', name: 'Li Lei' },
    },
    {
      id: 'a-3',
      filename: 'stray.png',
      ext: 'png',
      mimeType: 'image/png',
      size: 300,
      createdAt: '2026-10-30T06:00:00.000Z',
      updatedAt: '2026-10-30T06:00:00.000Z',
      contentUrl: '/uploads/support/a-3.png',
      inline: true,
      owner: null,
      uploadedBy: { id: 'u-2', name: 'Li Lei' },
    },
  ];
  const settingsApi = vi.fn((call: ApiCall): unknown => {
    if (call.method === 'GET' && call.path === 'attachments')
      return { data: rows, meta: { total: rows.length } };
    if (call.method === 'DELETE' && call.path === 'attachments/a-3')
      return apiError(409, 'ATTACHMENT_IN_USE');
    return apiError(404, 'NOT_HANDLED');
  });

  it('lists metadata only: owner Badges, hidden owners, and delete only for unattached uploads', async () => {
    const user = userEvent.setup();
    await renderSupport(
      <Routes>
        <Route
          path='/settings/attachments'
          element={<AttachmentSettingsPage />}
        >
          <Route path='files' element={<AttachmentFilesTab />} />
        </Route>
      </Routes>,
      {
        route: '/settings/attachments/files',
        grants: { 'settings:support.attachments': ['read', 'update'] },
        api: settingsApi,
      },
    );
    expect(await screen.findByText('contract.pdf')).toBeVisible();
    expect(screen.getByText('#1001')).toBeVisible();
    expect(
      screen.getByText(enUS.attachmentSettings.files.ownerHidden),
    ).toBeVisible();
    // Nothing opens from here.
    expect(screen.queryByRole('link', { name: 'contract.pdf' })).toBeNull();
    // One menu: the unattached upload's.
    const menus = screen.getAllByRole('button', { name: /^Actions for/u });
    expect(menus).toHaveLength(1);
    expect(menus[0]).toHaveAccessibleName('Actions for "stray.png"');
    await user.click(menus[0] as HTMLElement);
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('Delete file "stray.png"?');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    // The refusal stays inside the dialog (I3).
    expect(
      await within(dialog).findByText(enUS.attachmentSettings.files.inUse),
    ).toBeVisible();
  });

  it('filters by what a file belongs to through the Filters menu, with no text search', async () => {
    await renderSupport(
      <Routes>
        <Route
          path='/settings/attachments'
          element={<AttachmentSettingsPage />}
        >
          <Route path='files' element={<AttachmentFilesTab />} />
        </Route>
      </Routes>,
      {
        route: '/settings/attachments/files',
        grants: { 'settings:support.attachments': ['read'] },
        api: settingsApi,
      },
    );
    expect(await screen.findByText('contract.pdf')).toBeVisible();
    expect(screen.queryByRole('textbox')).toBeNull();
    await userEvent.click(
      screen.getByRole('button', { name: enUS.listToolbar.filters }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', {
        name: enUS.attachmentSettings.files.owner,
      }),
    );
    await userEvent.click(
      await screen.findByRole('menuitemradio', {
        name: enUS.attachmentSettings.files.ownerType.unattached,
      }),
    );
    await waitFor(() =>
      expect(settingsApi).toHaveBeenLastCalledWith(
        expect.objectContaining({
          path: 'attachments',
          query: expect.objectContaining({ owner: 'unattached' }),
        }),
      ),
    );
    expect(
      settingsApi.mock.calls.some(([call]) =>
        Reflect.has(call.query ?? {}, 'q'),
      ),
    ).toBe(false);
  });
});
