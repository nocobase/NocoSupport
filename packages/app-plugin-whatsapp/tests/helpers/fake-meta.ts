import { createHmac } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

// Meta's Graph API played by a local server: the number's standing, message templates over two pages, media upload and
// download, and sending, each refusable.

export const NUMBER = '1000000001';
export const WABA = '2000000002';
export const TOKEN = 'good-token';
export const SECRET = 'app-secret';
export const PNG: Buffer = Buffer.from(
  '89504e470d0a1a0a0000000d49484452',
  'hex',
);

export const TEMPLATES: readonly Record<string, unknown>[] = [
  {
    id: 't-positional',
    name: 'order_update',
    language: 'en_US',
    category: 'UTILITY',
    status: 'APPROVED',
    components: [{ type: 'BODY', text: 'Hi {{1}}, ticket {{2}}' }],
  },
  {
    id: 't-marketing',
    name: 'promo',
    language: 'en_US',
    category: 'MARKETING',
    status: 'APPROVED',
    components: [{ type: 'BODY', text: 'Sale' }],
  },
  {
    id: 't-named',
    name: 'follow_up',
    language: 'zh_CN',
    category: 'UTILITY',
    status: 'APPROVED',
    parameter_format: 'NAMED',
    components: [{ type: 'BODY', text: '{{first_name}} 你好' }],
  },
];

export interface FakeMeta {
  readonly base: string;
  readonly texts: { to: string; text: string }[];
  readonly media: Record<string, unknown>[];
  readonly templates: Record<string, unknown>[];
  /** Answers every send with this Meta error. */
  sendError: { status: number; code: number } | null;
  /** Refuses every media upload with this Meta code. */
  mediaError: number | null;
  /** Refuses the template listing. */
  templatesError: boolean;
  close(): Promise<void>;
}

export const sign = (body: string, secret = SECRET): string =>
  `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;

export async function startFakeMeta(): Promise<FakeMeta> {
  const box: { server?: Server } = {};
  const fake: FakeMeta = {
    base: '',
    texts: [],
    media: [],
    templates: [],
    sendError: null,
    mediaError: null,
    templatesError: false,
    close: () =>
      new Promise((resolve) => {
        box.server?.close(() => resolve());
      }),
  };
  const server = createServer((request, response) => {
    let raw = '';
    request.on('data', (chunk) => {
      raw += String(chunk);
    });
    request.on('end', () => {
      const url = new URL(request.url ?? '', 'http://fake');
      const path = url.pathname.replace('/graph', '');
      const answer = (status: number, body: unknown) => {
        response.statusCode = status;
        response.setHeader('content-type', 'application/json');
        response.end(JSON.stringify(body));
      };
      if (path === '/big.bin') {
        // Past the 20 MB limit by 1 MiB: refused from its content-length, before it is read.
        response.setHeader('content-type', 'application/pdf');
        response.end(Buffer.alloc(21 * 1024 * 1024));
        return;
      }
      if (path === '/file.png') {
        response.setHeader('content-type', 'image/png');
        response.end(PNG);
        return;
      }
      if (request.headers.authorization !== `Bearer ${TOKEN}`) {
        answer(401, { error: { code: 190 } });
        return;
      }
      if (path === `/${NUMBER}` && request.method === 'GET') {
        answer(200, {
          display_phone_number: '+1 555 0100',
          verified_name: 'Acme Support',
          quality_rating: 'GREEN',
        });
        return;
      }
      if (path === `/${WABA}/message_templates`) {
        if (fake.templatesError) {
          answer(400, { error: { code: 100 } });
          return;
        }
        answer(
          200,
          url.searchParams.get('after')
            ? { data: TEMPLATES.slice(2), paging: { cursors: {} } }
            : {
                data: TEMPLATES.slice(0, 2),
                paging: { cursors: { after: 'next' }, next: 'more' },
              },
        );
        return;
      }
      if (path === '/media-big') {
        answer(200, {
          url: `${fake.base}/big.bin`,
          mime_type: 'application/pdf',
        });
        return;
      }
      if (path === '/media-down') {
        answer(503, { error: { code: 2 } });
        return;
      }
      if (path === '/media-1') {
        answer(200, { url: `${fake.base}/file.png`, mime_type: 'image/png' });
        return;
      }
      if (path === `/${NUMBER}/media`) {
        if (fake.mediaError) {
          answer(400, { error: { code: fake.mediaError } });
          return;
        }
        answer(200, { id: 'uploaded-media' });
        return;
      }
      if (path === `/${NUMBER}/messages`) {
        if (fake.sendError) {
          answer(fake.sendError.status, {
            error: { code: fake.sendError.code },
          });
          return;
        }
        const body = JSON.parse(raw) as Record<string, any>;
        if (body.type === 'template') {
          fake.templates.push(body);
          answer(200, {
            messages: [{ id: `wamid.tpl.${fake.templates.length}` }],
          });
          return;
        }
        if (body.type === 'image' || body.type === 'document') {
          fake.media.push(body);
          answer(200, {
            messages: [{ id: `wamid.media.${fake.media.length}` }],
          });
          return;
        }
        fake.texts.push({ to: String(body.to), text: String(body.text.body) });
        answer(200, { messages: [{ id: `wamid.out.${fake.texts.length}` }] });
        return;
      }
      answer(404, { error: { code: 803 } });
    });
  });
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });
  box.server = server;
  const { port } = server.address() as AddressInfo;
  (fake as { base: string }).base = `http://127.0.0.1:${port}/graph`;
  return fake;
}
