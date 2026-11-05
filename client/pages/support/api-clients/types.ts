// The shapes the API access endpoints answer (server/routes/support/api-clients.ts).

export interface ApiClient {
  readonly id: string;
  readonly name: string;
  readonly company: { readonly id: string; readonly name: string };
  readonly keyStart: string | null;
  readonly lastUsedAt: string | null;
  readonly createdAt: string;
  readonly revokedAt: string | null;
}

export interface IssuedApiClient {
  readonly client: ApiClient;
  /** The key, this once; null when a repeated request found the access already created. */
  readonly secret: string | null;
}

export interface ApiClientsOutletContext {
  /** Refreshes the list in the background. */
  readonly reload: () => void;
  /** Shows a key just issued, the one time it can be read. */
  readonly showSecret: (issued: IssuedApiClient) => void;
}
