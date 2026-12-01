import type { ConnectionFormDefinition } from './registry.js';

export interface ConnectionsClientOptions {
  /** Platform forms the application registers itself, beside those platform plugins register through the token. */
  readonly forms?: readonly ConnectionFormDefinition[];
  /**
   * `false` leaves out the Integrations category and the page's route, for an application that routes `ConnectionsPage`
   * itself, such as inside a settings module of its own. It keeps the route name `connectionsSettings`, so stored page
   * grants still apply, and the page's `authz`.
   */
  readonly routes?: false;
}
