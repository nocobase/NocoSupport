// Turns what Feishu sends into the text a timeline keeps. Text and rich text come through as words; anything else, whose
// bytes this channel does not transfer, is said to exist rather than dropped.

import { feishuCopy } from '../../support/feishu-outbox.js';

export interface FeishuMention {
  readonly key: string;
  readonly openId: string | null;
  readonly name: string;
}

interface PostNode {
  readonly tag?: unknown;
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
  locale: unknown,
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
    case 'media':
      return feishuCopy(locale, 'attachment');
    default:
      return text(node.text);
  }
}

/** A post arrives as `{ title, content }`, or wrapped per language when it was sent with languages. */
function postWords(
  parsed: Record<string, unknown>,
  botOpenId: string | null,
  locale: unknown,
): string {
  const post = Array.isArray(parsed.content)
    ? parsed
    : ((Object.values(parsed).find(
        (value) =>
          typeof value === 'object' &&
          value !== null &&
          Array.isArray((value as Record<string, unknown>).content),
      ) as Record<string, unknown> | undefined) ?? {});
  const lines = (Array.isArray(post.content) ? post.content : []) as unknown[];
  return [
    text(post.title),
    ...lines.map((line) =>
      (Array.isArray(line) ? (line as PostNode[]) : [])
        .map((node) => postNode(node, botOpenId, locale))
        .join(''),
    ),
  ]
    .filter(Boolean)
    .join('\n');
}

export function messageWords(input: {
  readonly messageType: string;
  readonly content: string;
  readonly mentions: readonly FeishuMention[];
  readonly botOpenId: string | null;
  readonly locale: unknown;
}): string {
  const { messageType, content, mentions, botOpenId, locale } = input;
  const parsed = parse(content);
  const words =
    messageType === 'text'
      ? withMentions(text(parsed.text), mentions, botOpenId)
      : messageType === 'post'
        ? postWords(parsed, botOpenId, locale)
        : '';
  const trimmed = words.trim();
  if (trimmed) return trimmed;
  return messageType === 'text' || messageType === 'post'
    ? ''
    : feishuCopy(locale, 'nonText', { type: messageType });
}

/** A ticket's title from its first line. */
export function titleOf(words: string, fallback: string): string {
  const line = words.split('\n').find((candidate) => candidate.trim());
  const title = (line ?? fallback).trim();
  return title.length > 80 ? `${title.slice(0, 80)}…` : title;
}
