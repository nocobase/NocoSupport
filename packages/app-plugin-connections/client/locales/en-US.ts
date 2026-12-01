import type { LocaleResource } from '@nocobase/i18n';

const enUS = {
  navigation: {
    integrations: 'Integrations',
    connections: 'Connections',
    connectionsDescription:
      'Credentials, state and runs of every connection to an external platform',
  },
  page: {
    title: 'Connections',
    description:
      'Each connection to an external platform: whether it works, the last error, and what it ran.',
    add: 'Add connection',
    loading: 'Loading connections…',
    loadFailed: 'The connections could not be loaded.',
    empty: 'No connections yet.',
    platformMissing: 'Platform plugin not registered',
  },
  actions: {
    retry: 'Retry',
    test: 'Test',
    runs: 'Runs',
    edit: 'Edit',
    delete: 'Delete',
    cancel: 'Cancel',
    save: 'Save',
    close: 'Close',
  },
  columns: {
    name: 'Name',
    platform: 'Platform',
    state: 'State',
    lastError: 'Last error',
    checkedAt: 'Checked',
    actions: 'Actions',
  },
  state: {
    disabled: 'Disabled',
    ok: 'Working',
    error: 'Error',
    off: 'Not checked',
    pausedUntil: 'Paused until {{time}}',
  },
  test: {
    succeeded: 'The connection works.',
    failed: 'The connection test failed.',
    skipped: 'Another run is under way; try again shortly.',
  },
  form: {
    createTitle: 'Add connection',
    editTitle: 'Edit connection',
    platform: 'Platform',
    choosePlatform: 'Choose a platform',
    platformRequired: 'Choose a platform.',
    name: 'Name',
    nameRequired: 'Enter a name.',
    enabled: 'Enabled',
    noForm:
      'The plugin for this platform adds no settings form here, so only the name and whether it is enabled can be changed.',
    saved: 'Connection saved.',
    saveFailed: 'The connection could not be saved.',
    forbidden: 'You may not change connections.',
    invalidSettings: 'Some settings are not valid.',
    secretsNotConfigured:
      'Secret keys are not configured on the server (SECRETS_KEYS), so credentials cannot be saved.',
    secretUnavailable:
      'The saved credentials cannot be opened with the configured keys. Enter them again.',
  },
  secret: {
    set: 'Set',
    notSet: 'Not set',
    cleared: 'Will be cleared',
    keepPlaceholder: 'Saved. Leave empty to keep it.',
    clear: 'Clear',
    undoClear: 'Keep',
  },
  runs: {
    title: 'Runs of {{name}}',
    description: 'The most recent tests, syncs and pulls, kept for 30 days.',
    loadFailed: 'The runs could not be loaded.',
    empty: 'Nothing has run yet.',
    kind: 'Kind',
    state: 'State',
    startedAt: 'Started',
    detail: 'Result',
    states: {
      running: 'Running',
      succeeded: 'Succeeded',
      failed: 'Failed',
      skipped: 'Skipped',
    },
  },
  delete: {
    title: 'Delete {{name}}?',
    description:
      'The connection, its saved credentials, its runs and its webhook inbox are removed. This cannot be undone.',
    done: 'Connection deleted.',
    failed: 'The connection could not be deleted.',
  },
};

/**
 * English is the source of truth for this plugin's locale shape.
 */
export type ConnectionsResource = LocaleResource<typeof enUS>;

export default enUS;
