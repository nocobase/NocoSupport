// Turns what Feishu sends into words, and names the images and files it holds. Text and rich text come through as words;
// an image or file the business keeps stands where it was by the business's marker, one it could not keep is said to
// exist rather than dropped, and anything else (a sticker, a card) is said to exist too.

/** What the words say where Feishu sent something they cannot carry, and how a kept file is marked where it stood. */
export interface FeishuWordsNotes {
  /** In place of an image or file that was not kept. */
  readonly attachment: string;
  /** In place of a message that is neither text nor rich text nor files, such as a sticker or a card. */
  nonText(type: string): string;
  /** Where a kept file stood in a rich text, by its Feishu key; the business replaces it with the stored file. */
  fileMarker(key: string): string;
}

export interface FeishuMention {
  readonly key: string;
  readonly openId: string | null;
  readonly name: string;
}

interface PostNode {
  readonly tag?: unknown;
  readonly image_key?: unknown;
  readonly file_key?: unknown;
  readonly text?: unknown;
  readonly href?: unknown;
  readonly user_name?: unknown;
  readonly user_id?: unknown;
  readonly language?: unknown;
}

const text = (value: unknown): string =>
  typeof value === 'string' ? value : '';

function parse(content: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(content);
    return typeof parsed === 'object' && parsed !== null
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

/** The mention placeholders of a text message, in words: the bot's disappears, a person's becomes their name. */
function withMentions(
  words: string,
  mentions: readonly FeishuMention[],
  botOpenId: string | null,
): string {
  return mentions.reduce(
    (current, mention) =>
      current.replaceAll(
        mention.key,
        mention.openId === botOpenId ? '' : `@${mention.name}`,
      ),
    words,
  );
}

function postNode(
  node: PostNode,
  botOpenId: string | null,
  notes: FeishuWordsNotes,
  missed: ReadonlySet<string> | null,
): string {
  switch (node.tag) {
    case 'text':
    case 'md':
    case 'code_block':
      return text(node.text);
    case 'a':
      return text(node.href)
        ? `${text(node.text)} (${text(node.href)})`
        : text(node.text);
    case 'at':
      return node.user_id === botOpenId || !text(node.user_name)
        ? ''
        : `@${text(node.user_name)}`;
    case 'img':
    case 'media': {
      // Downloaded, a file kept stands where it was written, by a marker the message's change turns into the file once
      // it is stored; one that was not is listed under the message with why. Words read without downloading say where
      // one stood.
      const key = text(node.tag === 'img' ? node.image_key : node.file_key);
      if (!missed) return notes.attachment;
      return key && !missed.has(key) ? notes.fileMarker(key) : '';
    }
    default:
      return text(node.text);
  }
}

/** A post's body, which arrives as `{ title, content }`, or wrapped per language when it was sent with languages. */
function postOf(parsed: Record<string, unknown>): Record<string, unknown> {
  return Array.isArray(parsed.content)
    ? parsed
    : ((Object.values(parsed).find(
        (value) =>
          typeof value === 'object' &&
          value !== null &&
          Array.isArray((value as Record<string, unknown>).content),
      ) as Record<string, unknown> | undefined) ?? {});
}

function postLines(post: Record<string, unknown>): PostNode[][] {
  return (Array.isArray(post.content) ? post.content : []).map((line) =>
    Array.isArray(line) ? (line as PostNode[]) : [],
  );
}

function postWords(
  parsed: Record<string, unknown>,
  botOpenId: string | null,
  notes: FeishuWordsNotes,
  missed: ReadonlySet<string> | null,
): string {
  const post = postOf(parsed);
  return [
    text(post.title),
    ...postLines(post).map((line) =>
      line.map((node) => postNode(node, botOpenId, notes, missed)).join(''),
    ),
  ]
    .filter(Boolean)
    .join('\n');
}

/** An image or file a message holds: its key, how Feishu serves it, and the name it came with, if any. */
export interface FeishuFileRef {
  readonly key: string;
  readonly type: 'image' | 'file';
  readonly name: string | null;
  /** What it is, for naming one that came without a name. */
  readonly kind: 'image' | 'video' | 'audio' | 'file';
}

/** The images and files a message holds, in order. A sticker or a folder cannot be downloaded, so holds none. */
export function messageFiles(
  messageType: string,
  content: string,
): readonly FeishuFileRef[] {
  const parsed = parse(content);
  const name = text(parsed.file_name) || null;
  const imageKey = text(parsed.image_key);
  const fileKey = text(parsed.file_key);
  switch (messageType) {
    case 'image':
      return imageKey
        ? [{ key: imageKey, type: 'image', name: null, kind: 'image' }]
        : [];
    case 'file':
    case 'media':
    case 'audio':
      return fileKey
        ? [
            {
              key: fileKey,
              type: 'file',
              name,
              kind:
                messageType === 'media'
                  ? 'video'
                  : messageType === 'audio'
                    ? 'audio'
                    : 'file',
            },
          ]
        : [];
    case 'post':
      return postLines(postOf(parsed)).flatMap((line) =>
        line.flatMap((node): FeishuFileRef[] => {
          if (node.tag === 'img' && text(node.image_key))
            return [
              {
                key: text(node.image_key),
                type: 'image',
                name: null,
                kind: 'image',
              },
            ];
          if (node.tag === 'media' && text(node.file_key))
            return [
              {
                key: text(node.file_key),
                type: 'file',
                name: null,
                kind: 'video',
              },
            ];
          return [];
        }),
      );
    default:
      return [];
  }
}

/**
 * What a message says, for its ticket. `missed` holds the keys of its files the ticket could not keep, each said to
 * exist where it was; without it (null) no file is kept, so every one is. A message of files only that were all kept
 * says that a file was sent.
 */
export function messageWords(input: {
  readonly messageType: string;
  readonly content: string;
  readonly mentions: readonly FeishuMention[];
  readonly botOpenId: string | null;
  readonly notes: FeishuWordsNotes;
  readonly missed?: ReadonlySet<string> | null;
}): string {
  const { messageType, content, mentions, botOpenId, notes } = input;
  const missed = input.missed ?? null;
  const parsed = parse(content);
  const words =
    messageType === 'text'
      ? withMentions(text(parsed.text), mentions, botOpenId)
      : messageType === 'post'
        ? postWords(parsed, botOpenId, notes, missed)
        : '';
  const trimmed = words.trim();
  if (trimmed) return trimmed;
  const files = messageFiles(messageType, content);
  // Only files: kept with the message, or listed under it with why, so no words stand in for them.
  if (missed && files.length) return '';
  return messageType === 'text' || messageType === 'post'
    ? ''
    : notes.nonText(messageType);
}
