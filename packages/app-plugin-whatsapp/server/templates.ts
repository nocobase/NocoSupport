// Message templates on Meta's Cloud API: reading them, what a person must fill in, and sending one. Kept out of
// `cloud-api.ts`, which is NocoCRM's file unchanged. Meta documents the sending of body variables; the shape for header and button variables
// is not confirmed, so a template that needs them is listed but not offered rather than sent on a guess.

import { ChannelError } from './cloud-api.js';

export interface TemplateComponent {
  readonly type?: string;
  readonly format?: string;
  readonly text?: string;
  readonly buttons?: readonly {
    readonly type?: string;
    readonly text?: string;
    readonly url?: string;
  }[];
}

export interface MetaTemplate {
  readonly id: string;
  readonly name: string;
  readonly language: string;
  readonly category: string;
  readonly status: string;
  readonly parameterFormat: 'NAMED' | 'POSITIONAL';
  readonly components: readonly TemplateComponent[];
}

/** Why a template cannot be offered on a ticket; null when it can. */
export type TemplateObstacle =
  | 'NOT_APPROVED'
  | 'NOT_UTILITY'
  | 'MEDIA_HEADER'
  | 'HEADER_VARIABLE'
  | 'BUTTON_VARIABLE'
  | 'UNSUPPORTED_COMPONENT'
  | 'NO_BODY';

const VARIABLE = /\{\{\s*([a-z0-9_]+)\s*\}\}/gu;
const KNOWN_COMPONENTS = new Set(['HEADER', 'BODY', 'FOOTER', 'BUTTONS']);
const PAGES = 20;

const upper = (value: unknown): string =>
  typeof value === 'string' ? value.toUpperCase() : '';

const component = (
  components: readonly TemplateComponent[],
  type: string,
): TemplateComponent | undefined =>
  components.find((item) => upper(item.type) === type);

/** The variables of the body, each once, in the order Meta wants their values: by number, or as first written when named. */
export function templateVariables(
  components: readonly TemplateComponent[],
): string[] {
  const text = component(components, 'BODY')?.text ?? '';
  const seen = [...new Set([...text.matchAll(VARIABLE)].map((m) => m[1]))];
  return seen.every((name) => /^\d+$/u.test(name))
    ? seen.sort((a, b) => Number(a) - Number(b))
    : seen;
}

/**
 * Whether support may send this template from a ticket. Only approved utility templates: a marketing one needs an opt-in this
 * application does not keep and is not support's to send, and an authentication one carries a passcode.
 */
export function templateObstacle(
  template: Pick<MetaTemplate, 'status' | 'category' | 'components'>,
): TemplateObstacle | null {
  if (template.status !== 'APPROVED') return 'NOT_APPROVED';
  if (template.category !== 'UTILITY') return 'NOT_UTILITY';
  const { components } = template;
  if (components.some((item) => !KNOWN_COMPONENTS.has(upper(item.type))))
    return 'UNSUPPORTED_COMPONENT';
  if (!component(components, 'BODY')) return 'NO_BODY';
  const header = component(components, 'HEADER');
  if (header) {
    if (upper(header.format) !== 'TEXT') return 'MEDIA_HEADER';
    if ((header.text ?? '').includes('{{')) return 'HEADER_VARIABLE';
  }
  const buttons = component(components, 'BUTTONS')?.buttons ?? [];
  if (buttons.some(({ url }) => (url ?? '').includes('{{')))
    return 'BUTTON_VARIABLE';
  return null;
}

/** What a template says with these values, as the timeline keeps it. */
export function renderTemplate(
  components: readonly TemplateComponent[],
  values: Readonly<Record<string, string>>,
): string {
  const fill = (text: string) =>
    text.replace(VARIABLE, (whole, name: string) => values[name] ?? whole);
  return ['HEADER', 'BODY', 'FOOTER']
    .map((type) => component(components, type)?.text)
    .filter((text): text is string => Boolean(text))
    .map(fill)
    .join('\n\n');
}

