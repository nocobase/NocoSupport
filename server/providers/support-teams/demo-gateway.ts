import { randomUUID } from 'node:crypto';

import {
  TeamsApiError,
  TeamsGateway,
  TeamsGraph,
  type FileConsent,
  type TeamsFileRef,
  type TeamsMember,
} from '@nocobase/app-plugin-teams/server';

// The demo's Teams bot: its credentials are sealed like real ones but never sent to Microsoft, and its clients answer
// every call locally (`teamsToken.use({ gateway, graph })` in `server/providers/support-teams.ts`).

/** A made-up Azure Bot: the app and tenant are GUIDs, as the connection's settings require. */
export const DEMO_TEAMS_APP_ID = 'd3a0d3a0-5e0f-4c1a-9b2e-7e57c0ffee01';
export const DEMO_TEAMS_TENANT_ID = 'd3a0d3a0-7e4a-4a7b-8c9d-0123456789ab';
export const DEMO_TEAMS_SECRET = 'perchwood-demo-teams-secret';
/** The bot's own id in a channel, as Teams writes one: `28:` and its app id. */
export const DEMO_TEAMS_BOT_ID = `28:${DEMO_TEAMS_APP_ID}`;

const credentials = {
  appId: DEMO_TEAMS_APP_ID,
  appSecret: DEMO_TEAMS_SECRET,
  tenantId: DEMO_TEAMS_TENANT_ID,
  multiTenant: false,
};

/** Signs in and posts locally, without a Bot Framework request. */
export class DemoTeamsGateway extends TeamsGateway {
  constructor() {
    super(credentials, {});
  }

  override signIn(): Promise<string> {
    return Promise.resolve('perchwood-demo-teams-token');
  }
  override image(): Promise<Uint8Array> {
    return Promise.reject(
      new TeamsApiError(404, 'DEMO_NOT_AVAILABLE', 'The demo holds no files.'),
    );
  }
  override member(): Promise<TeamsMember> {
    return Promise.resolve({ name: null, tenantId: null, guest: false });
  }
  override graphTeamId(_serviceUrl: string, teamId: string): Promise<string> {
    return Promise.resolve(teamId);
  }
  override channelName(): Promise<string | null> {
    return Promise.resolve(null);
  }
  override post(): Promise<string> {
    return Promise.resolve(demoTeamsActivityId());
  }
}

/** The demo bot's Graph: consent granted, no documents, uploads kept nowhere. */
export class DemoTeamsGraph extends TeamsGraph {
  constructor() {
    super(credentials, {});
  }

  override hasConsent(): Promise<boolean> {
    return Promise.resolve(true);
  }
  override consent(): Promise<FileConsent> {
    return Promise.resolve('consented');
  }
  override references(): Promise<TeamsFileRef[]> {
    return Promise.resolve([]);
  }
  override download(): Promise<File> {
    return Promise.reject(new Error('FILE_NOT_FETCHED'));
  }
  override upload(): Promise<string> {
    return Promise.resolve(
      `https://perchwood.demo.example/teams/files/${randomUUID()}`,
    );
  }
}

let lastActivity = 0;
/** An activity id as Teams gives one (milliseconds), distinct even within one millisecond. */
export function demoTeamsActivityId(): string {
  lastActivity = Math.max(Date.now(), lastActivity + 1);
  return String(lastActivity);
}
