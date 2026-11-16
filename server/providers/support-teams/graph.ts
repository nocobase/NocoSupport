import { decodeJwt } from 'jose';

import type { ChatFileRef } from '../support-im/files.js';
import { readChatFile } from '../support-im/files.js';
import {
  TeamsApiError,
  type TeamsCredentials,
  type TeamsEndpoints,
} from './gateway.js';

const GRAPH = 'https://graph.microsoft.com/v1.0';
const SCOPE = 'https://graph.microsoft.com/.default';
const TEN_MINUTES = 10 * 60_000;
const part = encodeURIComponent;

interface DriveItem {
  readonly id: string;
  readonly name: string;
  readonly webUrl: string;
  readonly size?: number;
  readonly file?: { readonly mimeType?: string };
  readonly parentReference?: { readonly driveId?: string };
}

export type FileConsent = 'notGranted' | 'consented' | 'unavailable';
export interface FileChannel {
  readonly teamId: string;
  readonly channelId: string;
}

/** Graph is separate from Bot Framework: tenant authority, audience and cached token must never be shared. */
export class TeamsGraph {
  private token: { value: string; selected: boolean; until: number } | null =
    null;
  private readonly folders = new Map<
    string,
    { item: DriveItem; until: number }
  >();

  constructor(
    private readonly credentials: TeamsCredentials,
    private readonly endpoints: TeamsEndpoints,
  ) {}

