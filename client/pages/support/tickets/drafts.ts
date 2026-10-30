import type { AttachedFile } from '../attachments/types.js';

// Unsent composer text, kept per signed-in person and ticket while the application stays open (design §3.4): the
// router offers no guard against leaving a page, so a draft survives the navigation instead. It lives in memory only,
// never in browser storage, and is dropped as soon as another person signs in. With attachments (attachments design
// §3.2) a draft also keeps the files already uploaded and the composer tab it was written in, so an internal note's
// draft never comes back as a reply.

export interface DraftExtras {
  /** The composer tab the draft was written in. */
  readonly mode?: string;
  /** Uploaded, not yet sent. */
  readonly files?: readonly AttachedFile[];
}

interface Draft extends DraftExtras {
  readonly text: string;
}

let owner: string | undefined;
const drafts = new Map<string, Draft>();

function scope(userId: string | undefined): void {
  if (owner === userId) return;
  owner = userId;
  drafts.clear();
}

function store(key: string, draft: Draft): void {
  if (draft.text.trim() === '' && !draft.files?.length) drafts.delete(key);
  else drafts.set(key, draft);
}

export function readDraft(
  userId: string | undefined,
  ticketId: string,
): string {
  scope(userId);
  return drafts.get(ticketId)?.text ?? '';
}

export function writeDraft(
  userId: string | undefined,
  ticketId: string,
  text: string,
): void {
  scope(userId);
  store(ticketId, { ...drafts.get(ticketId), text });
}

/** The draft's tab and files; nothing when there is no draft. */
export function readDraftExtras(
  userId: string | undefined,
  ticketId: string,
): DraftExtras {
  scope(userId);
  const draft = drafts.get(ticketId);
  return { mode: draft?.mode, files: draft?.files };
}

export function writeDraftExtras(
  userId: string | undefined,
  ticketId: string,
  extras: DraftExtras,
): void {
  scope(userId);
  const current = drafts.get(ticketId);
  store(ticketId, { text: current?.text ?? '', ...current, ...extras });
}
