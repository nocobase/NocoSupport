// The plugin's public client surface. The default export is the registration factory an application lists in its
// client/plugins.ts; platform plugins register their connection forms through `connectionFormsToken`.
export { default } from './plugin.js';
export type { ConnectionsClientOptions } from './options.js';
export {
  connectionFormsToken,
  DefaultConnectionFormRegistry,
  type ConnectionFormDefinition,
  type ConnectionFormProps,
  type ConnectionFormRegistry,
  type ConnectionFormTitle,
  type ConnectionSecretsDraft,
} from './registry.js';
export {
  ConnectionSecretInput,
  type ConnectionSecretInputProps,
} from './components/secret-input.js';
export { CONNECTIONS_NS } from './constants.js';
export type {
  ConnectionPlatformView,
  ConnectionRunView,
  ConnectionView,
} from './types.js';
