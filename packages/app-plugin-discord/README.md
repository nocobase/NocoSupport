# @nocobase/app-plugin-discord

Discord as a messaging platform: Gateway connection, threads, attachments and the connection settings form. It builds on `@nocobase/app-plugin-connections` (the `discord` connection platform: sealed bot token, staff role IDs, test, Gateway start and stop) and `@nocobase/app-plugin-messaging` (one `MessagingChannel` per Discord connection).

## What it provides

- Server (`./server`): the `discord` connection platform, `DiscordChannel`, `discordToken` (`channel(connectionId)`, `client(connectionId)`, `inspect(botToken)`, `use(business)` for the business's hooks: demo gateway, reply files, refused-files notice, received-file policy, chat locale), `DiscordGateway` and helpers. No HTTP routes.
- Configuration (`./server/config`): `defineDiscordConfig()`, registered by the App as its `discord` section: `gateway` (`DISCORD_GATEWAY`, on by default) and `apiUrl` (tests).
- Client (`./client`): the Discord form on System settings › Integrations › Connections, with the setup steps for the Discord developer portal; Discord's word for a thread on messaging's Chats tab.
- Locales in the ten supported languages, and the Skill `skills/nocobase-app-plugin-discord`.

See the Contract and "As implemented" sections of `AGENTS.md` for the design.

## Adding UI components

Run shadcn from this plugin's directory. `components.json`, the generation stylesheet and tooling are included for every plugin with client code.

```bash
pnpm exec shadcn add @nocobase/permission-editor --dry-run
pnpm exec shadcn add @nocobase/permission-editor
```

Keep the generated `#components/*` imports: `package.json#imports` resolves development sources, and `publishConfig.imports` binds every published condition to `dist/client`. Review added client value dependencies and declare them as peers, keep exported types explicit for declarations, and run this plugin's checks before rendering it in the consuming application.

## Verification

```bash
pnpm --filter @nocobase/app-plugin-discord lint
pnpm --filter @nocobase/app-plugin-discord typecheck
pnpm --filter @nocobase/app-plugin-discord test
pnpm --filter @nocobase/app-plugin-discord build
```
