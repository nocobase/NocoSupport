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
      'Optional: Nennen Sie den Studio-Benutzer, dem ein neues Issue gehört, wenn die betreffende Person kein Studio-Konto mit derselben E-Mail-Adresse hat.',
    save: 'Speichern; Testen fragt den Server, wem der Schlüssel gehört.',
  },
  form: {
    server: 'Serveradresse',
    serverHint:
      'Der Ursprung und der Anwendungspfad, unter dem die Seiten und die API von Studio liegen.',
    serverInvalid:
      'Geben Sie die Adresse des Servers ein, etwa studio.example.com/main.',
    token: 'API-Schlüssel',
    tokenHint: 'Wird verschlüsselt aufbewahrt und nie wieder angezeigt.',
    defaultOwner: 'Standardverantwortlicher',
    defaultOwnerHint:
      'Eine Studio-Benutzer-ID. Bleibt sie leer, gehört ein neues Issue der Person mit übereinstimmender E-Mail-Adresse, sonst der Person des Schlüssels.',
  },
};

export default deDE;
