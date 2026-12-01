// A support reply as WeChat shows it: plain text, and at most 2,048 bytes in a message, past which WeChat cuts it.

const MESSAGE_BYTES = 2048;

export function wechatText(markdown: string): string {
  return markdown
    .replace(/^#{1,6}\s+(.+)$/gmu, '$1')
    .replace(/\*\*(.+?)\*\*/gu, '$1')
    .replace(/__(.+?)__/gu, '$1')
    .replace(/~~(.+?)~~/gu, '$1')
    .replace(/`([^`\n]+)`/gu, '$1')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/gu, '$1 ($2)')
    .trim();
}

/** Cuts a text into messages WeChat will take whole, at a line or a space where there is one, never through a character. */
export function splitMessage(
  text: string,
  limit: number = MESSAGE_BYTES,
): string[] {
  const parts: string[] = [];
  let current = '';
  let size = 0;
  const flush = () => {
    const piece = current.trim();
    if (piece) parts.push(piece);
    current = '';
    size = 0;
  };
  for (const character of text) {
    const bytes = Buffer.byteLength(character);
    if (size + bytes > limit) {
      const cut = Math.max(current.lastIndexOf('\n'), current.lastIndexOf(' '));
      if (cut > 0) {
        const rest = current.slice(cut + 1);
        current = current.slice(0, cut);
        flush();
        current = rest;
        size = Buffer.byteLength(rest);
      } else flush();
    }
    current += character;
    size += bytes;
  }
  flush();
  return parts.length ? parts : [''];
}
