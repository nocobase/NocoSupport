import type { ConnectionFormDefinition } from './registry.js';

export interface ConnectionsClientOptions {
  /** Platform forms the application registers itself, beside those platform plugins register through the token. */
  readonly forms?: readonly ConnectionFormDefinition[];
}
