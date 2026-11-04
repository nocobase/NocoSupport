import { vi } from 'vitest';

// Application change, for this application's size: from 0.1.0-beta.13 the Foundation plugin scans the whole source tree
// with the TypeScript parser on the first start of a database, on the main thread, and closing waits for it. Every test
// application starts on an empty database, so each one took over a minute (about 70 seconds here, against a few before).
// Nothing in these suites reads the scan's result, and no option turns it off, so test applications skip that one step;
// the plugin's routes, migrations and registration stay real.
vi.mock('@nocobase/app-plugin-foundation/server', async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import('@nocobase/app-plugin-foundation/server')
    >();
  const plugin = actual.default as unknown as {
    readonly serviceProviders: readonly (new (...args: never[]) => {
      start?(): Promise<void>;
    })[];
  };
  return {
    ...actual,
    default: {
      ...plugin,
      serviceProviders: plugin.serviceProviders.map(
        (Provider) =>
          class extends Provider {
            override async start(): Promise<void> {
              // The scan's only trigger at startup.
            }
          },
      ),
    },
  };
});
