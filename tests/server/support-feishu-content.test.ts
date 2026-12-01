import { describe, expect, it } from 'vitest';

import { titleOf } from '../../server/providers/support-im/title.js';
import {
  fileMarker,
  placeFiles,
  withoutFileMarkers,
} from '../../server/providers/support-im/files.js';

// What Feishu's words say is the plugin's (`@nocobase/app-plugin-feishu`, tests/server/content.test.ts); here, what
// support does with them: files marked where they stood become the stored files, and a ticket is titled.

describe('what support makes of a Feishu message', () => {
  it('places each kept file where it stood, and drops a marker whose file was not kept', () => {
    const shot = new File(['x'], 'shot.png', { type: 'image/png' });
    expect(
      placeFiles(
        `看图\n${fileMarker('img_a')}\n后面的话${fileMarker('gone')}`,
        [{ file: shot, id: 'f-1', mimeType: 'image/png' }],
        new Map([[shot, 'img_a']]),
      ),
    ).toBe('看图\n\n![shot.png](attachment://f-1)\n\n后面的话');
    // An image written within a line is a paragraph of its own, the words before and after it their own too.
    expect(
      placeFiles(
        `先说一句 ${fileMarker('img_a')} 再说一句`,
        [{ file: shot, id: 'f-1', mimeType: 'image/png' }],
        new Map([[shot, 'img_a']]),
      ),
    ).toBe('先说一句\n\n![shot.png](attachment://f-1)\n\n再说一句');
    expect(withoutFileMarkers(`看图${fileMarker('img_a')}`)).toBe('看图');
  });

  it('titles a ticket from its first line, briefly', () => {
    expect(titleOf('\n第一行\n第二行', '兜底')).toBe('第一行');
    expect(titleOf('', '兜底')).toBe('兜底');
    expect(titleOf('字'.repeat(100), '兜底')).toHaveLength(81);
  });
});
