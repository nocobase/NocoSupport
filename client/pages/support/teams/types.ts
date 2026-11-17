// The shape the Teams connection endpoint answers (server/routes/support/teams.ts).

export interface TeamsApp {
  readonly configured: boolean;
  readonly enabled: boolean;
  readonly appId: string | null;
  readonly tenantId: string | null;
  readonly multiTenant: boolean;
  readonly fileConsent: 'notGranted' | 'consented' | 'unavailable';
  readonly lastActivityAt: string | null;
  readonly messagingPath: string;
  readonly packagePath: string;
  readonly connection: {
    readonly state: 'off' | 'connecting' | 'connected' | 'error';
    readonly error: string | null;
  };
}