/** A value as Meta takes it: it refuses line breaks, tabs and long runs of spaces in a variable. */
export function templateValue(value: string): string {
  return value.replace(/\s+/gu, ' ').trim();
}

/** The `template` object of a message Meta takes. */
export interface TemplateMessage {
  readonly name: string;
  readonly language: { readonly code: string };
  readonly components?: readonly {
    readonly type: string;
    readonly parameters: readonly {
      readonly type: string;
      readonly parameter_name?: string;
      readonly text: string | undefined;
    }[];
  }[];
}

/** The `template` object of a message, as a delivery keeps it until it is sent. */
export function templateMessage(
  template: Pick<MetaTemplate, 'name' | 'language' | 'parameterFormat'>,
  variables: readonly string[],
  values: Readonly<Record<string, string>>,
): TemplateMessage {
  return {
    name: template.name,
    language: { code: template.language },
    ...(variables.length
      ? {
          components: [
            {
              type: 'body',
              parameters: variables.map((name) => ({
                type: 'text',
                ...(template.parameterFormat === 'NAMED'
                  ? { parameter_name: name }
                  : {}),
                text: values[name],
              })),
            },
          ],
        }
      : {}),
  };
}

interface Connection {
  readonly base: string;
  readonly accessToken: string;
}

async function call(
  connection: Connection,
  url: string,
  init?: RequestInit,
): Promise<Record<string, unknown>> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: {
        authorization: `Bearer ${connection.accessToken}`,
        ...(init?.body ? { 'content-type': 'application/json' } : {}),
      },
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    throw new ChannelError('network', true);
  }
  const read = (await response.json().catch(() => ({}))) as Record<
    string,
    unknown
  > & { error?: { code?: number } };
  if (!response.ok)
    throw new ChannelError(
      read.error?.code
        ? `meta_${String(read.error.code)}`
        : `http_${response.status}`,
      response.status === 429 || response.status >= 500,
    );
  return read;
}

const text = (value: unknown): string =>
  typeof value === 'string' ? value : '';

/** Every template of a business account. */
export async function fetchTemplates(
  connection: Connection,
  wabaId: string,
): Promise<MetaTemplate[]> {
  const fields = 'id,name,language,category,status,parameter_format,components';
  const found: MetaTemplate[] = [];
  let after: string | undefined;
  for (let page = 0; page < PAGES; page += 1) {
    const query = new URLSearchParams({
      fields,
      limit: '100',
      ...(after ? { after } : {}),
    });
    const body = await call(
      connection,
      `${connection.base}/${encodeURIComponent(wabaId)}/message_templates?${query.toString()}`,
    );
    const data = Array.isArray(body.data)
      ? (body.data as Record<string, unknown>[])
      : [];
    for (const item of data)
      found.push({
        id: text(item.id),
        name: text(item.name),
        language: text(item.language),
        category: upper(item.category),
        status: upper(item.status),
        parameterFormat:
          upper(item.parameter_format) === 'NAMED' ? 'NAMED' : 'POSITIONAL',
        components: Array.isArray(item.components)
          ? (item.components as TemplateComponent[])
          : [],
      });
    const paging = body.paging as
      { cursors?: { after?: unknown }; next?: unknown } | undefined;
    after = paging?.next ? text(paging.cursors?.after) : undefined;
    if (!after) break;
  }
  return found;
}

/** Sends a template; Meta's id for the message, whose statuses arrive by webhook. */
export async function sendTemplateMessage(
  connection: Connection,
  input: {
    readonly phoneNumberId: string;
    readonly to: string;
    readonly template: unknown;
  },
): Promise<string> {
  const body = await call(
    connection,
    `${connection.base}/${encodeURIComponent(input.phoneNumberId)}/messages`,
    {
      method: 'POST',
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: input.to,
        type: 'template',
        template: input.template,
      }),
    },
  );
  const id = (body.messages as { id?: unknown }[] | undefined)?.[0]?.id;
  if (typeof id !== 'string') throw new ChannelError('no_message_id', false);
  return id;
}
