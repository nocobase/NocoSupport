// The package an administrator uploads to Teams so the bot can be added to a team: its manifest and two icons.

import { zipSync } from 'fflate';

const MANIFEST_VERSION = '1.19';
const ACCENT = '#1E40AF';
/** The icons are a plain speech bubble, which an administrator can replace in the Teams Developer Portal. */
const COLOR_ICON = [
  'iVBORw0KGgoAAAANSUhEUgAAAMAAAADACAYAAABS3GwHAAACb0lEQVR42u3TQRHDMBAEwUUSLGFsiAkJPWxPb9UQkK73+V4/qdo8',
  'ggCQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQ',
  'AJAAkACQAJAAkACQAJAAkACQAJAAkDIA7MwAcPT2Ugxz+FaGMMdvZQRz/FZGMMdvZQRz/FZGMMdvZQQAGACO36oIADAAHL9VEQBg',
  'AABgADh+CyIAwAAAwAAAwAAAwAAAwAAAwAAAwAAAwAAAwAAAwAAAwAAAwAAAwAAAwAAAwAAAwAAAwAAAwAAAAAAAAAAAAAAAAAAA',
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwAAAwAAAwAAAwAAAwAAAwAAAwAAAwAAAwAAAw',
  'AAAwAAAwAAAwAJ4OAALHD4ABAIABAIAB0AMAgeMHwAAoA4DA8QNgAJQBQOD48wAgcPx5ABA4/jwACBx/HgAIDh8AEBw+AEA4eABu',
  'CaL4zgAA4PgBaANwZABkATgwALIAHBcAWQAOC4AsAEcFQBKAYwIgC8AhAZAF4IgAyAJwQABkATgeALIAHA4AWQCOBoAsAAcDQBaA',
  'YwEgC8ChAJAE4EAAyAJwHABkATgMALIAHAUAWQAOAoAsAMcAQBaAQwAgC8ARAJAF4ACUBeDzlQUgASABIAA8ggCQAJAAkACQAJAA',
  'kACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQjvcH5Wi9O3BE5coAAAAASUVO',
  'RK5CYII=',
].join('');
const OUTLINE_ICON = [
  'iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAASElEQVR42u3WwQkAMAhD0ey/tB2h0ATF8gOefaeoqkqTIwAAAGwB',
  'vCYCcGMBUgEAAACAvYDxKr5BWs9xfLkD0BSAlwwAgP8AB/Ae4sbs7D73AAAAAElFTkSuQmCC',
].join('');

export function teamsManifest(input: {
  readonly appId: string;
  readonly origin: string;
}): Record<string, unknown> {
  return {
    $schema: `https://developer.microsoft.com/json-schemas/teams/v${MANIFEST_VERSION}/MicrosoftTeams.schema.json`,
    manifestVersion: MANIFEST_VERSION,
    version: '1.1.0',
    id: input.appId,
    developer: {
      name: 'Support',
      websiteUrl: input.origin,
      privacyUrl: input.origin,
      termsOfUseUrl: input.origin,
    },
    name: { short: 'Support', full: 'Customer support' },
    description: {
      short: 'Open and follow support tickets from a channel.',
      full: 'Mention the bot in a channel to open a support ticket. What is written in its thread joins the ticket, and support replies there.',
    },
    icons: { color: 'color.png', outline: 'outline.png' },
    accentColor: ACCENT,
    bots: [
      {
        botId: input.appId,
        scopes: ['team'],
        isNotificationOnly: false,
        supportsFiles: false,
      },
    ],
    validDomains: [],
    // So that writing in a ticket's thread needs no mention. A team's owner agrees to it when adding the app.
    webApplicationInfo: {
      id: input.appId,
      resource: 'https://RscBasedStoreApp',
    },
    authorization: {
      permissions: {
        resourceSpecific: [
          { name: 'ChannelMessage.Read.Group', type: 'Application' },
          { name: 'File.Read.Group', type: 'Application' },
        ],
      },
    },
  };
}

export function teamsAppPackage(input: {
  readonly appId: string;
  readonly origin: string;
}): Uint8Array {
  return zipSync({
    'manifest.json': new TextEncoder().encode(
      JSON.stringify(teamsManifest(input), null, 2),
    ),
    'color.png': Buffer.from(COLOR_ICON, 'base64'),
    'outline.png': Buffer.from(OUTLINE_ICON, 'base64'),
  });
}
