# Database

`migrations/` creates the plugin's one table, `whatsappTemplates`: the message templates of each connection's WhatsApp Business Account as last copied from Meta, by `connectionId`. A connection's settings and secrets are a row of `connections` (`@nocobase/app-plugin-connections`), and its conversations are rows of the messaging tables (`@nocobase/app-plugin-messaging`). The plugin has no seeds.

Migration names carry `whatsapp` so they stay unique across the installing application. A merged migration is never edited; a later change is a new migration.
