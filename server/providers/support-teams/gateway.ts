import { readChatFile } from '../support-im/files.js';
// Everything this application asks of Microsoft, in one place, over its documented REST API rather than an SDK: the Bot
// Framework SDK is no longer maintained, its successors are built around their own web servers, and this needs four calls.
// Microsoft has no outbound connection for Teams, so activities arrive at a public address and are proved by their token.

import { createRemoteJWKSet, jwtVerify } from 'jose';

import { fitMessage } from './content.js';

export const TEAMS_UNREACHABLE = 'UNREACHABLE';
const LOGIN_URL = 'https://login.microsoftonline.com';
const KEYS_URL = 'https://login.botframework.com/v1/.well-known/keys';
const ISSUER = 'https://api.botframework.com';
const SCOPE = 'https://api.botframework.com/.default';
const CLOCK_SKEW_SECONDS = 300;
const TIMEOUT_MS = 15_000;
/** The tenant a bot made as multi-tenant signs in through. */
const MULTI_TENANT_AUTHORITY = 'botframework.com';
const RENEW_BEFORE_MS = 5 * 60_000;

export class TeamsApiError extends Error {
  constructor(
    /** The HTTP status; 0 when nothing answered. */
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export interface TeamsCredentials {
  readonly appId: string;
  readonly appSecret: string;
  readonly tenantId: string;
  readonly multiTenant: boolean;
}

export interface TeamsMember {
  readonly name: string | null;
  readonly tenantId: string | null;
  readonly guest: boolean;
}

export interface TeamsEndpoints {
  readonly loginUrl?: string;
  readonly keysUrl?: string;
  /** The Graph API base, only overridden by an isolated test server. */
  readonly graphUrl?: string;
}

export class TeamsInboundVerifier {
  private readonly keys: ReturnType<typeof createRemoteJWKSet>;

  constructor(endpoints: TeamsEndpoints) {
    this.keys = createRemoteJWKSet(new URL(endpoints.keysUrl ?? KEYS_URL));
  }

  /** Whether a request's token was signed by the Bot Framework, for this bot, and about this service address. */
  async verify(input: {
    readonly authorization: string | undefined;
    readonly appId: string;
    readonly serviceUrl: string;
  }): Promise<boolean> {
    const token = /^Bearer (.+)$/.exec(input.authorization ?? '')?.[1];
    if (!token) return false;
    try {
      const { payload } = await jwtVerify(token, this.keys, {
        issuer: ISSUER,
        audience: input.appId,
        clockTolerance: CLOCK_SKEW_SECONDS,
        algorithms: ['RS256'],
      });
      const claimed = payload.serviceurl ?? payload.serviceUrl;
      return (
        typeof claimed === 'string' &&
        claimed.replace(/\/$/, '') === input.serviceUrl.replace(/\/$/, '')
      );
    } catch {
      return false;
    }
  }
}

export class TeamsGateway {
  private token: { value: string; until: number } | null = null;
  private readonly graphTeams = new Map<
    string,
    { id: string; until: number }
  >();

  constructor(
    private readonly credentials: TeamsCredentials,
    private readonly endpoints: TeamsEndpoints,
  ) {}

  private async request(url: string, init: RequestInit): Promise<Response> {
    try {
      return await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      throw new TeamsApiError(
        0,
        TEAMS_UNREACHABLE,
        error instanceof Error
          ? error.message
          : 'Microsoft could not be reached.',
      );
    }
  }

  /** Signs the bot in, which proves its ID and secret. */
  async signIn(): Promise<string> {
    if (this.token && Date.now() < this.token.until) return this.token.value;
    const { appId, appSecret, tenantId, multiTenant } = this.credentials;
    const authority = multiTenant ? MULTI_TENANT_AUTHORITY : tenantId;
    const response = await this.request(
      `${this.endpoints.loginUrl ?? LOGIN_URL}/${encodeURIComponent(authority)}/oauth2/v2.0/token`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'client_credentials',
          client_id: appId,
          client_secret: appSecret,
          scope: SCOPE,
        }),
      },
    );
    const answer = (await response.json().catch(() => ({}))) as {
      access_token?: string;
      expires_in?: number;
      error?: string;
      error_codes?: number[];
    };
    if (!response.ok || !answer.access_token)
      throw new TeamsApiError(
        response.status,
        answer.error_codes?.[0]
          ? `AADSTS${answer.error_codes[0]}`
          : (answer.error ?? `HTTP_${response.status}`),
        'Microsoft refused the sign-in.',
      );
    this.token = {
      value: answer.access_token,
      until: Date.now() + (answer.expires_in ?? 3600) * 1000 - RENEW_BEFORE_MS,
    };
    return this.token.value;
  }

  private assertServiceUrl(serviceUrl: string): string {
    // Only a signed activity brings one, but the bot's token goes to it, so never in the clear outside tests.
    if (!this.endpoints.loginUrl && !serviceUrl.startsWith('https://'))
      throw new TeamsApiError(400, 'INSECURE_SERVICE_URL', serviceUrl);
    return serviceUrl.replace(/\/$/, '');
  }

  private async call<T>(
    serviceUrl: string,
    path: string,
    init: RequestInit = {},
  ): Promise<T> {
    const base = this.assertServiceUrl(serviceUrl);
    const token = await this.signIn();
    const response = await this.request(`${base}${path}`, {
      ...init,
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
    });
    if (!response.ok) {
      const answer = (await response.json().catch(() => ({}))) as {
        error?: { code?: string; message?: string };
      };
      throw new TeamsApiError(
        response.status,
        answer.error?.code ?? `HTTP_${response.status}`,
        answer.error?.message ?? `Teams answered ${response.status}.`,
      );
    }
    return (await response.json()) as T;
  }

  /** The bot token belongs only on a download under the signed activity's serviceUrl. Never follow redirects. */
  async image(
    serviceUrl: string,
    url: string,
    maxBytes: number,
  ): Promise<Uint8Array> {
    const base = new URL(`${this.assertServiceUrl(serviceUrl)}/`);
    const target = new URL(url);
    if (
      target.origin !== base.origin ||
      !target.pathname.startsWith(base.pathname) ||
      target.username ||
      target.password
    )
      throw new Error('FILE_NOT_FETCHED');
    return readChatFile(
      await this.request(target.href, {
        headers: { authorization: `Bearer ${await this.signIn()}` },
        redirect: 'error',
      }),
      maxBytes,
    );
  }

  /**
   * Who someone is, including which organization they come from, asked of each place they may be listed in turn: someone
   * outside the team, in a channel shared with it, is on the channel's list and not the team's.
   */
  async member(
    serviceUrl: string,
    scopes: readonly string[],
    memberId: string,
  ): Promise<TeamsMember> {
    let answer: { name?: string; tenantId?: string; userRole?: string } | null =
      null;
    let failure: unknown;
    for (const scope of scopes) {
      try {
        answer = await this.call(
          serviceUrl,
          `/v3/conversations/${encodeURIComponent(scope)}/members/${encodeURIComponent(memberId)}`,
        );
        break;
      } catch (error) {
        failure = error;
      }
    }
    if (!answer) throw failure;
    return {
      name: answer.name ?? null,
      tenantId: answer.tenantId ?? null,
      guest: answer.userRole === 'guest',
    };
  }

  /** Bot Framework team IDs are not the Entra group IDs Graph requires. */
  async graphTeamId(serviceUrl: string, teamId: string): Promise<string> {
    if (/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(teamId))
      return teamId;
    const known = this.graphTeams.get(teamId);
    if (known && known.until > Date.now()) return known.id;
    const team = await this.call<{ aadGroupId?: string }>(
      serviceUrl,
      `/v3/teams/${encodeURIComponent(teamId)}`,
    );
    if (!team.aadGroupId)
      throw new TeamsApiError(
        400,
        'TEAM_GROUP_UNKNOWN',
        'The team has no Entra group ID.',
      );
    this.graphTeams.set(teamId, {
      id: team.aadGroupId,
      until: Date.now() + 10 * 60_000,
    });
    return team.aadGroupId;
  }

  /** What a channel is called: its team's name, and the channel's own, which General does not have. */
  async channelName(
    serviceUrl: string,
    teamId: string,
    channelId: string,
  ): Promise<string | null> {
    const team = await this.call<{ name?: string }>(
      serviceUrl,
      `/v3/teams/${encodeURIComponent(teamId)}`,
    );
    const { conversations = [] } = await this.call<{
      conversations?: readonly { id: string; name?: string | null }[];
    }>(serviceUrl, `/v3/teams/${encodeURIComponent(teamId)}/conversations`);
    const channel = conversations.find(({ id }) => id === channelId)?.name;
    return [team.name, channel ?? 'General'].filter(Boolean).join(' / ');
  }

  /**
   * Posts into a conversation, whose id names the thread, in Markdown. It sets no mention entity, so a reply pings nobody.
   * Teams has no idempotency key, so a lost answer can repeat a message on retry.
   */
  async post(input: {
    readonly serviceUrl: string;
    readonly conversationId: string;
    readonly text: string;
    readonly image?: {
      readonly name: string;
      readonly mimeType: string;
      readonly bytes: Uint8Array;
    };
  }): Promise<string> {
    const answer = await this.call<{ id?: string }>(
      input.serviceUrl,
      `/v3/conversations/${encodeURIComponent(input.conversationId)}/activities`,
      {
        method: 'POST',
        body: JSON.stringify({
          type: 'message',
          textFormat: 'markdown',
          text: fitMessage(input.text),
          ...(input.image
            ? {
                attachments: [
                  {
                    contentType: input.image.mimeType,
                    contentUrl: `data:${input.image.mimeType};base64,${Buffer.from(input.image.bytes).toString('base64')}`,
                    name: input.image.name,
                  },
                ],
              }
            : {}),
        }),
      },
    );
    return answer.id ?? '';
  }
}
