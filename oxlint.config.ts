import { createApplicationConfig } from '@nocobase/dev-config/oxlint';

export default createApplicationConfig({
  ignores: [
    '.extension-state/**',
    'client-old/**',
    'public/r/**',
    'storage/**',
    // Internal workspace packages own their lint and TypeScript configurations.
    'packages/**',
    // The NocoSolution repository's clone; see AGENTS.md.
    'nocosolution/**',
    // A shadcn primitive kept as the CLI writes it (AGENTS.md); its type assertions trip the type-aware rules.
    'client/components/ui/chart.tsx',
    // An executed migration is immutable history (AGENTS.md): even a lint comment would change its checksum.
    'database/main/migrations/202611260200_end_support_assistant_sessions.ts',
  ],
});
