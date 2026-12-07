import type { LocaleResource } from '@nocobase/i18n';

const enUS = {
  connection: {
    title: 'NocoBase Studio',
    description:
      'NocoBase Studio issues that records can follow: each one’s title, description and state are read from Studio every few minutes, since Studio sends no webhooks.',
  },
  capabilities: {
    issues: 'Follow issues and open new ones in a project.',
  },
  setup: {
    key: 'In Studio, make an API key under Settings › API keys. A person’s key opens issues as that person; an organization key needs a default owner below.',
    server:
      'Enter the Studio server’s address with its application path, such as studio.example.com/main.',
    owner:
      'Optionally, name the Studio user who owns a new issue when the person it is for has no Studio account with the same email.',
    save: 'Save; Test asks the server who the key is.',
  },
  form: {
    server: 'Server address',
    serverHint:
      'The origin and the application path, under which Studio’s pages and its API are.',
    serverInvalid:
      'Write the server’s address, such as studio.example.com/main.',
    token: 'API key',
    tokenHint: 'Kept sealed; it is never shown again.',
    defaultOwner: 'Default owner',
    defaultOwnerHint:
      'A Studio user id. Left empty, a new issue is owned by the person whose email matches, else by the key’s own person.',
  },
};

/**
 * English is the source of truth for this plugin's locale shape.
 */
export type StudioResource = LocaleResource<typeof enUS>;

export default enUS;
