# @nocobase/app-plugin-whatsapp

WhatsApp Business on Meta's Cloud API as a messaging platform: signed webhook, message templates, media and the connection settings form. It builds on `@nocobase/app-plugin-connections` (the `whatsapp` connection platform: sealed access token, app secret and verify token; phone number ID and business account ID; test; webhook verification and handling) and `@nocobase/app-plugin-messaging` (one `MessagingChannel` per WhatsApp connection).

## What it provides

- Server (`./server`): the `whatsapp` connection platform (capability `messaging`: switching it off stops receiving and sending), `WhatsappChannel`, `whatsappToken` (`channel(connectionId)`, `inspect`, `verifySubscription` for Meta's GET check, template copy, listing and filling, `use(business)` for the business's hooks: thread root, chat binding, non-text words, reply files, refused-files notice, chat locale, and `gateway` for a Cloud API client of the business's own, such as one that never reaches Meta), the Cloud API layer and helpers. No HTTP routes: deliveries come through the connections webhook inbox.
- Database: `whatsappTemplates`, the templates copied from Meta per connection.
- Configuration (`./server/config`): `defineWhatsappConfig()`, registered by the App as its `whatsapp` section: `graphBase` (tests) and `templateSyncMinutes` (default 60).
- Client (`./client`): the WhatsApp form on System settings › Integrations › Connections, with the setup steps for Meta's developer dashboard.
- Locales in the ten supported languages, and the Skill `skills/nocobase-app-plugin-whatsapp`.

See the Contract and "As implemented" sections of `AGENTS.md` for the design.

## Verification

```bash
pnpm --filter @nocobase/app-plugin-whatsapp lint
pnpm --filter @nocobase/app-plugin-whatsapp typecheck
pnpm --filter @nocobase/app-plugin-whatsapp test
pnpm --filter @nocobase/app-plugin-whatsapp build
```
