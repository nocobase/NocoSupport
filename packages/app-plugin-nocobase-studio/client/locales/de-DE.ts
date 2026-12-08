import type { StudioResource } from './en-US.js';

const deDE: StudioResource = {
  connection: {
    title: 'NocoBase Studio',
    description:
      'NocoBase Studio-Issues, denen Datensätze folgen können: Titel, Beschreibung und Status jedes Issues werden alle paar Minuten aus Studio gelesen, da Studio keine Webhooks sendet.',
  },
  capabilities: {
    issues: 'Issues verfolgen und neue in einem Projekt anlegen.',
  },
  setup: {
    key: 'Erstellen Sie in Studio unter Settings › API keys einen API-Schlüssel. Der Schlüssel einer Person eröffnet Issues als diese Person; ein Organisationsschlüssel benötigt unten einen Standardverantwortlichen.',
    server:
      'Geben Sie die Adresse des Studio-Servers mit dem Anwendungspfad ein, etwa studio.example.com/main.',
    owner:
      'Optional: Geben Sie die Benutzer-ID des Studio-Benutzers ein, dem ein neues Issue gehört, wenn die betreffende Person kein Studio-Konto mit derselben E-Mail-Adresse hat; bleibt sie leer, gehört es der Person des Schlüssels.',
    save: 'Speichern; Testen fragt den Server, wem der Schlüssel gehört.',
  },
  form: {
    server: 'Serveradresse',
    serverInvalid:
      'Geben Sie die Adresse des Servers ein, etwa studio.example.com/main.',
    token: 'API-Schlüssel',
    defaultOwner: 'Standardverantwortlicher',
  },
};

export default deDE;