  private async request(
    url: string,
    init: RequestInit = {},
  ): Promise<Response> {
    try {
      return await fetch(url, {
        redirect: 'manual',
        ...init,
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new TeamsApiError(
        0,
        'UNREACHABLE',
        'Microsoft Graph could not be reached.',
      );
    }
  }

  private async signIn() {
    if (this.token && Date.now() < this.token.until) return this.token;
    if (
      !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(
        this.credentials.tenantId,
      )
    )
      return { value: '', selected: false, until: 0 };
    const response = await this.request(
      `${this.endpoints.loginUrl ?? 'https://login.microsoftonline.com'}/${part(this.credentials.tenantId)}/oauth2/v2.0/token`,
      {
        method: 'POST',
        body: new URLSearchParams({
          client_id: this.credentials.appId,
          client_secret: this.credentials.appSecret,
          grant_type: 'client_credentials',
          scope: SCOPE,
        }),
      },
    );
    const answer = (await response.json()) as {
      access_token?: string;
      expires_in?: number;
    };
    if (!response.ok || !answer.access_token)
      throw new TeamsApiError(
        response.status,
        'GRAPH_SIGN_IN_FAILED',
        'Graph sign-in failed.',
      );
    let selected = false;
    // The token came directly from Microsoft's HTTPS token endpoint, not from an incoming request.
    try {
      const roles = decodeJwt(answer.access_token).roles;
      selected = Array.isArray(roles) && roles.includes('Sites.Selected');
    } catch {
      /* Opaque tokens cannot establish consent. */
    }
    this.token = {
      value: answer.access_token,
      selected,
      until: Date.now() + ((answer.expires_in ?? 3600) - 300) * 1000,
    };
    return this.token;
  }

  /** Delivery paths propagate temporary token failures instead of treating them as denied consent. */
  async hasConsent(): Promise<boolean> {
    return (await this.signIn()).selected;
  }

  async consent(): Promise<FileConsent> {
    try {
      return (await this.hasConsent()) ? 'consented' : 'notGranted';
    } catch {
      return 'unavailable';
    }
  }

  private async call(path: string, init: RequestInit = {}) {
    const token = await this.signIn();
    if (!token.selected)
      throw new TeamsApiError(
        403,
        'SITES_SELECTED_REQUIRED',
        'Selected-site consent is required.',
      );
    const response = await this.request(
      `${this.endpoints.graphUrl ?? GRAPH}${path}`,
      {
        ...init,
        headers: { ...init.headers, authorization: `Bearer ${token.value}` },
      },
    );
    if (!response.ok && response.status !== 302) {
      await response.body?.cancel();
      throw new TeamsApiError(
        response.status,
        `GRAPH_${response.status}`,
        'Graph refused this file operation.',
      );
    }
    return response;
  }

  /** Never accept credentials in a URL or turn a message's arbitrary URL into a direct HTTP request. */
  private sharepointUrl(value: string): URL {
    const url = new URL(value);
    const testOrigin = this.endpoints.graphUrl
      ? new URL(this.endpoints.graphUrl).origin
      : undefined;
    if (
      url.username ||
      url.password ||
      !(
        testOrigin === url.origin ||
        (url.protocol === 'https:' &&
          !url.port &&
          /\.sharepoint\.com$/i.test(url.hostname))
      )
    )
      throw new TeamsApiError(
        400,
        'FILE_URL_REFUSED',
        'Not a SharePoint file URL.',
      );
    return url;
  }

  private async json<T>(path: string): Promise<T> {
    return (await this.call(path)).json() as Promise<T>;
  }

  async references(
    channel: FileChannel,
    rootId: string,
    activityId: string,
  ): Promise<ChatFileRef[]> {
    const path =
      `/teams/${part(channel.teamId)}/channels/${part(channel.channelId)}/messages/${part(rootId)}` +
      (rootId !== activityId ? `/replies/${part(activityId)}` : '');
    const message = await this.json<{
      attachments?: {
        contentType?: string;
        contentUrl?: string;
        name?: string;
      }[];
    }>(path);
    return (message.attachments ?? [])
      .filter((file) => file.contentType === 'reference')
      .map((file) => ({
        url: file.contentUrl ?? '',
        name: file.name ?? 'file',
      }));
  }

  private async folder(channel: FileChannel): Promise<DriveItem> {
    const key = `${channel.teamId}/${channel.channelId}`;
    const known = this.folders.get(key);
    if (known && Date.now() < known.until) return known.item;
    const item = await this.json<DriveItem>(
      `/teams/${part(channel.teamId)}/channels/${part(channel.channelId)}/filesFolder`,
    );
    if (!item.id || !item.parentReference?.driveId)
      throw new TeamsApiError(
        400,
        'FILE_FOLDER_UNKNOWN',
        'The channel has no file folder.',
      );
    this.sharepointUrl(item.webUrl);
    this.folders.set(key, { item, until: Date.now() + TEN_MINUTES });
    return item;
  }

  private async locate(
    value: string,
    channel: FileChannel,
  ): Promise<DriveItem> {
    const url = this.sharepointUrl(value);
    try {
      return await this.json<DriveItem>(
        `/shares/u!${Buffer.from(url.href).toString('base64url')}/driveItem`,
      );
    } catch (error) {
      if (
        !(error instanceof TeamsApiError) ||
        ![403, 404].includes(error.status)
      )
        throw error;
      // Some tenants do not allow shares resolution for Selected scopes. Fall back only inside this channel's folder.
      const folder = await this.folder(channel);
      const base = this.sharepointUrl(folder.webUrl);
      const prefix = base.pathname.replace(/\/$/, '') + '/';
      if (url.origin !== base.origin || !url.pathname.startsWith(prefix))
        throw error;
      const parts = decodeURIComponent(url.pathname.slice(prefix.length)).split(
        '/',
      );
      if (
        parts.some(
          (name) =>
            !name || name === '.' || name === '..' || name.includes('\\'),
        )
      )
        throw error;
      return this.json<DriveItem>(
        `/drives/${part(folder.parentReference!.driveId!)}/items/${part(folder.id)}:/${parts.map(part).join('/')}`,
      );
    }
  }

  async download(
    ref: ChatFileRef,
    channel: FileChannel,
    maxBytes: number,
  ): Promise<File> {
    const item = await this.locate(ref.url, channel);
    if ((item.size ?? 0) > maxBytes) throw new Error('FILE_TOO_LARGE');
    if (!item.file || !item.id || !item.parentReference?.driveId)
      throw new Error('FILE_NOT_FETCHED');
    const response = await this.call(
      `/drives/${part(item.parentReference.driveId)}/items/${part(item.id)}/content`,
    );
    let content = response;
    if (response.status === 302) {
      const location = response.headers.get('location') ?? '';
      await response.body?.cancel();
      const url = new URL(location);
      const testOrigin = this.endpoints.graphUrl
        ? new URL(this.endpoints.graphUrl).origin
        : undefined;
      if (
        url.username ||
        url.password ||
        !(
          url.origin === testOrigin ||
          (url.protocol === 'https:' &&
            !url.port &&
            /\.(?:sharepoint\.com|sharepointonline\.com|1drv\.com)$/i.test(
              url.hostname,
            ))
        )
      )
        throw new Error('FILE_NOT_FETCHED');
      // Pre-authenticated download URLs get no Graph token and no further redirects.
      content = await this.request(url.href); // A second redirect is rejected by readChatFile, never followed.
    }
    return new File(
      [new Uint8Array(await readChatFile(content, maxBytes))],
      item.name || ref.name,
      { type: item.file.mimeType ?? 'application/octet-stream' },
    );
  }

  /** A deterministic application-owned target prevents copies when an upload succeeded but its response was lost. */
  async upload(
    channel: FileChannel,
    name: string,
    bytes: Uint8Array,
  ): Promise<string> {
    if (bytes.length > 250 * 1024 * 1024)
      throw new TeamsApiError(
        413,
        'FILE_TOO_LARGE',
        'File exceeds the simple upload limit.',
      );
    const folder = await this.folder(channel);
    const path = `/drives/${part(folder.parentReference!.driveId!)}/items/${part(folder.id)}:/${part(name)}`;
    let item: DriveItem;
    try {
      item = await this.json<DriveItem>(path);
    } catch (error) {
      if (!(error instanceof TeamsApiError) || error.status !== 404)
        throw error;
      item = (await (
        await this.call(`${path}:/content`, {
          method: 'PUT',
          headers: { 'content-type': 'application/octet-stream' },
          body: new Uint8Array(bytes),
        })
      ).json()) as DriveItem;
    }
    return this.sharepointUrl(item.webUrl).href;
  }
}
