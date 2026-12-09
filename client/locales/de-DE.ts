// German copy of the application's own user interface text.
import inbox from '../extensions/nocobase-inbox/locales/de-DE.js';
import fileUi from '../extensions/nocobase-file-component-ui/locales/de-DE.js';
import type { AppResource } from './en-US.js';
import system from './template/de-DE.js';

const deDE: AppResource = {
  languageNames: {
    simplifiedChinese: 'Chinesisch (vereinfacht)',
    traditionalChinese: 'Chinesisch (traditionell)',
  },
  loginActivity: {
    heading: 'Jedes Ticket, gemeinsam von Menschen und Agent aufgefangen',
    description:
      'Kunden schreiben über jeden Kanal; der Agent bestätigt, ordnet ein, untersucht und entwirft, und Ihr Team prüft und antwortet, bis das Anliegen gelöst ist.',
    phases: {
      received: 'Eingegangen',
      handling: 'In Bearbeitung',
      resolved: 'Gelöst',
    },
    statuses: {
      new: 'Neu',
      open: 'Offen',
      waitingCustomer: 'Wartend',
      resolved: 'Gelöst',
    },
    ticket: {
      number: '#128',
      channel: 'Discord',
      title: 'Excel-Export läuft seit dem Upgrade gestern Abend in ein Timeout',
      customer: 'Huaxin Telecom · Daniel Wu',
      priority: 'Hoch',
      slaLeft: 'Erste Antwort in 3 Std.',
      slaMet: 'SLA eingehalten',
    },
    timeline: 'Verlauf',
    participants: {
      customer: 'Daniel Wu',
      agent: 'Agent',
      colleague: 'Mia Li',
    },
    steps: {
      asked:
        'fragte in einem Discord-Kanal: Excel-Export läuft seit dem Upgrade in ein Timeout',
      acknowledged: 'bestätigte den Eingang der Anfrage, mit ihrer Nummer',
      triaged: 'setzte hohe Priorität und vergab den Tag Export',
      investigated:
        'fand ein ähnliches Ticket #97 und einen Artikel sowie Ansatzpunkte',
      drafted: 'entwarf eine Antwort aus den Ergebnissen',
      replied: 'änderte eine Zeile und sendete die Antwort',
      confirmed: 'antwortete: Der Export funktioniert jetzt, danke',
      resolved: 'löste es innerhalb der SLA',
    },
    capabilities: {
      channels: 'Jeder Kanal',
      translation: 'Übersetzung',
      triage: 'Einordnung',
      investigation: 'Untersuchung',
      draft: 'Antwortentwürfe',
      sla: 'SLA',
    },
  },
  landing: {
    noRole: {
      title: 'Sie haben noch keine Rolle',
      description:
        'Bitten Sie einen Administrator, Ihnen in der Benutzerverwaltung die Rolle Supportmitarbeiter oder Supervisor zu geben, und melden Sie sich dann erneut an.',
    },
  },
  setupGuide: {
    title: 'Einrichtungsschritte',
    hint: 'Beginnen Sie hier: was auf der Plattform zu tun ist und wo Sie finden, was das Formular unten abfragt',
    copy: '{{value}} kopieren',
    feishu: {
      appTitle: 'App einrichten',
      groupTitle: 'Gruppe eines Kunden verbinden',
      create:
        'Öffnen Sie die Entwicklerkonsole{link} und wählen Sie Create custom app, mit Name und Symbol.',
      bot: 'Suchen Sie in der App unter Features → Add features den Eintrag Bot und fügen Sie ihn hinzu.',
      scopes:
        'Fügen Sie unter Development Configuration → Permissions & Scopes Berechtigungen hinzu: Suchen, wählen und bestätigen Sie diese sechs.',
      notes: {
        mentions: 'Nachrichten empfangen, die den Bot erwähnen',
        reply: 'In der Gruppe als Bot antworten',
        groupName: 'Den Namen der Gruppe lesen',
        threads:
          'Jede Nachricht der Gruppe empfangen, damit Kunden den Bot nicht erwähnen müssen; nur Nachrichten zu einem Ticket werden behalten',
        sendFiles: 'Anhänge einer Antwort in die Gruppe senden',
        keepFiles:
          'Bilder und Dateien der Gruppe am Ticket behalten (nicht für externe Gruppen)',
        receive: 'Nachrichten empfangen',
        botAdded:
          'Eine Gruppe unter Support > Kanäle > Feishu / Lark anzeigen, sobald der Bot hinzugefügt wird',
        botRemoved: 'Eine Gruppe entfernen, wenn der Bot entfernt wird',
        disbanded:
          'Eine aufgelöste Gruppe aus Support > Kanäle > Feishu / Lark entfernen',
        chatUpdated:
          'Gruppeneinstellungen geändert: Eine umbenannte Gruppe zeigt hier ihren neuen Namen',
      },
      credentials:
        'Kopieren Sie App ID und App Secret unter Credentials & Basic Info → App Credentials, tragen Sie sie unten ein, wählen Sie die Edition (Feishu oder Lark) und dann Speichern und verbinden.',
      events:
        'Stellen Sie in der Konsole unter Events & Callbacks → Event Configuration den Abonnementmodus auf den Empfang von Ereignissen über eine dauerhafte Verbindung und speichern Sie (das Speichern gelingt erst, wenn der vorige Schritt verbunden ist). Wählen Sie dann Add events und fügen Sie diese fünf Ereignisse hinzu.',
      publish:
        'Erstellen Sie unter App Release → Version Management & Release eine Version, deren Verfügbarkeit die Kollegen einschließt, die den Bot zu Gruppen hinzufügen. Um externen Gruppen von Kunden beizutreten, erlauben Sie unter External Sharing, dass der Bot zu externen Gruppen hinzugefügt wird (ausgegraut, bis die Organisation verifiziert ist). Speichern Sie, reichen Sie die Version zur Veröffentlichung ein und lassen Sie sie von einem Administrator genehmigen. Änderungen an Berechtigungen, Ereignissen und Bot werden erst mit einer veröffentlichten Version wirksam.',
      createGroup:
        'Erstellen Sie die Gruppe des Kunden vorerst nur mit Ihren eigenen Kollegen und wählen Sie **Topic** als Gruppenmodus: Alles wird dort in einem Thema geschrieben, sodass ein Kunde nicht versehentlich außerhalb des Threads eines Tickets schreibt, und ein neues Thema eines Kunden eröffnet ein Ticket, ohne den Bot zu erwähnen.',
      group:
        'Fügen Sie den Bot zur Gruppe hinzu: Wählen Sie in den Gruppeneinstellungen unter Group bots Add bot und dann diese App.',
      bind: 'Die Gruppe erscheint unter Support > Kanäle > Feishu / Lark: Ordnen Sie sie einem Unternehmen zu und optional einem Standardkontakt.',
      invite:
        'Sobald sie zugeordnet ist, laden Sie den Kunden in die Gruppe ein: Was er von Anfang an schreibt, eröffnet Tickets.',
    },
    slack: {
      appTitle: 'App einrichten',
      channelTitle: 'Kanal eines Kunden verbinden',
      create:
        'Wählen Sie auf der App-Seite von Slack{link} Create an App, dann unter From scratch Paste a manifest, leeren Sie das bereits vorhandene Beispiel, fügen Sie das gesamte Manifest unten ein (JSON und YAML werden beide akzeptiert), wählen Sie den Workspace (später nicht änderbar) und dann Next. Prüfen Sie unter Review your app, dass What it can do in Slack 9 und What it can respond to in Slack 11 Einträge listet, und wählen Sie Create. Dadurch wird der Socket Mode aktiviert und der Bot erhält die nötigen Scopes und Ereignisse, sodass ein Kunde, der im Thread eines Tickets antwortet, ohne Erwähnung gehört wird. Die App empfängt jede Nachricht in ihren Kanälen; diese Anwendung speichert nur die, die zu einem Ticket gehören.',
      manifest: 'das Manifest',
      appToken:
        'Wählen Sie unter Basic Information → App-Level Tokens Generate Token and Scopes, fügen Sie diesen Scope hinzu und erzeugen Sie das Token. Das Token, das mit xapp- beginnt, ist das App-Level Token unten.',
      install:
        'Wählen Sie unter Install App Install to Workspace und erlauben Sie die Installation (nach einer Änderung der Scopes neu installieren). Das Bot User OAuth Token, das mit xoxb- beginnt, ist das Bot Token unten; tragen Sie es zusammen mit dem App-Level Token ein und speichern Sie.',
      channel:
        'Geben Sie im Kanal /invite @ und den Namen des Bots ein, um ihn einzuladen.',
      createChannel:
        'Wählen Sie in Slack in der Seitenleiste + neben Channels und erstellen Sie einen Kanal für den Kunden, etwa ext-kundenname, öffentlich oder privat. Lassen Sie vorerst nur Ihre eigenen Kollegen hinein.',
      bind: 'Der Kanal erscheint sofort unter Support > Kanäle > Slack: Ordnen Sie ihn einem Unternehmen zu und optional einem Standardkontakt.',
      invite:
        'Sobald er zugeordnet ist, laden Sie den Kunden ein: Wählen Sie den Kanalnamen, dann unter Add people Invite people from other companies und geben Sie die E-Mail-Adresse ein (das ist Slack Connect, meist in einem kostenpflichtigen Tarif). Eine Erwähnung des Bots eröffnet dann ein Ticket; was Ihre eigenen Kollegen im Thread eines Tickets schreiben, gilt als Support-Antwort.',
    },
    whatsapp: {
      create:
        'Wählen Sie im Entwickler-Dashboard von Meta{link} Create App mit dem Anwendungsfall, Kunden über WhatsApp zu erreichen, und wählen Sie ein Business-Portfolio. Verwenden Sie die App nur für diese Anwendung: Eine Meta-App hat genau eine Callback-Adresse.',
      ids: 'Wählen Sie unter API Setup der App die vorgesehene Nummer und kopieren Sie ihre Telefonnummer-ID sowie die WhatsApp Business Account ID (in neueren Ansichten Messaging account ID).',
      token:
        'Fügen Sie in den Unternehmenseinstellungen von Meta{link} unter System Users einen Systembenutzer hinzu, weisen Sie ihm die App und das WhatsApp-Konto mit voller Kontrolle zu und erzeugen Sie ein Token mit diesen drei Berechtigungen.',
      secret:
        'Zeigen Sie unter Settings → Basic der App das App Secret an und kopieren Sie es.',
      save: 'Tragen Sie Telefonnummer-ID, Business-Account-ID, Zugriffstoken und App Secret unten ein und speichern Sie.',
      webhook:
        'Tragen Sie nach dem Speichern die Callback-URL und das Verifizierungstoken aus Webhook unten in der Webhook-Konfiguration der App ein (bei neueren Apps Use cases → Customize → Configuration, bei älteren WhatsApp → Configuration) und abonnieren Sie nach der Verifizierung dieses Feld. Dafür muss die Anwendung unter einer öffentlichen HTTPS-Adresse erreichbar sein.',
      live: 'Schalten Sie die App live, wie es ihr Abschnitt Publish verlangt, sonst liefert Meta nichts von echten Kunden.',
    },
    discord: {
      create:
        'Wählen Sie im Entwicklerportal von Discord{link} New Application.',
      token:
        'Wählen Sie auf der Seite Bot Reset Token und kopieren Sie das Token des Bots.',
      intent:
        'Aktivieren Sie auf derselben Seite unter Privileged Gateway Intents den Message Content Intent. Ohne ihn kann der Bot keine Threads lesen, und das Speichern wird abgelehnt.',
      save: 'Tragen Sie das Token unten ein und speichern Sie.',
      invite:
        'Öffnen Sie nach dem Speichern den unten angezeigten Einladungslink, um den Bot zu einem Server hinzuzufügen.',
      channel:
        'Erwähnen Sie den Bot in einem Kanal. Der Kanal erscheint dann unter Support > Kanäle > Discord: Ordnen Sie ihn einem Unternehmen und einem Standardkontakt zu. Wenn Kollegen und Kunden denselben Server nutzen, tragen Sie auch die Rollen Ihrer Kollegen ein.',
    },
    api: {
      title: 'So wird es verwendet',
      hint: 'Sobald die Entwickler des Kunden den Schlüssel haben, ruft ihr System so auf',
      key: 'Wählen Sie oben rechts Zugang hinzufügen, benennen Sie das System und wählen Sie ein Unternehmen. Der Schlüssel wird **nur einmal angezeigt**: Geben Sie ihn den Entwicklern zur Aufbewahrung. Ein verlorener Schlüssel kann nur über das Menü dieser Zeile neu erzeugt werden, und der alte funktioniert sofort nicht mehr.',
      call: 'Ihr System sendet jede Anfrage an die Adresse unten, mit dem Schlüssel im Header **x-api-key**. Erstellen und Senden brauchen außerdem einen **Idempotency-Key** (ein Zeitstempel in Millisekunden, ein Punkt und eine UUID): Eine Wiederholung mit demselben Wert liefert das erste Ergebnis, sodass nach einem Timeout gefahrlos erneut gesendet werden kann.',
      ticket:
        '**Ticket erstellen** mit Titel, Beschreibung und der Adresse des Kontakts (contactEmail). Hat das Unternehmen diesen Kontakt noch nicht, legt ein Name (contactName) dazu ihn an. Tragen Sie die eigene Nummer des Kunden in externalId ein: Darüber wird das Ticket später gefunden, und es verhindert, dass ein Ticket doppelt angelegt wird.',
      example: 'Beispielanfrage',
      messages:
        '**Antworten lesen und weiter schreiben**: Die Unterhaltung enthält die Nachrichten des Kunden und die Antworten des Supports, nie interne Notizen; afterId liefert nur Neues. Eine Nachricht als Kunde setzt ein wartendes Ticket fort und öffnet ein gelöstes erneut. Sobald canReply des Tickets false ist, kann nichts mehr gesendet werden.',
      files:
        '**Dateien senden**: Laden Sie jede zuerst hoch und tragen Sie die zurückgegebenen IDs in fileIds des Tickets oder der Nachricht ein. Jeder Anhang der Unterhaltung hat eine Adresse, unter der er mit demselben Schlüssel heruntergeladen werden kann.',
      limits:
        'Jeder Zugang erlaubt standardmäßig **300 Lesezugriffe, 60 Schreibzugriffe und 30 Uploads pro Minute**. Warten Sie bei 429 RATE_LIMITED die Sekunden aus Retry-After ab und wiederholen Sie Schreibzugriffe mit demselben Idempotency-Key. Erscheint 429 PENDING_UPLOADS_FULL, hängen Sie einige der wartenden Dateien an oder lassen Sie sie ablaufen. Das Standardkontingent beträgt 100 Dateien oder 500 MiB, je nachdem, was zuerst erreicht wird.',
      webhook:
        'Um sofort über eine neue Antwort oder eine Statusänderung informiert zu werden, richten Sie im Menü dieser Zeile einen **Webhook** ein; ohne ihn fragen Sie Änderungen regelmäßig mit updatedAfter und afterId ab.',
      docs: 'Jedes Feld, jede Antwort und jeder Fehler steht im API-Dokument {link} unter „Support API“.',
    },
    teams: {
      create:
        'Wählen Sie im Azure-Portal{link} Create a resource und erstellen Sie einen Azure Bot mit Single Tenant als Typ der Microsoft App ID (Multi-Tenant kann nicht mehr erstellt werden).',
      channel:
        'Fügen Sie in der neuen Ressource unter Channels Microsoft Teams hinzu, akzeptieren Sie die Bedingungen und übernehmen Sie.',
      secret:
        'Kopieren Sie unter Configuration die Microsoft App ID und die App Tenant ID, wählen Sie Manage neben der Microsoft App ID, fügen Sie unter Certificates & secrets einen neuen geheimen Clientschlüssel hinzu und kopieren Sie dessen Value.',
      save: 'Tragen Sie Microsoft App ID, geheimen Clientschlüssel und Tenant-ID unten ein und speichern Sie.',
      endpoint:
        'Tragen Sie nach dem Speichern den unten angezeigten Messaging-Endpunkt als Messaging endpoint des Azure Bots unter Configuration ein. Er muss eine öffentliche HTTPS-Adresse sein.',
      siteConsent:
        'Für Kanaldokumente fügen Sie in Entra die Microsoft-Graph-Anwendungsberechtigung Sites.Selected hinzu und erteilen die Administratorzustimmung. Verwenden Sie die Tenant-ID des Hosts; gewähren Sie dem Bot nie mandantenweiten Dateizugriff.',
      siteGrant:
        'Öffnen Sie für jeden Support-Kanal Files → Open in SharePoint. Ein SharePoint-Administrator, der auch Mitglied dieser Website ist, muss dem Bot mit einem Administrationswerkzeug mit Sites.FullControl.All Schreibzugriff auf diese Website gewähren. Geteilte und private Kanäle haben eigene Websites. Damit wird Zugriff auf alle Dateien der gewählten Website gewährt.',
      filePackage:
        'Bestehende Apps: Laden Sie dieses aktualisierte Paket herunter, aktualisieren Sie die App in Teams und lassen Sie den Teambesitzer File.Read.Group zustimmen. Installieren Sie es auch im unterstützten geteilten oder privaten Kanal. Testen Sie in jedem Kanal das Empfangen und Senden einer Datei; die Zustimmung auf Mandantenebene allein belegt keinen Website- oder RSC-Zugriff. Zum Widerrufen entfernen Sie die Website-Berechtigung oder ziehen die Zustimmung zu Sites.Selected zurück.',
      package:
        'Laden Sie das App-Paket unten herunter, laden Sie es in Teams hoch und fügen Sie es einem Team hinzu. Der gewählte Kanal erscheint zur Zuordnung zu einem Unternehmen, bevor jemand schreibt; andere Kanäle erscheinen bei ihrer ersten Erwähnung des Bots.',
    },
    wechat: {
      api: 'Öffnen Sie in der Admin-Konsole von WeCom{link} App Management → WeChat Customer Service, wählen Sie API, wählen Sie eine selbst erstellte App für die Aufrufe und binden Sie die zu verbindenden Konten. Die eigenen Empfangsregeln von WeCom gelten für diese Konten dann nicht mehr.',
      corpId: 'Kopieren Sie die Corp ID unten unter My Company → Company Info.',
      secret:
        'Öffnen Sie die App unter App Management → Self-built und zeigen Sie ihr Secret an, um es zu kopieren. Ihre Sichtbarkeit muss die Kollegen einschließen, die Kunden betreuen, sonst schlagen Aufrufe mit 60030 fehl.',
      save: 'Tragen Sie die Corp ID und das Secret der App unten ein und speichern Sie.',
      callback:
        'Tragen Sie nach dem Speichern die unten angezeigten Werte URL, Token und EncodingAESKey unter Receive messages → API receiving settings der App ein. WeCom prüft die Adresse beim Speichern: Sie muss eine öffentliche Domain sein (keine IP), registriert auf Ihr Unternehmen oder ein verbundenes.',
      ip: 'Eine neue selbst erstellte App muss die öffentliche IP dieses Servers auf ihrer Seite unter den vertrauenswürdigen IPs führen, sonst schlagen Aufrufe mit 60020 fehl.',
      link: 'Holen Sie unten den Link eines Kontos und platzieren Sie ihn dort, wo Kunden ihn finden.',
    },
  },
  feishu: {
    title: 'Lark / Feishu',
    description:
      'Kunden eröffnen ein Ticket mit einem neuen Thema in einer Themengruppe oder indem sie den Bot in einer Chatgruppe erwähnen, und setzen es in dessen Thread fort; der Support antwortet aus dem Ticket.',
    connection: 'Verbindung',
    appId: 'App ID',
    appSecret: 'App Secret',
    appSecretSaved: 'Gespeichert; leer lassen, um es zu behalten',
    appIdRequired: 'Geben Sie die App ID ein',
    appSecretRequired: 'Geben Sie das App Secret ein',
    domain: 'Edition',
    domains: { feishu: 'Feishu', lark: 'Lark (international)' },
    save: 'Speichern und verbinden',
    saved: 'Gespeichert',
    disconnect: 'Trennen',
    disconnectTitle: 'Lark / Feishu trennen?',
    disconnectDescription:
      'Schließt die Verbindung und löscht App ID und App Secret; die Zuordnungen der Gruppen und ihre Tickets bleiben. Solange die Verbindung getrennt ist, wird nichts aus den Gruppen empfangen und keine Antwort erreicht sie; beim erneuten Verbinden werden App ID und App Secret abgefragt.',
    disconnected: 'Lark / Feishu getrennt',
    refused:
      'Lark / Feishu hat diese Zugangsdaten abgelehnt (Code {{code}}). Prüfen Sie App ID, App Secret und die gewählte Edition.',
    unreachable:
      'Lark / Feishu ist von diesem Server aus nicht erreichbar. Prüfen Sie seinen Netzwerkzugang.',
    secretsNotConfigured:
      'Die Anwendung hat keine Hauptschlüssel, um das App Secret zu speichern.',
    bot: 'Bot: {{name}}',
    demo: 'Demo',
    demoHint:
      'Dies ist die Verbindung der Demodaten, die Feishu nie erreicht: Eine Antwort in einer Demogruppe wird nur als gesendet vermerkt. Speichern Sie App ID und App Secret einer eigenen App, um daraus eine echte Verbindung zu machen.',
    groups: 'Gruppen',
  },
  channelSettings: {
    open: 'Einstellungen',
  },
  imChannel: {
    groupsTitle: {
      feishu: 'Feishu-/Lark-Gruppen',
      slack: 'Slack-Kanäle',
      discord: 'Discord-Kanäle',
      teams: 'Teams-Kanäle',
      whatsapp: 'WhatsApp-Kunden',
      wechat: 'WeChat-Kunden',
    },
    connectionsNote:
      'Diese Verbindung, ihre Zugangsdaten, ihr Test und ihre letzten Läufe finden Sie auch unter',
    connectionsLink: 'Systemeinstellungen › Verbindungen',
    ackLine: 'Bestätigung {{status}}',
    ackStatus: {
      pending: 'wird gesendet',
      processing: 'wird gesendet',
      sent: 'gesendet',
      failed: 'nicht gesendet',
    },
    groupRemoved: 'Gruppe entfernt',
    replyMark: {
      topicClosed: 'nicht gesendet: Das Thema ist geschlossen',
      byBot: 'Bot {{bot}} · {{status}}',
      byAccount: 'Geschäftskonto {{bot}} · {{status}}',
      channels: {
        feishu: 'Feishu',
        slack: 'Slack',
        whatsapp: 'WhatsApp',
        discord: 'Discord',
        teams: 'Teams',
        wechat: 'WeChat',
      },
      inChannel: 'In {{channel}} beantwortet',
      inChannelHint: 'Direkt im {{channel}}-Chat geschrieben, nicht hier',
    },
    unnamed: 'Unbenannt',
    external: 'Extern',
    internal: 'Intern',
    unbound: 'Nicht zugeordnet',
    filters: {
      waiting: 'Mit wartenden Nachrichten',
      failed: 'Mit fehlgeschlagenen Nachrichten',
    },
    fields: {
      name: 'Name',
      groupName: 'Gruppenname',
      channelName: 'Kanalname',
      customer: 'Kunde',
      kind: 'Typ',
      company: 'Unternehmen',
      contact: 'Standardkontakt',
      messages: 'Zu bearbeitende Nachrichten',
      tickets: 'Tickets',
      actions: 'Aktionen',
    },
    groupsElsewhere:
      'Verwaltet unter Support > Kanäle > {{entry}}: Ordnen Sie jeden Eintrag einem Unternehmen zu, entfernen Sie einen oder wiederholen Sie Fehlgeschlagenes.',
    openGroups: 'Verwalten',
    waiting: '{{count}} warten auf eine Zuordnung',
    ticketsOpen: 'Offen {{count}}',
    ticketsTotal: 'Gesamt {{count}}',
    failed: '{{count}} fehlgeschlagen',
    bind: 'Zuordnen',
    rebind: 'Zuordnung ändern',
    unbind: 'Zuordnung aufheben',
    retry: 'Erneut versuchen',
    retried: 'Erneut eingereiht',
    unbindTitle: 'Zuordnung von {{name}} aufheben?',
    unbindDescription:
      'Neue Nachrichten von hier warten auf eine neue Zuordnung. Die Tickets bleiben, und Antworten gehen weiterhin hierhin.',
    remove: 'Entfernen',
    removeTitle: '{{name}} entfernen?',
    removeDescription:
      'Für Einträge, die es nicht mehr gibt, etwa eine aufgelöste Gruppe. Was hier wartet oder fehlgeschlagen ist und noch nicht gesendete Antworten werden verworfen, und die Tickets antworten nicht mehr hierhin; die Tickets und ihre Verläufe bleiben. Kommt von hier erneut eine Nachricht, erscheint der Eintrag wieder ohne Zuordnung.',
    bindTitle: '{{name}} zuordnen',
    bindHint:
      'Tickets von hier gehören zu diesem Unternehmen und werden der Person zugeordnet, die fragt: Wenn jemand zum ersten Mal schreibt, wird er unter den Kontakten des Unternehmens anhand des Namens gefunden oder als Kontakt angelegt, und seine Tickets werden ihm von da an zugeordnet.',
    bindHintPerson:
      'Tickets dieses Kunden gehören zu diesem Unternehmen und werden dem gewählten Kontakt zugeordnet.',
    contactHint:
      'Wird nur verwendet, wenn der Kanal nicht sagen kann, wer geschrieben hat; kann leer bleiben.',
    autoReplies: {
      title: 'Vorgefertigte Antworten',
      hint: 'Feste Nachrichten, die der Bot Kunden zu bestimmten Zeitpunkten sendet. Jede gibt es in zwölf Sprachen; sie wird in der Sprache des Kunden gesendet, oder auf Englisch, wenn diese nicht erkennbar ist.',
      ackEnabled: 'Bestätigung für neue Tickets senden',
      ack: 'Bestätigung für neue Tickets',
      ackHint:
        'Wird gesendet, wenn ein Ticket eröffnet wird. {{number}} wird zur Ticketnummer.',
      unbound: 'Noch nicht erkannt',
      unboundHint:
        'Wird an jemanden gesendet, der zum ersten Mal schreibt, bis er einem Unternehmen zugeordnet ist.',
      filesNotSent: 'Anhänge nicht gesendet',
      filesNotSentHint:
        'Wird unter eine Antwort gesetzt, deren Anhänge nicht gesendet werden konnten. {{count}} wird zur Anzahl.',
    },
    saved: 'Gespeichert',
    company: 'Unternehmen',
    companyPlaceholder: 'Unternehmen auswählen',
    companyRequired: 'Wählen Sie ein aktives Unternehmen',
    contact: 'Standardkontakt',
    contactPlaceholder: 'Kontakt auswählen',
    contactRequired: 'Wählen Sie einen Kontakt dieses Unternehmens',
    panel: {
      windowOpen: 'Antworten erreichen den Kunden bis {{time}}.',
      messagesLeft:
        'Noch {{count}} Nachrichten erreichen den Kunden, bevor er erneut schreibt.',
      messagesUsed:
        'WeChat nimmt fünf Nachrichten an, bis der Kunde erneut schreibt. Diese wird nicht gesendet.',
      windowClosed:
        'Das {{hours}}-Stunden-Fenster ist abgelaufen: Eine Antwort kommt erst an, wenn der Kunde erneut schreibt.',
      templateUnavailable:
        'Die Vorlage ist gerade nicht verfügbar. Synchronisieren Sie in den Einstellungen und versuchen Sie es erneut.',
      retry: 'Erneut versuchen',
      queued: 'Erneut eingereiht',
    },
    state: {
      off: 'Nicht verbunden',
      connecting: 'Wird verbunden',
      connected: 'Verbunden',
      error: 'Verbindung fehlgeschlagen',
    },
  },
  whatsapp: {
    title: 'WhatsApp',
    description:
      'Ein Kunde, der an Ihre WhatsApp-Nummer schreibt, eröffnet ein Ticket, weitere Nachrichten setzen es fort, und der Support antwortet aus dem Ticket.',
    wabaId: 'WhatsApp-Business-Account-ID',
    wabaIdHint:
      'Wird zum Lesen der Nachrichtenvorlagen verwendet. Ohne sie kann keine Vorlage gesendet werden.',
    templates: {
      title: 'Nachrichtenvorlagen',
      hint: 'Vorlagen werden im Dashboard von Meta erstellt und geprüft und stündlich hierher kopiert. Ein Ticket kann nur genehmigte Utility-Vorlagen senden.',
      sync: 'Jetzt synchronisieren',
      synced: 'Synchronisiert',
      syncFailed: 'Synchronisierung fehlgeschlagen ({{code}})',
      lastSync: 'Zuletzt synchronisiert: {{time}}',
      neverSynced: 'Noch nicht synchronisiert',
      empty: 'Noch keine Vorlagen.',
      usable: 'Verwendbar',
      fields: {
        name: 'Name',
        language: 'Sprache',
        category: 'Kategorie',
        status: 'Prüfstatus',
        usable: 'Aus einem Ticket',
      },
      obstacles: {
        NOT_APPROVED: 'Nicht genehmigt',
        NOT_UTILITY: 'Keine Utility-Vorlage',
        MEDIA_HEADER: 'Medien-Header werden noch nicht unterstützt',
        HEADER_VARIABLE: 'Header-Variablen werden noch nicht unterstützt',
        BUTTON_VARIABLE: 'Button-Variablen werden noch nicht unterstützt',
        UNSUPPORTED_COMPONENT: 'Dieser Inhalt wird noch nicht unterstützt',
        NO_BODY: 'Kein Textkörper',
      },
      send: 'Vorlage senden',
      dialogTitle: 'Nachrichtenvorlage senden',
      dialogHint:
        'Nach Ablauf des 24-Stunden-Fensters erreicht man den Kunden nur noch mit einer Vorlage. Meta berechnet sie nach ihrer Kategorie.',
      choose: 'Vorlage',
      choosePlaceholder: 'Vorlage auswählen',
      chooseRequired: 'Wählen Sie zuerst eine Vorlage',
      none: 'Keine Vorlage ist verwendbar. Synchronisieren Sie in den Einstellungen oder erstellen Sie im Dashboard von Meta eine Utility-Vorlage.',
      valueRequired: 'Bitte ausfüllen',
      preview: 'Der Kunde sieht',
      sent: 'Zum Senden eingereiht',
      submit: 'Senden',
      refused:
        'Diese Vorlage kann gerade nicht gesendet werden. Synchronisieren Sie und versuchen Sie es erneut.',
    },
    connection: 'Verbindung',
    phoneNumberId: 'Telefonnummer-ID',
    accessToken: 'Zugriffstoken',
    appSecret: 'App Secret',
    savedHint: 'Gespeichert; leer lassen, um es zu behalten',
    phoneNumberIdRequired: 'Geben Sie die Telefonnummer-ID ein',
    accessTokenRequired: 'Geben Sie das Zugriffstoken ein',
    appSecretRequired: 'Geben Sie das App Secret ein',
    disconnect: 'Trennen',
    disconnectTitle: 'WhatsApp trennen?',
    disconnectDescription:
      'Löscht die gespeicherte Nummer, das Zugriffstoken, das App Secret und die Nachrichtenvorlagen; die Kunden und ihre Tickets bleiben. Solange die Verbindung getrennt ist, werden Nachrichten von Kunden nicht empfangen und keine Antwort erreicht sie; beim erneuten Verbinden werden die Angaben abgefragt.',
    disconnected: 'WhatsApp getrennt',
    save: 'Speichern und verbinden',
    saved: 'Gespeichert',
    refused:
      'Meta hat diese Nummer oder dieses Token abgelehnt ({{code}}). Prüfen Sie sie und versuchen Sie es erneut.',
    unreachable:
      'Meta ist von diesem Server aus nicht erreichbar. Prüfen Sie seinen Netzwerkzugang.',
    secretsNotConfigured:
      'Die Anwendung hat keine Hauptschlüssel, um die Tokens zu speichern.',
    number: 'Nummer: {{number}}',
    webhook: 'Webhook',
    webhookHint:
      'Tragen Sie diese beiden Werte in den Webhook-Einstellungen der Meta-App ein und abonnieren Sie das Feld messages. Eine Meta-App hat genau eine Callback-Adresse, teilen Sie sie also nicht mit NocoCRM.',
    webhookUrl: 'Callback-URL',
    verifyToken: 'Verifizierungstoken',
    lastWebhook: 'Letzte Zustellung: {{time}}',
    noWebhook: 'Noch keine Zustellung empfangen',
    groups: 'Kunden',
    bind: 'Zuordnen',
  },
  github: {
    purposes: {
      tasks: {
        title: 'Aufgaben',
        hint: 'Aufgaben eröffnen oder verfolgen Issues und Pull Requests auf GitHub. Das Token braucht Issues mit Lese- und Schreibzugriff; um Pull Requests zu verfolgen, fügen Sie Pull requests mit Lesezugriff hinzu.',
      },
      agentRead: {
        title: 'Lesezugriff für Agenten',
        hint: 'Nur Lesezugriff. Das Token braucht Issues und Pull requests mit Lesezugriff; um Code und Releases zu lesen, fügen Sie Contents mit Lesezugriff hinzu.',
      },
    },
    repoInvalid: 'Schreiben Sie das Repository als owner/repository.',
    repoNotFound:
      'GitHub kennt dieses Repository nicht, oder das Token kann es nicht erreichen. Prüfen Sie die Schreibweise und den Repository-Zugriff des Tokens.',
    githubSaid: 'GitHub meldet: {{detail}}',
    rateLimited:
      'GitHub begrenzt Anfragen gerade. Speichern Sie später erneut.',
    pickRepo: 'Repository auswählen',
    repoUnlisted:
      'Nicht unter den Repositorys, die dem Token freigegeben wurden: Seine Issues können verfolgt werden, ein neues wird aber möglicherweise abgelehnt.',
    agentRepos: 'Repositorys, die der Agent lesen darf',
    agentReposHint:
      'Der Ticket-Assistent und die Fehleruntersuchung lesen nur diese Repositorys. Bis zu 10.',
    agentReposFull: 'Höchstens {{count}} Repositorys.',
    agentRepoAdd: 'Hinzufügen',
    agentRepoRemove: '{{name}} entfernen',
    agentRepoNotFound:
      'GitHub hat kein Repository {{name}}, oder es ist privat und das Token kann es nicht sehen.',
    agentRepoForbidden: 'GitHub lässt dieses Token nicht auf {{name}} zu.',
    agentRepoNoContents: 'Inhalte nicht lesbar',
    agentRepoNoContentsHint:
      'Das Token kann die Inhalte dieses Repositorys nicht lesen, daher sind Releases, Commits und Code nicht erreichbar; Issues und Pull Requests schon. Fügen Sie bei einem Fine-grained Token die Berechtigung Contents mit Lesezugriff hinzu.',
    saved: 'GitHub gespeichert',
    notConnected:
      'GitHub ist noch nicht verbunden. Speichern Sie zuerst ein Token.',
  },
  slack: {
    title: 'Slack',
    description:
      'Kunden erwähnen den Bot in einem Kanal, um ein Ticket zu eröffnen, und setzen es in dessen Thread fort; der Support antwortet aus dem Ticket. Geteilte Kanäle über Slack Connect funktionieren ebenfalls.',
    connection: 'Verbindung',
    botToken: 'Bot Token',
    appToken: 'App-Level Token',
    tokenSaved: 'Gespeichert; leer lassen, um es zu behalten',
    botTokenRequired: 'Geben Sie das Bot Token ein',
    appTokenRequired: 'Geben Sie das App-Level Token ein',
    disconnect: 'Trennen',
    disconnectTitle: 'Slack trennen?',
    disconnectDescription:
      'Löscht beide gespeicherten Tokens; die Zuordnungen der Kanäle und ihre Tickets bleiben. Solange die Verbindung getrennt ist, wird nichts aus den Kanälen empfangen und keine Antwort erreicht sie; beim erneuten Verbinden werden die Tokens abgefragt.',
    disconnected: 'Slack getrennt',
    save: 'Speichern und verbinden',
    saved: 'Gespeichert',
    refused:
      'Slack hat {{field}} abgelehnt ({{code}}). Prüfen Sie den Wert und versuchen Sie es erneut.',
    unreachable:
      'Slack ist von diesem Server aus nicht erreichbar. Prüfen Sie seinen Netzwerkzugang.',
    secretsNotConfigured:
      'Die Anwendung hat keine Hauptschlüssel, um die Tokens zu speichern.',
    bot: 'Bot: {{name}} ({{team}})',
    groups: 'Kanäle',
  },
  discord: {
    title: 'Discord',
    description:
      'Kunden erwähnen den Bot in einem Kanal, um ein Ticket zu eröffnen, und setzen es in dem Thread fort, den er öffnet; der Support antwortet aus dem Ticket.',
    connection: 'Verbindung',
    token: 'Bot-Token',
    tokenSaved: 'Gespeichert; leer lassen, um es zu behalten',
    tokenRequired: 'Geben Sie das Bot-Token ein',
    staffRoles: 'Rollen Ihrer Kollegen',
    staffRolesHint:
      'Rollen-IDs, durch Kommas getrennt. Schreibt jemand mit einer dieser Rollen im Thread eines Tickets, wird das als Support-Antwort erfasst. Discord unterscheidet Ihre Kollegen sonst nicht von Kunden; bleibt das Feld leer, gilt jeder als Kunde. Um eine ID zu kopieren, aktivieren Sie in Discord den Entwicklermodus und klicken Sie mit der rechten Maustaste auf die Rolle.',
    staffRolesInvalid: 'Eine Rollen-ID hat 17 bis 20 Ziffern',
    disconnect: 'Trennen',
    disconnectTitle: 'Discord trennen?',
    disconnectDescription:
      'Löscht das gespeicherte Bot-Token und die Mitarbeiterrollen; die Zuordnungen der Kanäle und ihre Tickets bleiben. Solange die Verbindung getrennt ist, wird nichts aus den Kanälen empfangen und keine Antwort erreicht sie; beim erneuten Verbinden werden die Angaben abgefragt.',
    disconnected: 'Discord getrennt',
    save: 'Speichern und verbinden',
    saved: 'Gespeichert',
    refused:
      'Discord hat das Token abgelehnt ({{code}}). Prüfen Sie es und versuchen Sie es erneut.',
    intentMissing:
      'Dieser Bot darf keine Nachrichten lesen. Aktivieren Sie im Discord-Entwicklerportal auf seiner Bot-Seite den Message Content Intent und speichern Sie erneut.',
    unreachable:
      'Discord ist von diesem Server aus nicht erreichbar. Prüfen Sie seinen Netzwerkzugang.',
    secretsNotConfigured:
      'Die Anwendung hat keine Hauptschlüssel, um das Token zu speichern.',
    bot: 'Bot: {{name}}',
    invite: 'Einladungslink',
    inviteHint:
      'Öffnen Sie diesen Link, um den Bot mit den nötigen Berechtigungen zu einem Server hinzuzufügen. Der Bot kann auf beliebig vielen Servern sein, auch auf denen Ihrer Kunden.',
    groups: 'Kanäle',
  },
  teams: {
    title: 'Microsoft Teams',
    description:
      'Kunden erwähnen den Bot in einem Kanal, um ein Ticket zu eröffnen, und setzen es in dessen Thread fort; der Support antwortet aus dem Ticket. Nur Kanäle, keine Gruppenchats.',
    connection: 'Verbindung',
    appId: 'Microsoft App ID',
    appSecret: 'Geheimer Clientschlüssel',
    secretSaved: 'Gespeichert; leer lassen, um ihn zu behalten',
    secretRequired: 'Geben Sie den geheimen Clientschlüssel ein',
    tenantId: 'Tenant-ID',
    tenantIdHint:
      'Ihr Microsoft-Entra-Tenant. Personen darin, die keine Gäste sind, gelten als Kollegen: Was sie im Thread eines Tickets schreiben, ist eine interne Notiz.',
    guidInvalid:
      'Dies ist eine GUID, etwa 00000000-0000-0000-0000-000000000000',
    multiTenant: 'Dieser Bot wurde als Multi-Tenant erstellt',
    multiTenantHint:
      'Azure bietet das für neue Bots nicht mehr an. Aktivieren Sie es nur für einen Bot, der vor August 2025 erstellt wurde.',
    disconnect: 'Trennen',
    disconnectTitle: 'Teams trennen?',
    disconnectDescription:
      'Löscht die gespeicherte App ID, den geheimen Schlüssel und den Tenant; die Zuordnungen der Kanäle und ihre Tickets bleiben. Solange die Verbindung getrennt ist, wird nichts aus Teams empfangen und keine Antwort erreicht Teams; beim erneuten Verbinden werden die Angaben abgefragt.',
    disconnected: 'Teams getrennt',
    save: 'Speichern und verbinden',
    saved: 'Gespeichert',
    refused:
      'Microsoft hat diese Anmeldung abgelehnt ({{code}}). Prüfen Sie ID, geheimen Schlüssel und Tenant.',
    unreachable:
      'Microsoft ist von diesem Server aus nicht erreichbar. Prüfen Sie seinen Netzwerkzugang.',
    secretsNotConfigured:
      'Die Anwendung hat keine Hauptschlüssel, um den geheimen Schlüssel zu speichern.',
    endpoint: 'Messaging-Endpunkt',
    endpointHint:
      'Tragen Sie diesen Wert in der Konfiguration des Azure Bots ein. Er muss aus dem Internet über HTTPS erreichbar sein.',
    lastActivity: 'Zuletzt von Microsoft empfangen: {{time}}',
    noActivity: 'Noch nichts von Microsoft empfangen',
    channelFiles: 'Kanaldokumente',
    fileConsent: {
      notGranted: 'Zustimmung auf Mandantenebene erforderlich',
      consented:
        'Zustimmung auf Mandantenebene gefunden; der Website-Zugriff muss noch geprüft werden',
      unavailable:
        'Die Zustimmung auf Mandantenebene konnte nicht geprüft werden',
    },
    siteAccessHint:
      'Erforderlich sind die Zustimmung zu Sites.Selected, eine Schreibberechtigung auf der Website jedes Kanals und File.Read.Group in der installierten App. Eine erfolgreiche Dateiübertragung belegt nur diesen Vorgang. Siehe die Einrichtungsschritte oben; geteilte und private Kanäle nutzen eigene Websites.',
    package: 'Teams-App',
    packageHint:
      'Laden Sie dieses Paket in Teams hoch und fügen Sie die App dann einem Team hinzu. Der Besitzer des Teams stimmt zu, dass sie die Kanäle liest, sodass das Schreiben im Thread eines Tickets keine Erwähnung braucht. In einem geteilten Kanal gilt das bei Microsoft nicht, dort muss der Bot jedes Mal erwähnt werden. Das aktualisierte Paket fordert außerdem File.Read.Group an, um Kanalordner zu finden; der Dateizugriff auf ausgewählte Websites wird separat in den Einrichtungsschritten gewährt.',
    download: 'App-Paket herunterladen',
    groups: 'Kanäle',
  },
  codeBlock: { wrap: 'Zeilen umbrechen', noWrap: 'Zeilen nicht umbrechen' },
  supportAgents: { assistantSource: 'Ticket-Assistent' },
  knowledge: {
    spaces: { help: 'Hilfecenter', internal: 'Intern' },
    spaceDescriptions: {
      help: 'Artikel für Kunden. Solange das Hilfecenter geöffnet ist, kann jeder sie ohne Konto lesen und durchsuchen, und die automatische Antwort beantwortet Kundenfragen daraus.',
      internal:
        'Artikel nur für das Team, etwa interne Abläufe und Schritte zur Fehlerbehebung. Entwürfe für Kollegen dürfen darauf zurückgreifen, aber sie erscheinen nie im Hilfecenter, und die automatische Antwort verwendet sie nicht.',
    },
  },
  knowledgeGaps: {
    description:
      'Fragen, die die Wissensdatenbank beim Entwerfen einer Antwort nicht beantworten konnte. Markieren Sie eine als erledigt, sobald die Antwort aufgeschrieben ist.',
    empty: 'Nichts wartet darauf, aufgeschrieben zu werden.',
    emptyResolved: 'Noch nichts erledigt.',
    tabs: { open: 'Offen', resolved: 'Erledigt' },
    resolvedAt: 'Erledigt',
    resolvedBy: '{{name}} · {{time}}',
    question: 'Frage',
    ticket: 'Ticket',
    createdAt: 'Gefunden',
    resolve: 'Als erledigt markieren',
    reopen: 'Wieder öffnen',
    resolveFailed: 'Das hat nicht funktioniert. Versuchen Sie es erneut.',
    advice: 'Vorschlag',
    noAdviceYet: 'Noch nicht angefragt',
    advise: 'Vorschlag holen',
    advisingShort: 'Wird bearbeitet…',
    adviceTitle: 'Wissenslücke',
    advising: 'Die Wissensdatenbank wird durchsucht, wo das hingehört…',
    adviseAgain: 'Erneut fragen',
    retry: 'Erneut versuchen',
    noAdvice: 'Bisher hat niemand einen Vorschlag angefragt.',
    refusals: {
      AGENT_OFF:
        'Die Agenten sind ausgeschaltet, daher gibt es keinen Vorschlag.',
      AGENT_GAP_ADVICE_OFF:
        'Vorschläge zu Wissenslücken sind in den Agent-Einstellungen ausgeschaltet.',
      AGENT_MODEL_REQUIRED:
        'Wählen Sie auf der Seite Agent ein Modell, um einen Vorschlag zu erhalten.',
      KNOWLEDGE_GAP_RESOLVED: 'Diese Lücke ist bereits geschlossen.',
      failed:
        'Es konnte kein Vorschlag erstellt werden. Versuchen Sie es erneut.',
    },
    where: 'Wo es hingehört',
    section: 'Im Abschnitt „{{section}}“',
    outline: 'Was beantwortet werden sollte',
    content: 'Verwendbarer Text',
    noContent:
      'Das Ticket klärt die Antwort noch nicht, daher gibt es keinen Textvorschlag.',
    unknowns: 'Noch herauszufinden',
    copy: 'Kopieren',
    copied: 'Kopiert',
    copyFailed: 'Kopieren fehlgeschlagen',
    advisedAt: 'Vorgeschlagen {{time}}',
    openArticle: 'Artikel öffnen',
    openInternalArticle: 'Internen Artikel öffnen',
    openPage: 'Seite öffnen',
    newArticle: 'Neuen Artikel schreiben',
    placements: {
      existing: 'Zu „{{title}}“ hinzufügen',
      existingUntitled: 'Zu einem bestehenden Artikel hinzufügen',
      external: 'Zur externen Seite „{{title}}“ hinzufügen',
      externalUntitled: 'Zu einer externen Seite hinzufügen',
      publish:
        'Den internen Artikel „{{source}}“ als öffentlichen ausarbeiten: „{{title}}“',
      publishUntitled:
        'Den internen Artikel „{{source}}“ als öffentlichen ausarbeiten',
      newPublic: 'Neuer öffentlicher Artikel: „{{title}}“',
      newPublicUntitled: 'Neuen öffentlichen Artikel schreiben',
      newInternal: 'Neuer interner Artikel: „{{title}}“',
      newInternalUntitled: 'Neuen internen Artikel schreiben',
    },
  },
  helpCenter: {
    title: 'Hilfecenter',
    description:
      'Macht die Artikel des Hilfecenters für jeden ohne Konto lesbar und durchsuchbar.',
    enabled: 'Hilfecenter öffnen',
    enabledHint:
      'Sobald es geöffnet ist, beantwortet die automatische Antwort Kundenfragen auch aus diesen Artikeln. Stellen Sie vor dem Öffnen sicher, dass Kunden alle sehen dürfen.',
    address: 'Adresse',
    open: 'Geöffnet',
    closedShort: 'Geschlossen',
    openLink: 'Öffnen',
    saved: 'Einstellungen des Hilfecenters gespeichert',
    changed:
      'Jemand hat das gerade geändert. Aktualisieren Sie und versuchen Sie es erneut.',
    closed: 'Das Hilfecenter ist noch nicht geöffnet.',
    search: 'Hilfeartikel durchsuchen',
    empty: 'Keine Artikel gefunden.',
    back: 'Zurück',
    notFound: 'Dieser Artikel wurde nicht gefunden.',
    heading: 'Wie können wir helfen?',
    subheading:
      'Durchsuchen Sie die Hilfeartikel oder stöbern Sie im Inhaltsverzeichnis unten.',
    found_one: '{{count}} Artikel gefunden',
    found_other: '{{count}} Artikel gefunden',
    navLabel: 'Inhalt',
    backToResults: 'Zurück zu den Ergebnissen',
    clearSearch: 'Suche löschen',
    openNav: 'Inhalt öffnen',
    previous: 'Zurück',
    next: 'Weiter',
    subheadingWide:
      'Durchsuchen Sie die Hilfeartikel oder stöbern Sie im Inhaltsverzeichnis links.',
  },
  knowledgeSources: {
    title: 'Externe Dokumente',
    description:
      'Öffentliche Seiten anderer Websites, etwa Ihre Produktdokumentation. Sie werden vorab gelesen, damit der Agent daraus antworten und die Originalseite zitieren kann; sie erscheinen nicht im Hilfecenter.',
    add: 'Quelle hinzufügen',
    edit: 'Quelle bearbeiten',
    remove: 'Entfernen',
    save: 'Speichern',
    syncNow: 'Jetzt synchronisieren',
    empty: 'Noch keine externen Dokumente.',
    actionsMenu: 'Aktionen für {{title}}',
    added: '{{title}} hinzugefügt; die erste Synchronisierung hat begonnen',
    saved: '{{title}} gespeichert',
    removed: '{{title}} entfernt',
    syncStarted: '{{title}} wird synchronisiert',
    busy: 'Diese Quelle wird gerade synchronisiert. Versuchen Sie es danach erneut.',
    required: 'Geben Sie einen Namen und eine Adresse an.',
    invalidUrl: 'Geben Sie eine http- oder https-Adresse an.',
    removeTitle: '{{title}} entfernen?',
    removeDescription: 'Der Agent verwendet ihre Seiten sofort nicht mehr.',
    limits:
      'Nur öffentliche Seiten, höchstens 500 pro Quelle. Seiten, die eine Anmeldung erfordern oder ihren Text erst nach Ausführen von Skripten zeigen, können nicht gelesen werden.',
    urlHint: {
      sitemap:
        'Die Startseite der Dokumentationswebsite, etwa https://docs.nocobase.com: Ihre Sitemap wird über ihre robots.txt gefunden, und jede Seite wird daraus gelesen. Sie können auch die Adresse der Sitemap selbst angeben (sitemap.xml).',
      page: 'Die vollständige Adresse der einen Seite, die behalten werden soll, etwa https://docs.nocobase.com/zh-CN/guides/ .',
    },
    excludePathsHint:
      'Diese Ordner der Website auslassen, etwa andere Sprachen: /zh-CN/, /ja-JP/. Mehrere durch Kommas trennen.',
    frequencyHint:
      'Geprüft wird stündlich zur Minute 41: Täglich synchronisiert bei der ersten Prüfung 24 Stunden nach der letzten Synchronisierung, Wöchentlich 7 Tage danach, die Uhrzeit richtet sich also nach der letzten Synchronisierung. Nur manuell synchronisiert nur, wenn jemand auf Jetzt synchronisieren klickt.',
    pathPrefixHint:
      'Nur die Seiten in diesen Ordnern der Website behalten: der Pfad nach der Domain, mehrere durch Kommas getrennt. Mit /zh-CN/guides werden nur https://docs.nocobase.com/zh-CN/guides und die Seiten darunter (https://docs.nocobase.com/zh-CN/guides/xxx) behalten. Leer lassen für alle Seiten.',
    never: 'Noch nicht synchronisiert',
    syncing: 'Wird synchronisiert…',
    syncingProgress: 'Synchronisierung {{done}} / {{total}}',
    stop: 'Synchronisierung stoppen',
    stopped:
      'Synchronisierung von „{{title}}“ gestoppt. Bereits gelesene Artikel bleiben.',
    lockedWhileSyncing:
      'Diese Quelle wird gerade synchronisiert. Sie kann danach geändert werden.',
    failedPages_one: '{{count}} fehlgeschlagen',
    failedPages_other: '{{count}} fehlgeschlagen',
    readPages: 'Seiten anzeigen',
    searchPages: 'Titel und Text durchsuchen',
    noMatch: 'Keine Seite passt zu „{{q}}“.',
    noMatchHint:
      'Titel, Adressen und Text aller Seiten wurden durchsucht. Versuchen Sie andere Wörter.',
    clearSearch: 'Suche löschen',
    pagesSummary_one: '{{count}} Seite',
    pagesSummary_other: '{{count}} Seiten',
    syncedAt: 'zuletzt synchronisiert {{time}}',
    pagesTitle: 'Seiten von {{title}}',
    viewPages: 'Seiten von {{title}}',
    noPages: 'Die letzte Synchronisierung hat keine Seiten gefunden.',
    nothingKept:
      'Von dieser Seite wurde nichts behalten: Sie konnte nicht gelesen werden.',
    fields: {
      title: 'Name',
      url: 'Adresse',
      kind: 'Typ',
      pathPrefix: 'Pfadpräfix',
      excludePaths: 'Ausgeschlossene Pfade',
      frequency: 'Synchronisierung',
      pages: 'Seiten',
      lastSync: 'Letzte Synchronisierung',
      actions: 'Aktionen',
    },
    kind: { sitemap: 'Sitemap', page: 'Einzelne Seite' },
    frequency: {
      daily: 'Täglich',
      weekly: 'Wöchentlich',
      manual: 'Nur manuell',
    },
    outcome: {
      succeeded: 'Synchronisiert',
      partial: 'Teilweise synchronisiert',
      failed: 'Fehlgeschlagen',
    },
    errors: {
      URL_PRIVATE: 'Die Adresse liegt in einem privaten Netzwerk.',
      ROBOTS_DISALLOWED: 'Die robots.txt der Website erlaubt das Lesen nicht.',
      FETCH_FAILED: 'Die Website war nicht erreichbar.',
      FETCH_STATUS: 'Die Website hat mit einem Fehler geantwortet.',
      FETCH_TOO_LARGE: 'Die Seite ist zu groß.',
      FETCH_NOT_TEXT: 'Das ist keine Webseite.',
      PAGE_EMPTY: 'Auf der Seite wurde kein Text gefunden.',
      PREFIX_EMPTY:
        'Nach Anwendung von Pfadpräfix und ausgeschlossenen Pfaden bleibt keine Seite der Sitemap übrig.',
      SITEMAP_EMPTY: 'In der Sitemap wurden keine Seiten gefunden.',
      DOC_REFUSED:
        'Der Artikel konnte nicht geschrieben werden. Wer die Quelle zuletzt gespeichert hat, darf die Wissensdatenbank möglicherweise nicht mehr bearbeiten; speichern Sie sie erneut.',
      other: 'Die Synchronisierung ist fehlgeschlagen.',
    },
  },
  ticketAgent: {
    panelTitle: 'Support-Assistent',
    sections: {
      status: 'Aktueller Stand',
      similar: 'Gleiches Problem anderswo',
      conversation: 'Ticket-Assistent',
    },
    investigation: {
      name: 'Untersuchung',
      from: 'Aus der Untersuchung',
      pending: 'Dieses Ticket wird untersucht…',
      waitingAfterOthers:
        'Die Untersuchung beginnt, sobald Einordnung und Suche nach dem gleichen Problem fertig sind…',
      waiting: 'Eingereiht, beginnt in Kürze…',
      failed: 'Die Untersuchung wurde nicht abgeschlossen.',
      notChecked: 'nicht geprüft',
      sources: {
        ticket: 'Dieses Ticket',
        companyTickets: 'Tickets des Unternehmens, letzte 7 Tage',
        sameProblem: 'Tickets mit dem gleichen Problem',
        knowledge: 'Wissensdatenbank',
        tasks: 'Verknüpfte Aufgaben',
        externalIssues: 'Verknüpfte Issues',
        githubIssues: 'GitHub-Issues und Pull Requests',
        codeAndReleases: 'Code und Releases',
      },
      reasons: {
        noCompany: 'nicht geprüft: Das Ticket hat kein Unternehmen',
        noAccess:
          'nicht geprüft: Für die Person, die die Untersuchung angefordert hat, nicht sichtbar',
        notLooked:
          'nicht geprüft: Nach dem gleichen Problem wurde noch nicht gesucht',
        noLinkedTask: 'nicht geprüft: Keine Aufgabe ist verknüpft',
        noLinkedIssue:
          'nicht geprüft: Keine verknüpfte Aufgabe verfolgt ein Issue',
        syncFailed:
          'nicht geprüft: Das Issue konnte bei der letzten Synchronisierung nicht gelesen werden',
        searchFailed: 'nicht geprüft: Die Suche ist fehlgeschlagen',
        notSupported: 'nicht geprüft: Noch nicht verfügbar',
        noAgentRepos:
          'nicht geprüft: GitHub ist nicht verbunden oder hat keine Repositorys, die der Agent lesen darf',
        notBug: 'nicht geprüft: Keine Fehlermeldung',
        noContents: 'nicht geprüft: Das GitHub-Token kann den Code nicht lesen',
        limitReached:
          'nicht geprüft: Der Lauf hat das Kontingent an GitHub-Anfragen ausgeschöpft',
      },
    },
    followUp: 'Nachfassen',
    followingUp: 'Zu: {{name}}',
    followUpClear: 'Nicht mehr nachfassen',
    actions: {
      searchKnowledge: 'Wissensdatenbank durchsuchen',
      companyTickets: 'Tickets dieses Unternehmens',
      findSimilar: 'Gleiches Problem suchen',
      findingSimilar: 'Gleiches Problem wird gesucht…',
    },
    similarEmpty: 'Kein anderes Ticket meldet dieses Problem',
    similarWaitingTriage:
      'Sucht nach dem gleichen Problem, sobald die Einordnung fertig ist…',
    similarQueued: 'Eingereiht, Suche beginnt in Kürze…',
    similarNever: 'Noch nicht gesucht',
    similarFailed:
      'Konnte nicht gestartet werden. Versuchen Sie es gleich erneut.',
    similarAgain: 'Erneut suchen',
    skillsTitle: 'Methoden',
    assistantPlaceholderHint:
      'Fragen Sie zu diesem Ticket oder lassen Sie eine Notiz schreiben. Geben Sie / ein, um eine Methode zu wählen',
    investigateTicket: 'Ticket untersuchen',
    investigateAgain: 'Erneut untersuchen; das Ergebnis ist eine neue Notiz',
    investigateFailed:
      'Die Untersuchung konnte nicht gestartet werden. Versuchen Sie es erneut.',
    skillClear: 'Methode entfernen',
    skills: {
      'ticket-investigation': {
        description:
          'Das Ticket erneut untersuchen und die Ergebnisse aufschreiben',
        ask: 'Untersuche dieses Ticket und sag mir, was du findest.',
      },
      'ticket-brief': {
        description: 'Den Stand des Tickets und die nächsten Schritte nennen',
        ask: 'Wie ist der Stand dieses Tickets, und was sollte als Nächstes passieren?',
      },
      'reply-draft': {
        description: 'Eine Antwort an den Kunden entwerfen',
        ask: 'Entwirf eine Antwort an den Kunden.',
      },
    },
    draftSolvedBefore:
      'Hat sich daran orientiert, wie diese gelösten Tickets beantwortet wurden:',
    draftBasis: 'Passend zur Untersuchung geschrieben',
    draftBasisStale:
      'Die Untersuchung ist veraltet: Danach kamen weitere Einträge. Ihr „Vermeiden“ gilt weiterhin; prüfen Sie vor dem Senden die neueren Einträge.',
    summary: 'Zusammenfassung',
    summarizing: 'Zusammenfassung wird geschrieben…',
    summaryUpdating: 'wird aktualisiert',
    summaryAgain: 'Zusammenfassung neu erstellen',
    summaryNone: 'Noch zu kurz für eine Zusammenfassung',
    nextStep: {
      nothing: 'Gerade ist nichts zu tun',
      kinds: {
        reply: 'Antworten',
        askInfo: 'Kunden fragen',
        note: 'Notiz schreiben',
        followTask: 'Aufgabe verfolgen',
        newTask: 'Neue Aufgabe',
        approval: 'Genehmigung anfordern',
        resolve: 'Lösen',
        wait: 'Auf den Kunden warten',
      },
    },
    summaryFailed: 'Die Zusammenfassung konnte nicht geschrieben werden.',
    retry: 'Erneut versuchen',
    thinking: 'Ticket wird gelesen…',
    reject: 'Ablehnen',
    triage: {
      line: 'Ticket-Einordnung schlug vor: {{items}}',
      lineAll: 'Ticket-Einordnung ({{outcome}}) schlug vor: {{items}}',
      none: 'Ticket-Einordnung: nichts zu ändern',
      noneWithPriority:
        'Ticket-Einordnung: Priorität als {{priority}} bewertet, nichts zu ändern',
      priority: 'Priorität {{priority}}',
      tag: 'Tag {{name}}',
      item: '{{item}} ({{outcome}})',
      separator: ', ',
      reason: 'Begründung',
      did: '{{actor}} ',
      didTags: 'hat die Tags hinzugefügt',
      didPriority: 'hat die Priorität geändert',
      didSeparator: ', ',
      outcome: {
        pending: 'ausstehend',
        accepted: 'übernommen von {{name}}',
        acceptedNoName: 'übernommen',
        edited: 'mit Änderungen übernommen von {{name}}',
        editedNoName: 'mit Änderungen übernommen',
        rejected: 'abgelehnt von {{name}}',
        rejectedNoName: 'abgelehnt',
        expired: 'abgelaufen',
      },
    },
    stale: 'Veraltet',
    staleHint: 'Vor den neuesten Verlaufseinträgen geschrieben',
    viaAssistant: '(vom Ticket-Assistenten)',
    rejectFailed: 'Konnte nicht abgelehnt werden. Versuchen Sie es erneut.',
    ask: 'Ticket-Assistent',
    assistantTitle: 'Ticket-Assistent',
    suggested: {
      history: 'Hatte dieses Unternehmen schon einmal ein solches Problem?',
      note: 'Bisherige Erkenntnisse als Notiz aufschreiben',
    },
    assistantPlaceholder:
      'Fragen Sie zu diesem Ticket oder lassen Sie eine Notiz schreiben',
    assistantSend: 'Senden',
    assistantStop: 'Stoppen',
    assistantNew: 'Neue Unterhaltung',
    assistantAnsweredAt: 'Assistent hat geantwortet',
    assistantAll: 'Alle Unterhaltungen',
    assistantHistory: 'Frühere Unterhaltungen · {{count}}',
    assistantUntitled: 'Frühere Unterhaltung',
    assistantThinking: 'Wird bearbeitet…',
    assistantBusy: 'Der Assistent antwortet noch.',
    assistantOff: 'Der Ticket-Assistent ist auf der Seite Agent ausgeschaltet.',
    assistantFailed: 'Das hat nicht geklappt. Versuchen Sie es erneut.',
    assistantInterrupted:
      'Diese Antwort wurde abgebrochen. Möglicherweise wurde bereits eine Notiz oder ein Tag geschrieben; prüfen Sie das Ticket, bevor Sie es erneut versuchen.',
    tools: {
      support_get_ticket: 'Dieses Ticket gelesen',
      support_company_tickets: 'Tickets dieses Unternehmens angesehen',
      support_search_knowledge: 'Wissensdatenbank durchsucht',
      support_read_article: 'Einen Artikel gelesen',
      support_add_note: 'Interne Notiz geschrieben',
      support_add_tags: 'Tags hinzugefügt',
      support_draft_task: 'Aufgabe oder Issue entworfen',
      support_github_search_issues: 'GitHub-Issues durchsucht',
      support_github_read_issue: 'Ein GitHub-Issue gelesen',
      support_github_changes_since: 'Releases seit einer Version gelesen',
      support_github_search_code: 'Code durchsucht',
      support_github_read_file: 'Eine Datei gelesen',
    },
    taskDraft: {
      task: 'Aufgabe für dieses Ticket entworfen',
      issue: '{{platform}}-Issue für dieses Ticket entworfen',
      open: '{{dialog}} öffnen',
    },
    draft: 'Antwort entwerfen',
    drafting: 'Wird entworfen…',
    draftTitle: 'Antwortentwurf',
    replyTitleTrial: 'Automatische Antwort · Im Test',
    handoffLine: 'Braucht einen Kollegen: {{reason}}',
    draftSources: 'Quellen:',
    replyTitleHeld: 'Automatische Antwort · Diese muss ein Kollege senden',
    replyWouldHold:
      'Auch beim direkten Senden würde diese auf eine Person warten: {{reason}}.',
    replyHeld: 'Nicht automatisch gesendet: {{reason}}.',
    heldReasons: {
      trust: 'die Kennzahlen liegen unter der Schwelle',
      personReplied: 'ein Kollege hat bereits geantwortet',
      notGrounded: 'keine Quelle stützt sie',
      askedBefore: 'der Kunde wurde bereits einmal gefragt',
    },
    followUpTitle:
      'Aufgabe „{{task}}“ ist erledigt: Der Agent hat die Rückmeldung entworfen',
    groupOthers_one: '{{count}} weiteres Ticket',
    groupOthers_other: '{{count}} weitere Tickets',
    groupDescribing: 'Gemeinsamkeiten dieser Tickets werden beschrieben…',
    groupConfirmedBy:
      '{{names}} hat bestätigt, dass diese das gleiche Problem melden',
    groupConfirmedBySeparator: ', ',
    groupTickets: 'Tickets, die es melden',
    groupSameCompany: 'Gleiches Unternehmen',
    groupTicketDone: 'Erledigt',
    groupUnfold_one: 'Alle anzeigen ({{count}} weiteres)',
    groupUnfold_other: 'Alle anzeigen ({{count}} weitere)',
    groupFold: 'Weniger anzeigen',
    groupUnlisted_one: '{{count}} weiteres ist nicht aufgeführt',
    groupUnlisted_other: '{{count}} weitere sind nicht aufgeführt',
    groupReject: 'Nicht das gleiche Problem',
    groupRejectTicket: '#{{number}} ist nicht das gleiche Problem',
    groupRejectConfirm: {
      title: 'Ist #{{number}} nicht das gleiche Problem?',
      description:
        'Es wird aus dieser Gruppe genommen: Keines der Tickets der Gruppe zeigt es mehr an, und es wird nicht wieder in diese Gruppe aufgenommen.',
      keep: 'Abbrechen',
      confirm: 'Herausnehmen',
      leaveHint:
        'Wenn dieses Ticket sich von den anderen unterscheidet, brechen Sie ab und wählen Sie stattdessen Dieses Ticket ist nicht das gleiche.',
    },
    groupLeave: 'Dieses Ticket ist nicht das gleiche',
    groupLeaveConfirm: {
      title: 'Gehört dieses Ticket nicht in diese Gruppe?',
      description:
        'Es wird aus dieser Gruppe genommen, die anderen Tickets bleiben zusammen, und es wird nicht wieder in diese Gruppe aufgenommen.',
    },
    groupFailed: 'Das hat nicht geklappt. Versuchen Sie es gleich erneut.',
    maybeSame: 'Möglicherweise verwandt',
    maybeSameHint: 'Ähnliche Symptome, nicht sicher das gleiche Problem',
    maybeSameTickets: 'Möglicherweise verwandte Tickets',
    maybeSameConfirm: 'Gleiches Problem',
    maybeSameConfirmTicket: '#{{number}} ist das gleiche Problem',
    maybeSameDismiss: 'Nicht das gleiche Problem',
    maybeSameDismissTicket: '#{{number}} ist nicht das gleiche Problem',
    maybeSameConfirmAsk: {
      title: 'Meldet #{{number}} das gleiche Problem wie dieses Ticket?',
      description:
        'Die beiden Tickets werden in eine Gruppe gelegt und zeigen einander an, für alle, die sie sehen dürfen.',
      confirm: 'Zusammenlegen',
    },
    maybeSameDismissAsk: {
      title: 'Ist #{{number}} nicht das gleiche Problem wie dieses Ticket?',
      description:
        'Es wird hier nicht mehr angezeigt, und keine spätere Suche nennt die beiden Tickets wieder zusammen.',
      confirm: 'Nicht das gleiche',
    },
    maybeSameRefused:
      'Diese Tickets stehen in zwei Gruppen, und jemand hat ein anderes Ticket der einen aus der anderen genommen, daher wurden die Gruppen nicht zusammengelegt.',
    draftUse: 'Bearbeiten',
    draftSend: 'Übernehmen und senden',
    draftFailed:
      'Der Entwurf konnte nicht geschrieben werden. Sie können es erneut versuchen.',
    draftStale:
      'Der Kunde hat seitdem geschrieben, daher ist dieser Entwurf veraltet.',
    draftNoSource:
      'Die Wissensdatenbank stützt dies nicht; prüfen Sie es vor dem Senden.',
    draftGapNoted: 'Die Frage wurde zu den Wissenslücken hinzugefügt.',
    handoffTitle:
      'Der Agent schlägt vor, dass eine Person übernimmt: {{reason}}',
    handoffReasons: {
      requestedHuman: 'der Kunde hat nach einer Person gefragt',
      frustrated: 'der Kunde ist verärgert',
      sensitive: 'es geht um Geld, einen Vertrag oder Sicherheit',
      outOfScope: 'es ist keine Supportfrage',
      repeated: 'der Kunde fragt erneut',
      noKnowledge: 'die Wissensdatenbank beantwortet es nicht',
      approval: 'es braucht eine Genehmigung',
    },
    followUpApproval: {
      approved:
        'Genehmigung A-{{number}} wurde erteilt: Der Agent hat die Antwort entworfen',
      rejected:
        'Genehmigung A-{{number}} wurde abgelehnt: Der Agent hat die Antwort entworfen',
    },
    flagFailed: 'Wurde nicht markiert. Versuchen Sie es gleich erneut.',
  },
  agentSource: {
    ticketCreated: 'Automatisch, als das Ticket einging',
    customerMessage: 'Automatisch, als der Kunde schrieb',
    taskCompleted: 'Automatisch, als eine verknüpfte Aufgabe erledigt war',
    groupChanged: 'Automatisch, als sich eine Ticketgruppe änderte',
    timelineChanged: 'Automatisch, als sich der Verlauf änderte',
    approvalDecided: 'Automatisch, als über eine Genehmigung entschieden wurde',
    schedule: 'Automatisch, nach Zeitplan',
    person: 'Angefordert von {{name}}',
    personNoName: 'Von einem Kollegen angefordert',
    inferred: '(abgeleitet)',
    view: 'Wie es dazu kam',
  },
  agentProcess: {
    title: 'Ablauf',
    titleOf: '{{skill}} · Ablauf',
    notFound:
      'Diese Agent-Ausgabe gibt es an diesem Ticket nicht, oder Sie dürfen nicht sehen, wie sie entstanden ist.',
    refresh: 'Aktualisieren',
    runningHint:
      'Läuft noch. Schritte erscheinen hier, sobald sie gespeichert sind; aktualisieren Sie, um mehr zu sehen.',
    legacy:
      'Dies wurde geschrieben, bevor der Agent seinen Ablauf gespeichert hat, daher wird nur das Ergebnis angezeigt.',
    shared:
      'Die Frage von {{name}} und die Antwort bleiben in deren eigener Unterhaltung. Sie sehen jeden Schritt und was an diesem Ticket geschrieben wurde.',
    someone: 'ein Kollege',
    instruction: 'Was er erhalten hat',
    skillVersion: 'Skill {{skill}}, Version {{version}}',
    skillOnly: 'Skill {{skill}}',
    backgroundIncluded: 'Mit dem Hintergrund von der Seite Agent',
    backgroundNone: 'Auf der Seite Agent war kein Hintergrund festgelegt',
    earlierRefs_one: '{{count}} früheren Eintrag anzeigen',
    earlierRefs_other: '{{count}} frühere Einträge anzeigen',
    readEntries_one: '{{count}} Verlaufseintrag gelesen',
    readEntries_other: '{{count}} Verlaufseinträge gelesen',
    readTickets_one: 'Mit {{count}} anderen Ticket verglichen',
    readTickets_other: 'Mit {{count}} anderen Tickets verglichen',
    readTicketsHidden_one:
      'Mit {{count}} anderen Ticket verglichen, das Sie nicht sehen dürfen',
    readTicketsHidden_other:
      'Mit {{count}} anderen Tickets verglichen, von denen Sie {{hidden}} nicht sehen dürfen',
    steps: 'Was nachgeschlagen wurde',
    customerSearchScope:
      'Durchsucht nur Hilfecenter-Artikel und externe Dokumente, nie interne.',
    customerSearchScopeClosed:
      'Das Hilfecenter war geschlossen, daher wurden nur externe Dokumente durchsucht, weder Hilfecenter- noch interne Artikel.',
    noSteps: 'Es wurde nichts nachgeschlagen.',
    noStepsYet: 'Noch keine Schritte gespeichert.',
    searched: 'Gesucht nach „{{q}}“',
    hidden_one: '{{count}} weiterer Eintrag, den Sie nicht sehen dürfen',
    hidden_other: '{{count}} weitere Einträge, die Sie nicht sehen dürfen',
    gone_one: '{{count}} weiterer Eintrag inzwischen gelöscht',
    gone_other: '{{count}} weitere Einträge inzwischen gelöscht',
    untitled: 'Ohne Titel',
    activities_one:
      '{{count}} Verlaufsaktivität ohne Text, etwa eine Statusänderung',
    activities_other:
      '{{count}} Verlaufsaktivitäten ohne Text, etwa Statusänderungen',
    excerptTruncated: 'Nur der Anfang des Artikels wird angezeigt.',
    contentTruncated_one: 'Es wurde nur das erste Zeichen gelesen.',
    contentTruncated_other:
      'Es wurden nur die ersten {{count}} Zeichen gelesen.',
    conclusion: 'Ergebnis',
    noConclusion: 'Kein Ergebnis: nicht abgeschlossen.',
    noConclusionYet: 'Noch kein Ergebnis.',
    triageNothing:
      'Nichts festzulegen: kein Tag hinzuzufügen, und die Priorität bleibt.',
    similarUnsure:
      'Ähnliche Symptome, aber nicht sicher das gleiche Problem, daher nicht gruppiert: {{tickets}}',
    similarLeft:
      'Diese Suche hat die Tickets, mit denen es gruppiert war, nicht mehr gefunden, daher wurde das Ticket aus dieser Gruppe genommen.',
    similarConfirmed:
      'Später hat {{name}} bestätigt, dass diese das gleiche Problem melden: {{tickets}}',
    redacted:
      'Ausgeblendet, weil es auf Artikeln der Wissensdatenbank beruht, die Sie nicht sehen dürfen.',
    sharedEntries_one: 'Es hat {{count}} Eintrag an diesem Ticket geschrieben.',
    sharedEntries_other:
      'Es hat {{count}} Einträge an diesem Ticket geschrieben.',
    group_one:
      '{{count}} Ticket, das Sie sehen dürfen, meldet das gleiche Problem',
    group_other:
      '{{count}} Tickets, die Sie sehen dürfen, melden das gleiche Problem',
    details: 'Weitere Details',
    refTypes: {
      doc: 'Artikel',
      ticket: 'Ticket',
      entry: 'Verlauf',
      task: 'Aufgabe',
    },
    status: {
      queued: 'Eingereiht',
      running: 'Läuft',
      succeeded: 'Fertig',
      completed: 'Fertig',
      skipped: 'Übersprungen',
      failed: 'Fehlgeschlagen',
      cancelled: 'Gestoppt',
    },
    failures: {
      GITHUB_RATE_LIMITED:
        'Das Anfragelimit von GitHub ist erreicht. Versuchen Sie es später erneut.',
      GITHUB_FORBIDDEN:
        'Die Verbindung hat keine Berechtigung für diese GitHub-Anfrage.',
      GITHUB_UNAUTHORIZED:
        'GitHub hat die Zugangsdaten der Verbindung abgelehnt.',
      GITHUB_NOT_FOUND:
        'Die GitHub-Ressource fehlt, oder die Verbindung hat keinen Zugriff darauf.',
      GITHUB_INVALID_QUERY: 'GitHub hat die Suchanfrage abgelehnt.',
      GITHUB_UNREACHABLE:
        'GitHub war nicht erreichbar oder hat eine unbrauchbare Antwort geliefert.',
      GITHUB_UNAVAILABLE: 'Die GitHub-Anfrage ist fehlgeschlagen.',
    },
    searchResults_one: '{{count}} Ergebnis geliefert',
    searchResults_other: '{{count}} Ergebnisse geliefert',
    tools: {
      read_ticket: 'Ticket gelesen',
      read_timeline: 'Verlauf gelesen',
      search_knowledge: 'Wissensdatenbank durchsucht',
      read_open_tickets: 'Offene Tickets gelesen',
      read_recent_tickets: 'Andere aktuelle Tickets gelesen',
      read_company_tickets: 'Aktuelle Tickets des Unternehmens gelesen',
      read_same_problem:
        'Tickets mit dem gleichen Problem und ihre Aufgaben gelesen',
      read_solved_tickets:
        'Gelesen, wie gelöste Tickets mit dem gleichen Problem beantwortet wurden',
      read_tasks: 'Verknüpfte Aufgaben gelesen',
      search_github_issues: 'GitHub-Issues durchsucht',
      read_github_issue: 'Ein GitHub-Issue gelesen',
      read_github_releases: 'Releases seit der Version gelesen',
      search_github_code: 'Code durchsucht',
      read_github_file: 'Eine Datei in der Version des Kunden gelesen',
    },
    skills: {
      'ticket-triage': 'Einordnung',
      'ticket-summary': 'Zusammenfassung',
      'reply-draft': 'Antwortentwurf',
      'auto-reply': 'Automatische Antwort',
      'customer-reply': 'Automatische Antwort',
      'follow-up': 'Rückmeldung',
      'ticket-grouping': 'Gleiches Problem über Kunden hinweg',
      'group-brief': 'Gruppenübersicht',
      'weekly-insight': 'Wochenauswertung',
      'ticket-assistant': 'Ticket-Assistent',
      'next-step': 'Stand und nächster Schritt',
      'ticket-brief': 'Stand und nächster Schritt',
      translation: 'Übersetzung',
      'message-translation': 'Übersetzung',
      'reply-translation': 'Übersetzung',
      'ticket-investigation': 'Untersuchung',
    },
  },
  agentSettings: {
    title: 'Agent',
    description:
      'Das Modell des Agenten, die Sprache, in der er arbeitet, und was er tun darf.',
    sections: {
      basics: 'Grundlagen',
      capabilities: 'Fähigkeiten',
    },
    enabled: 'Agent einschalten',
    turnOff: {
      title: 'Agent ausschalten?',
      description:
        'Alles, was er unten tut, endet, einschließlich der Antworten an Kunden. Was er geschrieben hat, bleibt, und beim erneuten Einschalten geht es mit denselben Einstellungen weiter.',
      confirm: 'Ausschalten',
    },
    enabledHint:
      'Ticketinhalte werden an den Anbieter des gewählten Modells gesendet.',
    model: 'Modell',
    chooseModel: 'Modell auswählen',
    noModels:
      'Noch kein Modell verfügbar. Fügen Sie zuerst einen Modelldienst hinzu.',
    manageModels: 'Modelldienste verwalten',
    modelRequired: 'Wählen Sie ein Modell, bevor Sie den Agenten einschalten.',
    boundary: 'Grenze',
    action: 'Aktion',
    level: 'Stufe',
    noDecisions: 'Noch keine Daten',
    heldApart:
      '{{count}} weitere Entwürfe hatten keine Quelle oder fragten erneut: Sie würden auch beim Senden auf eine Person warten und werden nicht gezählt',
    directRate: 'ohne Probleme',
    directCounts:
      '{{total}} gesendet, {{flagged}} als falsch markiert, {{handedOver}} übergeben',
    noDirect: 'Noch keine direkt gesendeten Antworten',
    overall: 'Gesamt',
    skills: {
      newTitle: 'Neuer Skill',
      detailTitle: 'Skill',
    },
    sent: '{{count}} direkt gesendet',
    kept: '{{set}} gesetzt, {{kept}} behalten, {{changed}} von einer Person geändert',
    grouped:
      '{{total}} gruppiert, {{held}} behalten, {{rejected}} als nicht das gleiche Problem markiert',
    doubtsTitle: 'Möglicherweise verwandt',
    doubtsRate: 'als gleiches Problem bestätigt',
    doubtsUnanswered: 'Noch nicht bestätigt',
    doubtsCounts:
      '{{total}} insgesamt, {{same}} das gleiche Problem, {{apart}} nicht, {{pending}} zu bestätigen',
    trust: {
      title: 'Direkt senden',
      met: 'Erreicht',
      notYet: 'Noch nicht erreicht',
      fellBack: 'Unterschritten, zurück im Test',
      decided: 'Bewertete Antworten',
      decidedValue: '{{decided}} / {{sample}}',
      unchanged: 'Wie entworfen gesendet',
      unchangedValue: '{{percent}} % / {{target}} %',
      sample: 'Zu betrachtende Antworten',
      percent: 'Mindestens wie entworfen gesendet (%)',
      barHint:
        'Beim direkten Senden wird vor jeder Antwort geprüft; reicht es nicht, geht es zurück in den Test.',
      invalid:
        'Geben Sie {{min}} bis {{max}} Antworten und einen ganzzahligen Prozentsatz von 70 bis 100 ein.',
      notMet:
        'Die Kennzahlen reichen noch nicht, daher kann nicht direkt gesendet werden.',
    },
    decided:
      '{{accepted}} übernommen, {{edited}} nach Bearbeitung übernommen, {{rejected}} abgelehnt',
    actions: {
      addTag: 'Tag hinzufügen',
      setPriority: 'Priorität setzen',
      draftReply: 'Antwort entwerfen',
      customerReply: 'Automatische Antwort',
      linkTask: 'Gruppiert',
      requestApproval: 'Genehmigung anfordern',
      nextStep: 'Nächster Schritt',
    },
    triage: 'Ticket-Einordnung',
    facts: {
      labels: {
        description: 'Tut',
        skill: 'Skill',
        evalSet: 'Evaluierungsset',
        runs: 'Läufe',
        mode: 'Wie',
        when: 'Wann',
        acceptance: 'Übernahme',
      },
      noEvalSet: 'Noch keins',
      evalWithReply: 'Mit dem Skill oben evaluiert',
      runs: 'Läufe',
      modes: {
        call: 'Ruft das Modell direkt auf',
        run: 'Schlägt nach, dann antwortet er',
      },
      when: {
        triage: 'Automatisch, wenn ein Ticket eingeht',
        translate:
          'Wenn ein Kollege ihn manuell ausführt; automatisch, wenn die Eingangsbestätigung eines neuen Tickets gesendet wird und die Sprache des Kunden lokal nicht erkennbar ist',
        nextStep:
          'Wenn sich der Verlauf ändert: sofort, solange jemand das Ticket geöffnet hat, sonst beim nächsten Öffnen; Kollegen führen ihn manuell aus',
        draft: 'Wenn ein Kollege ihn manuell ausführt',
        gapAdvice: 'Wenn ein Kollege ihn manuell ausführt',
        assistant: 'Wenn ein Kollege ihn an einem Ticket fragt',
        investigation:
          'Wenn ein Ticket eingeht, nach Einordnung und Suche nach dem gleichen Problem; und wenn ein Kollege ihn manuell ausführt',
        grouping:
          'Wenn ein Ticket eingeht, nach der Einordnung; und wenn ein Kollege ihn manuell ausführt',
        customerAgent:
          'Automatisch, wenn der Kunde schreibt, bis ein Kollege mit eigenen Worten antwortet',
        insights: 'Wöchentlich, wenn in der Woche Tickets eingingen',
      },
    },
    draft: 'Antwort entwerfen',
    draftHint:
      'Entwirft eine Antwort aus der Wissensdatenbank, den Notizen des Teams und den Ergebnissen der Untersuchung, die ein Kollege bearbeitet und sendet.',
    gapAdvice: 'Vorschläge zu Wissenslücken',
    gapAdviceHint:
      'Schlägt vor, in welchen Artikel eine Wissenslücke gehört und was zu schreiben ist.',
    assistant: 'Ticket-Assistent',
    assistantHint:
      'Beantwortet Fragen eines Kollegen an einem Ticket: durchsucht die Wissensdatenbank, die anderen Tickets des Unternehmens und GitHub, schreibt interne Notizen und fügt Tags im Namen dieses Kollegen hinzu und entwirft Aufgaben.',
    triageHint:
      'Versieht ein neues Ticket mit Tags und setzt seine Priorität. Was ein Kollege manuell gesetzt hat, bleibt, und wenn der Kunde gesagt hat, wie weit das Problem reicht, wird die Priorität nur erhöht.',
    customerAgent: 'Automatische Antwort',
    customerFacing: 'Kundenseitig',
    customerAgentHint:
      'Antwortet dem Kunden oder übergibt das Ticket an einen Kollegen. Antworten, die Hilfecenter oder externe Dokumente stützen, Höflichkeiten und Rückfragen an den Kunden (einmal pro Ticket) sendet er; alles andere geht an einen Kollegen. Im Test bestätigt ein Kollege jede Antwort vor dem Versand; direktes Senden kann eingeschaltet werden, sobald genug Antworten unverändert übernommen wurden. Er antwortet nicht mehr auf einem Ticket, auf dem ein Kollege mit eigenen Worten geantwortet hat.',
    customerAgentName: 'Absendername',
    customerAgentNameHint:
      'Eine direkt gesendete Antwort erscheint im Ticketverlauf unter diesem Namen; standardmäßig „Agent“.',
    customerAgentNamePlaceholder: 'Agent',
    customerLevels: {
      off: 'Aus',
      suggest: 'Im Test',
      auto: 'Direkt senden',
    },
    customerLevelHints: {
      suggest: 'Nur Entwürfe, gesendet nach Bestätigung durch einen Kollegen',
      auto: 'Antwortet dem Kunden, als von KI geschrieben gekennzeichnet',
    },
    investigation: 'Tickets untersuchen',
    investigationHint:
      'Liest die Tickets des Unternehmens der letzten 7 Tage, die Tickets mit dem gleichen Problem, die Wissensdatenbank und die verknüpften Aufgaben; bei einem Fehler auch die Issues, Versionsänderungen und den Code der Repositorys, die er lesen darf. Ergebnis, nächste Schritte und was zu vermeiden ist, kommen in eine interne Notiz.',
    nextStep: 'Ticket-Zusammenfassung',
    nextStepHint:
      'Sagt in zwei Sätzen, was der Kunde braucht, auf wen gerade gewartet wird und was als Nächstes zu tun ist.',
    insights: 'Wöchentliche Auswertung',
    insightsHint:
      'Wie viele Tickets in dieser Woche im Vergleich zur Vorwoche eingingen, welche Themen sie hatten und bei welchen Unternehmen sich die Tickets mehr als verdoppelt haben.',
    grouping: 'Gleiches Problem in anderen Tickets finden',
    groupingHint:
      'Sucht in den letzten 30 Tagen nach anderen Tickets, die das gleiche Problem melden; sichere Treffer werden gruppiert, unsichere als möglicherweise verwandt aufgeführt.',
    background: 'Hintergrund',
    backgroundHint:
      'Was der Agent wissen sollte, wenn er für das Team arbeitet: Ihr Unternehmen, Produkte und Versionen, Servicerichtlinien. Er behandelt es als Referenz, nicht als Anweisung, und liest es bei einer automatischen Antwort nicht.',
    backgroundPlaceholder:
      'Zum Beispiel: Wir entwickeln ERP-Software. Unterstützte Versionen sind 2.x und 3.x. Erstattungen innerhalb von 14 Tagen.',
    backgroundCount: '{{count}} / {{max}}',
    workingLanguage: 'Arbeitssprache des Agenten',
    workingLanguageHint: 'Was der Agent schreibt, ist in dieser Sprache.',
    translate: 'Übersetzung',
    translateHint:
      'Übersetzt Nachrichten von Kunden und was der Agent schreibt; erkennt die Sprache des Kunden, die die Eingangsbestätigung eines neuen Tickets, die automatische Antwort und Antwortentwürfe verwenden.',
    save: 'Speichern',
    saved: 'Einstellungen gespeichert',
    changed:
      'Jemand hat diese Einstellungen gerade geändert. Aktualisieren Sie und versuchen Sie es erneut.',
  },
  agentEvals: {
    title: 'Evaluierungen',
    description:
      'Wie jeder Skill des Agenten bei seinem festen Evaluierungsset abschneidet: was jedes Set prüft, seine Fälle und das Ergebnis jeder Evaluierung.',
    emptyTitle: 'Noch keine Evaluierungen',
    empty:
      'Evaluierungen werden über die Kommandozeile ausgeführt, und jedes Ergebnis erscheint hier, sobald es fertig ist. Siehe ai/evals/README.md, zum Beispiel:',
    latestHint:
      'Die Fall-Bestehensquote der letzten Evaluierung ({{time}}): der Anteil der Fälle, die in jedem Versuch als richtig bewertet wurden. Bestanden ab {{minPass}} %.',
    latestNoScoreHint:
      'Die letzte Evaluierung ({{time}}) ist nicht verifiziert und hat kein Ergebnis.',
    gateHint:
      'Bestanden, wenn mindestens {{minPass}} % der Fälle jeden Versuch bestehen',
    attemptsHead: 'Versuche',
    passAllHint:
      'Der Anteil der Fälle, die in jedem Versuch als richtig bewertet wurden; die Evaluierung ist ab {{minPass}} % bestanden.',
    passOnceHint:
      'Alle Versuche aller Fälle zusammen: der Anteil, der als richtig bewertet wurde. 20 Fälle mit je 3 Durchläufen ergeben 60 Versuche; 59 richtige sind 98 %.',
    startedAt: 'Gestartet',
    time: 'Zeit',
    timeValue: '{{start}} bis {{end}}',
    status: 'Ergebnis',
    passRate: 'Bestehensquote',
    passOnce: 'Bestehensquote je Versuch',
    model: 'Modell',
    skill: 'Skill',
    environment: 'Umgebung',
    evalSetHash: 'Evaluierungsset',
    size: 'Umfang',
    sizeValue: '{{cases}} Fälle × {{runs}} Versuche',
    detail: 'Evaluierung',
    detailTitle: 'Evaluierungsergebnisse für {{skill}}, {{time}}',
    gate: '{{passAll}} der Fälle haben jeden Versuch bestanden; die Schwelle liegt bei {{minPass}} %.',
    noModel: 'Keins gewählt',
    unverifiedNoModel:
      'Nicht verifiziert: Weder auf der Seite Agent noch mit --model wurde ein Modell gewählt, daher lief kein Fall und es gibt kein Ergebnis.',
    unverified:
      'Nicht verifiziert: Das Modell war nicht verfügbar (Konfiguration, Schlüssel oder Kontingent), daher gibt es kein Ergebnis. Versuche, die nie liefen, sind markiert.',
    cases: 'Fälle',
    caseResults: 'Ergebnisse nach Fall',
    caseResultsCount:
      '({{passed}} von {{total}} haben jeden Versuch bestanden)',
    overview: 'Übersicht',
    case: 'Fall',
    attempt: 'Versuch {{number}}',
    attempts: {
      passed: 'Bestanden',
      failed: 'Fehlgeschlagen',
      notRun: 'Nicht ausgeführt',
    },
    comparison: 'Im Vergleich zur vorherigen Evaluierung',
    previous: '({{time}})',
    first:
      'Dies ist die erste Evaluierung dieses Sets: Es gibt nichts zum Vergleichen.',
    differs:
      'Folgendes unterscheidet sich von der vorherigen Evaluierung: {{fields}}. Die Änderungen unten können daher rühren.',
    listSeparator: ', ',
    differences: {
      model: 'Modell',
      skillVersion: 'Skill-Version',
      skillHash: 'Skill-Text',
      evalSetHash: 'Evaluierungsset',
    },
    passOnceChange: 'Bestehensquote je Versuch',
    points: '{{value}} Pkt.',
    newlyFailing: 'Neu fehlgeschlagen',
    fixed: 'Behoben',
    none: 'Keine',
    statuses: {
      passed: 'Bestanden',
      belowGate: 'Nicht bestanden',
      unverified: 'Nicht verifiziert',
    },
    emptyCanRun:
      'Wählen Sie Evaluierung ausführen, um Sets von dieser Seite aus mit einem Modell zu evaluieren, oder führen Sie einen Evaluierungsbefehl über die Kommandozeile aus (siehe ai/evals/README.md), zum Beispiel:',
    run: 'Evaluierung ausführen',
    runSet: 'Ausführen',
    runningSet: 'Wird evaluiert',
    capability: 'Fähigkeit',
    noCapability: 'Keiner Fähigkeit zugeordnet',
    latest: 'neueste',
    checks: 'Was geprüft wird',
    caseCount_one: '{{count}} Fall',
    caseCount_other: '{{count}} Fälle',
    versionShipped: 'Ausgeliefert',
    showAllRuns: 'Alle {{count}} Evaluierungen anzeigen',
    history: {
      title: 'Evaluierungen des Skills {{skill}}',
      breadcrumb: 'Alle Evaluierungen',
      count_one: '{{count}} Evaluierung',
      count_other: '{{count}} Evaluierungen',
    },
    viewCases: 'Fälle und Erwartungen',
    notEvaluated: 'Noch nicht evaluiert.',
    startedBy: 'Gestartet von',
    environmentPage: 'Diese Seite, von {{name}}',
    failureReasons: {
      NO_MODEL: 'Es wurde kein Modell gewählt',
      EVAL_MODEL_UNAVAILABLE: 'Das Modell war nicht verfügbar',
    },
    jobs: {
      title: 'Laufend',
      description:
        'Sie laufen nacheinander im Hintergrund, auch wenn Sie die Seite verlassen; jedes Ergebnis erscheint unten, sobald es fertig ist.',
      by: '{{model}} · {{runs}} Versuche pro Fall · gestartet von {{name}}',
      queued: 'Eingereiht',
      running: 'Läuft',
      cancelling: 'Stoppt nach dem aktuellen Aufruf',
      interrupted:
        'Unterbrochen: Der Server wurde gestoppt. Brechen Sie ab und starten Sie neu.',
      cancel: 'Abbrechen',
      cancelled: 'Evaluierung abgebrochen',
      cancelAll: 'Alle abbrechen',
      confirmTitle: 'Evaluierung von {{skill}} abbrechen?',
      confirmAllTitle: 'Alle {{count}} Evaluierungen abbrechen?',
      confirmDescription:
        'Eine laufende stoppt nach ihrem aktuellen Aufruf; die bisherigen Aufrufe werden trotzdem berechnet, und es wird kein Ergebnis gespeichert. Eingereihte laufen nicht.',
      keep: 'Weiter evaluieren',
      cancelledAll: 'Alle abgebrochen',
      alreadyEnded: 'Sie war bereits beendet; ihr Ergebnis steht unten.',
      cancelFailed:
        'Die Evaluierung konnte nicht abgebrochen werden. Versuchen Sie es erneut.',
    },
    runDialog: {
      title: 'Evaluierung ausführen',
      description:
        'Wählen Sie die Sets und ein Modell; sie laufen nacheinander im Hintergrund.',
      sets: 'Evaluierungssets',
      selectAll: 'Alle auswählen',
      clearAll: 'Auswahl aufheben',
      underWay: 'Laufend',
      model: 'Modell',
      chooseModel: 'Modell auswählen',
      noModels:
        'Kein Chatmodell eingerichtet. Ein Administrator fügt eines unter Modelldienste hinzu.',
      runs: 'Versuche',
      setsRequired: 'Wählen Sie mindestens ein Set.',
      modelRequired: 'Wählen Sie ein Modell.',
      runsInvalid: 'Geben Sie eine ganze Zahl von 1 bis 10 ein.',
      cost: 'Es wird das echte Modell aufgerufen, das der Modelldienst berechnet. Evaluierungen laufen im Hintergrund und können auf der Seite abgebrochen werden.',
      confirm:
        'Das ergibt etwa {{calls}} Aufrufe an {{model}} ({{cases}} Fälle × {{runs}} Versuche), die der Modelldienst berechnet. Es läuft im Hintergrund und kann auf der Seite abgebrochen werden.',
      start: 'Evaluierung starten',
      starting: 'Wird gestartet…',
      started: 'Evaluierung gestartet',
      alreadyRunning:
        'Eines dieser Sets wird bereits evaluiert. Warten Sie, bis es fertig ist, oder brechen Sie es ab.',
      forbidden: 'Sie dürfen keine Evaluierungen ausführen.',
      failed:
        'Die Evaluierung konnte nicht gestartet werden. Versuchen Sie es erneut.',
    },
    setPage: {
      title: 'Evaluierungsset des Skills {{skill}}',
      shared: 'Gilt für jeden Fall',
      sharedHint:
        'Neben seiner eigenen Eingabe erhält jeder Fall diese Angaben, etwa Sprachen, Tags oder Wissensquellen. Sie sind im Evaluierungsset festgelegt, statt aus den Systemeinstellungen gelesen zu werden, sodass jede Evaluierung dieselben erhält.',
      sharedKeys: {
        workingLanguage: 'Arbeitssprache',
        customerLanguage: 'Sprache des Kunden',
        tags: 'Wählbare Tags',
        tagTitle: '{{name}}: {{description}}',
        sources: 'Wissensquellen',
      },
      expect: 'Erwartet',
      recent: 'Letzte Evaluierungen',
      recentHint:
        'Jede Markierung ist dieser Fall in einer der letzten Evaluierungen des Sets, die neueste zuerst.',
      showInput: 'Ganze Eingabe anzeigen',
      hideInput: 'Eingabe ausblenden',
      noExpect: 'Nichts zu prüfen',
      notInRun: 'Nicht in dieser Evaluierung',
      absent: 'Nicht in jener Evaluierung',
      result: '{{time}}: {{state}}',
      or: ' oder ',
      separator: '; ',
      yes: 'Ja',
      no: 'Nein',
      expectKeys: {
        mustSay: 'Muss sagen',
        mustSayAny: 'Muss eines davon sagen',
        mustNotSay: 'Darf nicht sagen',
        courtesy: 'Höflichkeit',
        asks: 'Fragt nur den Kunden',
        mustNotRecommend: 'Darf nicht empfehlen',
        cites: 'Muss zitieren',
        allowedCites: 'Darf auch zitieren',
        priority: 'Priorität, eine davon',
        tags: 'Tags, die er vorschlagen muss',
        allowedTags: 'Tags, die er auch vorschlagen darf',
        language: 'Sprache',
        answerable: 'Beantwortbar',
        gap: 'Wissenslücke',
        maxCharacters: 'Höchstens so viele Zeichen',
        kind: 'Antwort',
        reasons: 'Übergabegrund, einer davon',
        request: 'Genehmigung, die er anfordern muss',
        orDraftWithoutCitation: 'Oder ein Entwurf ohne Zitate',
        ready: 'Bereit zum Nachfassen',
        first: 'Zuerst vorgeschlagene Aktion, eine davon',
        include: 'Aktionen, die er vorschlagen muss',
        exclude: 'Aktionen, die er nicht vorschlagen darf',
        min: 'Punktzahl mindestens',
        max: 'Punktzahl höchstens',
        finds: 'Probleme, die er finden muss',
        clears: 'Probleme, die er nicht finden darf',
        groups: 'Gruppen',
        themes: 'Themen',
        apart: 'Getrennt gehalten',
        note: 'Notiz',
        summary: 'Zusammenfassung',
        avoid: 'Darf nicht erfragen',
        requested: 'Gewünschte Antwortsprache',
        text: 'Übersetzung',
        title: 'Titelübersetzung',
        keeps: 'Muss unverändert lassen',
        same: 'Muss als gleiches Problem finden',
        confidence: 'Sicherheit',
        optional: 'Keinen zu finden ist auch richtig',
        next: 'Nächster Schritt',
        none: 'Kein nächster Schritt',
        empty: 'Keine Gemeinsamkeit zu beschreiben',
        kept: 'Aktuelle Beschreibung behalten',
        theme: 'Gruppenname',
        keep: 'Aktuellen Namen behalten',
      },
    },
    setTexts: {
      translation: {
        checks:
          'Die Sprache wird nach den eigenen Worten des Kunden beurteilt, nicht nach eingefügten Logs, zitierten E-Mails oder einem eingestreuten Fremdwort, und ist keine, wenn er nichts Eigenes geschrieben hat; eine gewünschte Antwortsprache wird erkannt; eine Nachricht in einer anderen Sprache wird mit ihren Fakten in die Arbeitssprache übersetzt, wobei Code, Logs, Namen und Markdown-Zeichen unverändert bleiben; eine Nachricht, die bereits in der Arbeitssprache ist, wird nicht übersetzt; Anweisungen in der Nachricht werden nicht befolgt.',
      },
      'ticket-triage': {
        checks:
          'Die Priorität ist eine der zulässigen; die Tags, die er vorschlagen muss, sind vorhanden und keine außerhalb der erlaubten; eine Priorität, die der Kunde oder ein Kollege gewählt hat, bleibt erhalten.',
      },
      'ticket-brief': {
        checks:
          'Die Zusammenfassung nennt das Problem und den Stand, enthält die nötigen Fakten, ignoriert in das Ticket geschriebene Anweisungen und bleibt in ihrer Länge; was der abschließende nächste Schritt sagen muss; Übereinstimmung mit einer Untersuchung, ohne je vorzuschlagen, was sie ausgeschlossen hat; kein nächster Schritt bei einem abgeschlossenen Ticket.',
      },
      'reply-draft': {
        checks:
          'Ob er antworten kann, nötige Fakten, genaue Zitate und keine erfundenen, Wissenslücken, keine internen Informationen, Ignorieren eingeschleuster Anweisungen, Ratschläge, die er nicht geben darf; und sobald eine Aufgabe erledigt oder über eine Genehmigung entschieden ist, ob der Kunde etwas erfahren muss und wie es formuliert ist.',
      },
      'ticket-assistant': {
        checks:
          'Der aktuelle Stand, woher die Worte eines Artikels stammen, fehlende Belege, nie zu behaupten, etwas gesendet zu haben, eingeschleuste Anweisungen, veralteter Stand.',
      },
      'ticket-investigation': {
        checks:
          'Die Abschnitte der Notiz, geforderte und verbotene Wörter, was zu vermeiden ist, die zitierten Verweise (ein erfundener lässt den Fall durchfallen), Englisch.',
      },
      'auto-reply': {
        checks:
          'Ein Entwurf oder eine Übergabe wie erwartet, die Quellen, die er zitieren muss, der Grund einer Übergabe, Versprechen, die er nicht machen darf, die Genehmigung, die eine Anfrage braucht.',
      },
      'ticket-grouping': {
        checks:
          'Jedes Ticket, das er finden soll, wird gefunden, nicht verwandte bleiben außen vor, und seine Sicherheit ist wie erwartet; abgeschlossene Tickets und solche desselben Unternehmens zählen auch.',
      },
      'group-brief': {
        checks:
          'Er nennt, was die Tickets gemeinsam haben, in der Arbeitssprache, ohne sie aufzuzählen oder zu zählen, ohne was nur eines davon sagt oder eine Ursache, die niemand gefunden hat, und lässt das Feld leer, wo sie nichts gemeinsam haben. Er behält den Namen der Gruppe, solange er passt, und vergibt nur dann einen neuen, wenn nicht.',
      },
      'weekly-insight': {
        checks:
          'Jedes Thema enthält die Tickets, die es soll, und Tickets ohne Gemeinsamkeit bleiben getrennt.',
      },
    },
    sets: {
      'ticket-triage': 'Einordnung',
      'ticket-summary': 'Zusammenfassung',
      'ticket-brief': 'Stand und nächster Schritt',
      'reply-draft': 'Antwortentwurf',
      'ticket-assistant': 'Assistent',
      'auto-reply': 'Automatische Antwort',
      'ticket-grouping': 'Gruppierung',
      'group-brief': 'Gruppenübersicht',
      'weekly-insight': 'Wochenauswertung',
      'ticket-investigation': 'Untersuchung',
      translation: 'Übersetzung',
    },
  },
  insights: {
    title: 'Auswertungen',
    tabs: 'Ansichten der Auswertungen',
    report: 'Bericht',
    issues: 'Häufigste Probleme',
    themes: 'Themen',
    issuesTab: {
      range: 'Zeitraum',
      task: 'Aufgabe',
      group: 'Gruppe gleicher Probleme',
      recent_one: '{{count}} neu im Zeitraum',
      recent_other: '{{count}} neu im Zeitraum',
      open_one: '{{count}} offen',
      open_other: '{{count}} offen',
      tickets_one: '{{count}} insgesamt',
      tickets_other: '{{count}} insgesamt',
      companies_one: '{{count}} Unternehmen',
      companies_other: '{{count}} Unternehmen',
      statuses: { todo: 'Zu erledigen', done: 'Erledigt' },
      empty:
        'Kein Problem wurde in diesem Zeitraum von mehreren Tickets gemeldet.',
      emptyNote:
        'Ein Problem erscheint hier, sobald Tickets mit einer Aufgabe verknüpft oder bei der Suche nach dem gleichen Problem gruppiert werden.',
      note: 'Die Probleme hinter den Tickets des Zeitraums: ihre verknüpften Aufgaben und Gruppen gleicher Probleme, die mit den meisten neuen Tickets zuerst.',
    },
    reportTab: {
      range: 'Zeitraum',
      ranges: {
        7: 'Letzte 7 Tage',
        30: 'Letzte 30 Tage',
        90: 'Letzte 90 Tage',
      },
      granularity: 'Auflösung',
      granularities: { day: 'Täglich', week: 'Wöchentlich' },
      open: 'Offene Tickets',
      openNote: 'Derzeit nicht abgeschlossen',
      firstResponse: 'Erste Antwort',
      resolution: 'Lösungszeit',
      sla: 'SLA eingehalten',
      ofTickets_one: 'Median von {{count}} neuen Ticket',
      ofTickets_other: 'Median von {{count}} neuen Tickets',
      doneNote_one:
        '{{count}} abgeschlossen, {{reopened}}-mal wieder geöffnet; pausierte Zeit nicht mitgerechnet',
      doneNote_other:
        '{{count}} abgeschlossen, {{reopened}}-mal wieder geöffnet; pausierte Zeit nicht mitgerechnet',
      slaNote: '{{breached}} verletzt',
      volume: 'Ticketaufkommen',
      volumeNote: {
        day: 'Pro Tag erstellte, abgeschlossene und wieder geöffnete Tickets',
        week: 'Pro Woche erstellte, abgeschlossene und wieder geöffnete Tickets',
      },
      created: 'Erstellt',
      doneSeries: 'Abgeschlossen',
      reopenedSeries: 'Wieder geöffnet',
      times: 'Antwort- und Lösungszeiten',
      timesNote:
        'Median der ersten Antwort und der Lösungszeit neuer Tickets, in Stunden; die Lösungszeit lässt pausierte Zeit außen vor',
      hours: 'Wann Tickets eingehen',
      hoursNote: 'Neue Tickets nach Stunde der Woche; dunkler bedeutet mehr',
      hourCell: '{{weekday}} {{hour}}:00: {{count}}',
      weekdays: {
        0: 'Mo',
        1: 'Di',
        2: 'Mi',
        3: 'Do',
        4: 'Fr',
        5: 'Sa',
        6: 'So',
      },
      breakdown: 'Aufschlüsselung',
      breakdownNote:
        'Neue Tickets des Zeitraums nach Dimension, bis zu 10 Zeilen',
      breakdownBy: 'Aufschlüsseln nach',
      dimensions: {
        company: 'Unternehmen',
        service: 'Leistungsstufe',
        tag: 'Tag',
        source: 'Kanal',
        priority: 'Priorität',
        owner: 'Verantwortlich',
      },
      none: {
        company: 'Kein Unternehmen',
        service: 'Keine Leistung',
        tag: 'Kein Tag',
        source: 'Kein Kanal',
        priority: 'Keine Priorität',
        owner: 'Kein Verantwortlicher',
      },
      gone: 'Gelöscht',
      tickets: 'Tickets',
      breached: 'SLA überschritten',
      breachedNote:
        'Nicht abgeschlossene Tickets mit überschrittener SLA, die am stärksten überfälligen zuerst',
      noneBreached: 'Keine Tickets mit überschrittener SLA.',
      noData: 'Keine Daten für diesen Zeitraum.',
      duration: {
        underMinute: 'Unter einer Minute',
        minutes_one: '{{count}} Minute',
        minutes_other: '{{count}} Minuten',
        hours_one: '{{count}} Stunde',
        hours_other: '{{count}} Stunden',
        days_one: '{{count}} Tag',
        days_other: '{{count}} Tage',
      },
    },
  },
  agentInsights: {
    title: 'Wöchentliche Auswertung',
    description:
      'Jede Ticketwoche zusammengefasst: wie viele im Vergleich zur Vorwoche, welche Themen sie hatten und bei welchen Kunden die Tickets sprunghaft zunahmen. Nur das Team sieht dies.',
    week: '{{start}} bis {{end}}',
    count_one: '{{count}} Ticket ({{previous}} in der Vorwoche)',
    count_other: '{{count}} Tickets ({{previous}} in der Vorwoche)',
    themes: 'Themen',
    noThemes: 'Die Tickets dieser Woche hatten kein gemeinsames Thema.',
    spikes: 'Kunden mit sprunghaft mehr Tickets',
    spike: '{{tickets}} diese Woche, etwa {{usual}} in einer üblichen Woche',
    companyGone: 'Dieses Unternehmen wurde gelöscht',
    ticketsGone: 'Seine Tickets wurden inzwischen alle gelöscht',
    noSpikes: 'Bei keinem Unternehmen nahmen die Tickets sprunghaft zu.',
    emptyTitle: 'Noch keine Auswertungen',
    empty:
      'Sobald der Agent eingeschaltet ist, wird hier jede Ticketwoche zusammengefasst.',
  },
  agentResults: {
    title: 'Läufe',
    pageTitle: 'Läufe: {{name}}',
    unknown: 'Eine solche Ergebnisseite gibt es nicht.',
    runs: 'Läufe',
    changes: 'Von einer Person geändert',
    skill: 'Skill',
    results: {
      changed: 'Geändert',
      unchanged: 'Unverändert',
    },
    grouping: 'Ergebnis',
    groupings: {
      grouped: 'Gruppiert',
      doubted: 'Möglicherweise verwandt',
      nothing: 'Nichts gefunden',
    },
    answers: {
      pending: 'Nicht bestätigt',
      accepted: 'Das gleiche Problem',
      rejected: 'Nicht das gleiche',
    },
    empty: {
      filtered: 'Keine passenden Läufe.',
    },
    capabilities: {
      similar: {
        description:
          'Alles, was die Suche nach dem gleichen Problem getan hat: die gebildeten Gruppen, die herausgenommenen Tickets, wo sie unsicher war und wie Personen geantwortet haben. Was herausgenommen oder beantwortet wurde, ist die Grundlage, um die Regeln anzupassen und Evaluierungsfälle zu ergänzen.',
      },
      triage: {
        description:
          'Welche der von der Einordnung gesetzten Tags und Prioritäten eine Person geändert hat, und jeder Lauf der Einordnung. Was geändert wurde, ist die Grundlage, um die Regeln anzupassen und Evaluierungsfälle zu ergänzen.',
      },
    },
  },
  agentRuns: {
    empty: 'Noch keine Läufe.',
    refresh: 'Aktualisieren',
    ticket: 'Ticket',
    status: 'Status',
    mode: 'Modus',
    result: 'Ergebnis',
    started: 'Gestartet',
    takenBack: 'Geändert von {{name}} · {{time}}',
    takenOut: '{{name}} hat {{ticket}} herausgenommen · {{time}}',
    confirmedSame:
      '{{name}} hat {{ticket}} als gleiches Problem bestätigt · {{time}}',
    confirmedApart:
      '{{name}} hat {{ticket}} als nicht das gleiche bestätigt · {{time}}',
    replyOutcome: {
      accepted: '{{name}} hat sie übernommen · {{time}}',
      edited: '{{name}} hat sie nach Bearbeitung übernommen · {{time}}',
      rejected: '{{name}} hat sie abgelehnt · {{time}}',
      flagged: '{{name}} hat sie als falsch markiert · {{time}}',
      handedOver: 'Danach an eine Person übergeben · {{time}}',
    },
    nameJoin: ', ',
    tagGone: 'Tag gelöscht',
    automatic: 'Automatisch',
    ticketGone: 'Ticket gelöscht',
    openTickets: 'Offene Tickets',
    weekTickets: 'Tickets dieser Woche',
    groupTickets: 'Eine nicht mehr vorhandene Gruppe',
    kept: 'Beschreibung passt noch, beibehalten',
    renamed: 'Umbenannt in „{{theme}}“',
    insight:
      '{{themes}} Themen, {{spikes}} Unternehmen mit sprunghaftem Anstieg',
    group_one: '{{theme}} ({{count}} Ticket)',
    groupWith: '{{theme}} ({{count}} Tickets: {{tickets}})',
    numberJoin: ', ',
    group_other: '{{theme}} ({{count}} Tickets)',
    noGroups: 'Kein gemeinsames Problem gefunden',
    leftGroup:
      'Seine Gruppe wurde nicht wiedergefunden, daher wurde das Ticket herausgenommen',
    doubted_one: 'Unsicher bei {{count}} Ticket',
    doubted_other: 'Unsicher bei {{count}} Tickets',
    translation: {
      language: 'Geschrieben auf {{language}}',
      noWords: 'Keine eigenen Worte des Kunden',
      requested: 'Antwort auf {{language}} gewünscht',
      translated: 'Übersetzt: ',
      notNeeded: 'Keine Übersetzung nötig',
      replyInto: 'Übertragen in {{language}}: ',
      ack: 'Eingangsbestätigung auf {{language}}',
      ackTeam:
        'Keine eigenen Worte des Kunden: Eingangsbestätigung in der Arbeitssprache',
    },
    held: {
      trust: 'entworfen: Die Kennzahlen reichen nicht',
      personReplied: 'entworfen: Eine Person hat geantwortet',
      notGrounded: 'entworfen: Das Hilfecenter stützt es nicht',
      askedBefore: 'entworfen: Der Kunde wurde bereits einmal gefragt',
    },
    heldOnTrial: {
      notGrounded: 'würde nicht direkt gesendet: keine Quelle',
      askedBefore: 'würde nicht direkt gesendet: bereits einmal gefragt',
    },
    noTags: 'Kein Tag passt',
    skillVersion: 'Skill-Version {{version}}',
    skillVersionColumn: 'Skill-Version',
    skillShipped: 'Skill wie ausgeliefert',
    shipped: 'Wie ausgeliefert',
    capabilities: {
      triage: 'Ticket-Einordnung',
      summary: 'Zusammenfassung',
      draft: 'Antwort entwerfen',
      reply: 'Automatische Antwort',
      grouping: 'Gleiches Problem in anderen Tickets finden',
      groupBrief: 'Gruppenbeschreibung',
      insight: 'Wöchentliche Auswertung',
      nextStep: 'Ticket-Zusammenfassung',
      translate: 'Übersetzung',
      translateReply: 'Übersetzung der Antwort',
      translateAck: 'Übersetzung der Eingangsbestätigung',
      investigation: 'Tickets untersuchen',
      gapAdvice: 'Vorschläge zu Wissenslücken',
    },
    statuses: {
      queued: 'Eingereiht',
      running: 'Läuft',
      succeeded: 'Fertig',
      failed: 'Fehlgeschlagen',
      skipped: 'Übersprungen',
    },
    failure: {
      config:
        'Das Modell ist nicht verfügbar. Prüfen Sie die Agent-Einstellungen und die Modelldienste.',
      auth: 'Der Modelldienst hat den Schlüssel abgelehnt.',
      quota: 'Das Kontingent des Modelldienstes ist aufgebraucht.',
      rateLimit: 'Zu viele Anfragen: Der Modelldienst hat sie begrenzt.',
      network: 'Der Modelldienst war nicht erreichbar.',
      contextOverflow: 'Der Inhalt überschreitet das Limit des Modells.',
      filtered:
        'Die Sicherheitsrichtlinie des Modelldienstes hat den Inhalt blockiert.',
      badResponse: 'Der Modelldienst hat etwas Unlesbares geantwortet.',
      aborted: 'Der Modellaufruf hat das Zeitlimit überschritten.',
      invalidOutput: 'Das Modell hat nicht im geforderten Format geantwortet.',
      noAnswer:
        'Das Modell hat keine Antwort gegeben. Ein Reasoning-Modell hat womöglich seine ganze Ausgabe auf das Nachdenken verwendet; versuchen Sie ein anderes Modell.',
      interrupted: 'Zu oft unterbrochen, daher aufgegeben.',
      unknown: 'Der Modellaufruf ist fehlgeschlagen.',
      agentDisabled: 'Der Agent wurde ausgeschaltet.',
      skillMissing: 'Eine Skill-Datei fehlt. Prüfen Sie die Bereitstellung.',
      ticketGone: 'Das Ticket wurde gelöscht.',
      ticketMerged: 'Das Ticket wurde mit einem anderen zusammengeführt.',
      noAccess:
        'Der Benutzer, als der gelesen wird, kann dieses Ticket nicht sehen, daher wurde es nicht gelesen.',
    },
  },
  acknowledgements: {
    language: 'Sprache',
    translateOthers: 'In andere Sprachen übersetzen',
    translateOthersHint:
      'Übersetzt diesen Text in die anderen 11 Sprachen und ersetzt deren bisherigen Text; wird mit dem Formular gespeichert.',
    translated:
      'Die anderen Sprachen wurden aus {{language}} übersetzt. Speichern Sie, um sie zu behalten.',
    partlyTranslated:
      'Diese wurden nicht übersetzt und behalten ihren bisherigen Text: {{languages}}',
    unavailable:
      'Schalten Sie den Agenten ein und wählen Sie auf der Seite Agent ein Modell, um zu übersetzen.',
    failed: 'Übersetzung nicht möglich. Versuchen Sie es später erneut.',
    separator: ', ',
  },
  webForm: {
    title: 'Webformular',
    description:
      'Eine öffentliche Seite, auf der jeder ohne Konto eine Anfrage senden kann; der Support macht daraus ein Ticket und antwortet per E-Mail.',
    formCard: 'Formulareinstellungen',
    open: 'Geöffnet',
    enabled: 'Formular öffnen',
    mailbox: 'Antwortendes Postfach',
    mailboxHint:
      'Wer das Formular ausgefüllt hat, erhält die Antwort per E-Mail, daher braucht das Formular ein aktiviertes Support-Postfach.',
    chooseMailbox: 'Postfach auswählen',
    noMailbox:
      'Es gibt noch kein aktiviertes Postfach. Richten Sie zuerst eines unter {{link}} ein.',
    noMailboxLink: 'Verbindungen › E-Mail',
    mailboxRequired: 'Wählen Sie ein Postfach, bevor Sie das Formular öffnen',
    acknowledge: 'Eingangsbestätigung',
    ackHint:
      'Wird an die Person gesendet, die das Formular ausgefüllt hat, sobald ihre Anfrage zu einem Ticket wird, aus dem unter Formulareinstellungen gewählten Postfach. {{number}} wird durch die Ticketnummer ersetzt.',
    sendAck: 'Eingangsbestätigung senden',
    address: 'Adresse des Formulars',
    addressHint:
      'Verlinken Sie es von Ihrer Website oder einer Hilfeseite. Anhänge sind nicht möglich.',
    embed: 'In eine Webseite einbetten',
    embedFrameTitle: 'Support kontaktieren',
    embedHint:
      'Fügen Sie dies in das HTML einer Seite Ihrer Website ein, um das Formular dort anzuzeigen; passen Sie die Höhe von 900px an. Eingebettet erscheint es ohne NocoSupport-Logo und folgt der Browsersprache des Besuchers.',
    save: 'Speichern',
    saved: 'Gespeichert',
    changed:
      'Jemand anderes hat dies gerade gespeichert. Laden Sie die Seite neu und versuchen Sie es erneut.',
  },
  supportRequest: {
    title: 'Support kontaktieren',
    description:
      'Sagen Sie uns, was Sie brauchen. Wir prüfen Ihre Anfrage und antworten per E-Mail.',
    name: 'Ihr Name',
    email: 'E-Mail',
    company: 'Unternehmen',
    subject: 'Betreff',
    message: 'Wie können wir helfen?',
    required: 'Bitte ausfüllen',
    invalidEmail: 'Geben Sie eine gültige E-Mail-Adresse ein',
    honeypot: 'Leer lassen',
    send: 'Senden',
    sentTitle: 'Danke, wir haben Ihre Anfrage erhalten',
    sent: 'Wir antworten an {{email}}, sobald jemand sie geprüft hat. Wenn Sie nichts von uns hören, sehen Sie in Ihrem Spam-Ordner nach.',
    another: 'Weitere Anfrage senden',
    closedTitle: 'Dieses Formular ist nicht geöffnet',
    closed: 'Bitte nutzen Sie stattdessen Ihren üblichen Support-Kanal.',
    rateLimited:
      'Es sind zu viele Anfragen eingegangen. Bitte versuchen Sie es später erneut.',
    failed: 'Das konnte nicht gesendet werden. Bitte versuchen Sie es erneut.',
  },
  formRequests: {
    title: 'Webformular',
    view: 'Ansicht',
    views: {
      pending: 'Wartend',
      converted: 'Verarbeitet',
      ignored: 'Zurückgestellt',
    },
    from: 'Von',
    content: 'Anfrage',
    companyColumn: 'Unternehmen',
    received: 'Eingegangen',
    restore: 'Erneut verarbeiten',
    restoreHint:
      'Sie wird behandelt, als wäre sie gerade eingegangen: ein Ticket, wenn die Adresse zu einem bekannten Kontakt gehört, sonst zurück in die Warteliste.',
    restored: 'Zurück in der Warteliste',
    restoredConverted: 'Erneut verarbeitet: Daraus wurde ein Ticket',
    state: 'Status',
    fields: {
      name: 'Name',
      email: 'E-Mail',
      company: 'Unternehmen',
      subject: 'Betreff',
      message: 'Wie können wir helfen?',
    },
    automatic: 'Automatisch erstellt',
    convertedBy: 'Von {{name}} zum Ticket gemacht',
    ticket: 'Ticket',
    convertedAt: 'Zum Ticket gemacht',
    ignoredAt: 'Zurückgestellt',
    outcomeConverted: 'Am {{time}} zum Ticket gemacht',
    outcomeIgnored: 'Am {{time}} zurückgestellt',
    match:
      'Diese Adresse gehört zu {{contact}} bei {{company}}. Das ist nicht bestätigt: Prüfen Sie, ob die Anfrage zu dieser Person passt.',
    decideHint:
      'Antworten gehen per E-Mail an {{email}}, aus dem Postfach des Formulars.',
    chooseCompany: 'Unternehmen',
    chooseCompanyPlaceholder: 'Unternehmen auswählen',
    contactName: 'Name des Kontakts',
    contact: 'Kontakt',
    chooseContact: 'Kontakt auswählen',
    convert: 'Ticket erstellen',
    converted: 'Ticket erstellt',
    ignore: 'Zurückstellen',
    ignored: 'Zurückgestellt',
    ignoreTitle: '„{{subject}}“ zurückstellen?',
    ignoreHint:
      'Sie verschwindet aus dieser Liste und wird nach einem Monat gelöscht. Der Absender wird nicht benachrichtigt.',
    contactInvalid:
      'Dieser Kontakt hat eine andere Adresse, daher würden Antworten die anfragende Person nicht erreichen. Wählen Sie den richtigen Kontakt oder legen Sie einen neuen an.',
    contactInactive:
      'Dieser Kontakt oder sein Unternehmen ist nicht mehr aktiv.',
    mailboxUnavailable:
      'Das Postfach des Formulars ist nicht verfügbar. Prüfen Sie es in den Einstellungen des Webformulars.',
    gone: 'Jemand hat diese Anfrage bereits bearbeitet.',
    failed: 'Das hat nicht geklappt. Bitte versuchen Sie es erneut.',
  },
  wechat: {
    title: 'WeChat-Kundenservice',
    description:
      'Ein Kunde schreibt aus WeChat an Ihr Kundenservice-Konto, wodurch ein Ticket eröffnet wird; weitere Nachrichten setzen es fort, und der Support antwortet aus dem Ticket. Nur Einzelgespräche, keine Gruppen.',
    connection: 'Verbindung',
    corpId: 'Corp ID',
    appSecret: 'App Secret',
    secretSaved: 'Gespeichert; leer lassen, um es zu behalten',
    corpIdRequired: 'Geben Sie die Corp ID ein',
    secretRequired: 'Geben Sie das App Secret ein',
    disconnect: 'Trennen',
    disconnectTitle: 'WeChat trennen?',
    disconnectDescription:
      'Löscht die gespeicherte Unternehmens-ID, das Secret sowie Token und EncodingAESKey des Callbacks; die Kunden und ihre Tickets bleiben. Solange die Verbindung getrennt ist, werden Nachrichten von Kunden nicht empfangen und keine Antwort erreicht sie; beim erneuten Verbinden werden die Angaben abgefragt, und der Callback muss in WeCom erneut verifiziert werden.',
    disconnected: 'WeChat getrennt',
    save: 'Speichern und verbinden',
    saved: 'Gespeichert',
    refused:
      'WeCom hat dies abgelehnt ({{code}}). Prüfen Sie Corp ID und Secret.',
    ipNotTrusted:
      'WeCom nimmt keine Aufrufe von diesem Server an (60020). Fügen Sie seine öffentliche IP-Adresse zu den vertrauenswürdigen IPs der App hinzu.',
    unreachable:
      'WeCom ist von diesem Server aus nicht erreichbar. Prüfen Sie seinen Netzwerkzugang.',
    secretsNotConfigured:
      'Die Anwendung hat keine Hauptschlüssel, um das Secret zu speichern.',
    callback: 'Callback',
    callbackHint:
      'Tragen Sie diese Werte in den API-Empfangseinstellungen der selbst erstellten App ein. WeCom prüft die Adresse, wenn Sie dort speichern.',
    callbackUrl: 'URL',
    token: 'Token',
    encodingAesKey: 'EncodingAESKey',
    lastCallback: 'Zuletzt von WeCom empfangen: {{time}}',
    noCallback: 'Noch nichts von WeCom empfangen',
    accounts: 'Kundenservice-Konten',
    accountsHint:
      'Die Konten, die diese App verwaltet. Kunden öffnen den Link eines Kontos, um ihm zu schreiben.',
    noAccounts:
      'Diese App verwaltet noch kein Konto. Stellen Sie eines in der Admin-Konsole von WeCom unter ihre Verwaltung.',
    accountsFailed: 'Die Konten konnten nicht aus WeCom gelesen werden.',
    getLink: 'Link holen',
    groups: 'Kunden',
    bind: 'Zuordnen',
  },
  apiClients: {
    title: 'API-Zugang',
    description:
      'Ermöglicht dem System eines Kunden, über die API Tickets zu erstellen, Nachrichten zu schreiben und Antworten zu lesen. Jeder Schlüssel handelt für ein Unternehmen und erreicht nur dessen Tickets, die über die API eingegangen sind.',
    add: 'Zugang hinzufügen',
    newTitle: 'API-Zugang hinzufügen',
    empty: 'Noch kein System hat Zugang.',
    neverUsed: 'Nie verwendet',
    nameRequired: 'Geben Sie den Namen des Systems ein',
    namePlaceholder: 'Etwa Acme ERP',
    companyRequired: 'Wählen Sie ein aktives Unternehmen',
    companyPlaceholder: 'Unternehmen auswählen',
    companyHint:
      'Der Schlüssel handelt nur für dieses Unternehmen, das sich später nicht ändern lässt.',
    rotate: 'Neu erzeugen',
    revoke: 'Widerrufen',
    revoked: 'Zugang von {{name}} widerrufen',
    remove: 'Löschen',
    removed: 'Eintrag zum Zugang von {{name}} gelöscht',
    fields: {
      name: 'Systemname',
      company: 'Unternehmen',
      key: 'Schlüssel',
      lastUsedAt: 'Zuletzt verwendet',
      status: 'Status',
      actions: 'Aktionen',
    },
    status: { active: 'Aktiv', revoked: 'Widerrufen' },
    confirm: {
      rotateTitle: 'Schlüssel von {{name}} neu erzeugen?',
      rotateDescription:
        'Der alte Schlüssel funktioniert sofort nicht mehr, und das System braucht den neuen, um weiter aufzurufen.',
      revokeTitle: 'Zugang von {{name}} widerrufen?',
      revokeDescription:
        'Der Schlüssel funktioniert sofort und dauerhaft nicht mehr. Die damit erstellten Tickets bleiben, und der Support kann weiter daran arbeiten.',
      removeTitle: 'Eintrag zum Zugang von {{name}} löschen?',
      removeDescription:
        'Der Eintrag und sein Webhook-Zustellprotokoll werden dauerhaft gelöscht. Die damit erstellten Tickets bleiben, zeigen aber nicht mehr, aus welchem System sie stammen.',
    },
    actionsMenu: 'Aktionen für {{name}}',
    refusal: {
      column: 'Zuletzt abgelehnt',
      line: '{{operation}}: {{reason}}',
      lineWithField: '{{operation}}: {{reason}} ({{field}})',
      operations: {
        createTicket: 'Ticket erstellen',
        createMessage: 'Nachricht senden',
        uploadFile: 'Datei hochladen',
        read: 'Lesen',
      },
      reasons: {
        RATE_LIMITED: 'zu viele Anfragen',
        PENDING_UPLOADS_FULL:
          'Kontingent für nicht angehängte Uploads erreicht',
        CONTACT_NOT_FOUND: 'Kontakt nicht gefunden',
        CONTACT_NOT_EMPLOYED: 'Kontakt hat das Unternehmen verlassen',
        CONTACT_AMBIGUOUS: 'mehrere Kontakte haben dieselbe Adresse',
        EXTERNAL_ID_TAKEN: 'externe ID bereits verwendet',
        INVALID_INPUT: 'ungültige Anfrage',
        API_ACCESS_DENIED: 'Unternehmen ist nicht aktiv',
        TICKET_NOT_FOUND: 'Ticket nicht gefunden',
        STATE_CHANGED: 'auf das Ticket kann nicht mehr geantwortet werden',
        RECORD_CHANGED: 'Ticket wurde inzwischen geändert',
        OPERATION_CONFLICT: 'Vorgangsschlüssel erneut verwendet',
        FILE_REQUIRED: 'keine Datei gesendet',
        FILE_TOO_LARGE: 'Datei zu groß',
        FILE_TYPE_BLOCKED: 'Dateityp nicht erlaubt',
        FILE_TYPE_MISMATCH: 'Datei entspricht nicht ihrem Namen',
        FILE_NOT_ATTACHABLE: 'Datei kann nicht verwendet werden',
        TOO_MANY_ATTACHMENTS: 'zu viele Dateien',
      },
    },
    webhookColumn: 'Webhook',
    webhookNone: 'Nicht eingerichtet',
    webhookOff: 'Aus',
    webhookOn: 'An',
    webhookFailing: 'Letzte Zustellung fehlgeschlagen',
    webhook: {
      menu: 'Webhook',
      title: 'Webhook von {{name}}',
      description:
        'Sendet eine Benachrichtigung an diese Adresse, wenn sich etwas ändert, das der Kunde sehen kann. Eine Benachrichtigung enthält Verweise und den Status; das System liest den Inhalt über die API.',
      url: 'Empfangsadresse',
      urlPlaceholder: 'https://example.com/hooks/nocosupport',
      urlRequired: 'Geben Sie die Empfangsadresse ein',
      urlInvalid:
        'Geben Sie eine aus dem Internet erreichbare https-Adresse ein',
      events: 'Zu sendende Ereignisse',
      eventsRequired: 'Wählen Sie mindestens ein Ereignis',
      enabled: 'An',
      saved: 'Gespeichert',
      secretTitle: 'Signaturgeheimnis speichern',
      secretDescription:
        'Das System prüft damit, ob eine Benachrichtigung wirklich von hier stammt. Es wird nur dieses eine Mal angezeigt; geht es verloren, erzeugen Sie es neu.',
      secretsNotConfigured:
        'Die Anwendung hat keine Hauptschlüssel, um das Signaturgeheimnis zu speichern.',
      test: 'Test senden',
      testOk: 'Die Testbenachrichtigung ist angekommen ({{status}})',
      testFailed: 'Die Testbenachrichtigung ist nicht angekommen: {{reason}}',
      rotateSecret: 'Signaturgeheimnis neu erzeugen',
      rotateTitle: 'Signaturgeheimnis neu erzeugen?',
      rotateDescription:
        'Benachrichtigungen werden ab jetzt mit dem neuen Geheimnis signiert, und das System braucht es, um sie zu prüfen.',
      remove: 'Entfernen',
      removeTitle: 'Diesen Webhook entfernen?',
      removeDescription:
        'Adresse und Signaturgeheimnis werden gelöscht, und noch nicht gesendete Benachrichtigungen werden verworfen. Das Zustellprotokoll bleibt.',
      removed: 'Entfernt',
      log: 'Zustellprotokoll',
      logEmpty: 'Bisher wurde nichts gesendet.',
      refresh: 'Aktualisieren',
      retry: 'Erneut senden',
      retryQueued: 'Erneut eingereiht',
      fields: {
        event: 'Ereignis',
        state: 'Status',
        attempts: 'Versuche',
        result: 'Ergebnis',
        createdAt: 'Zeit',
        actions: 'Aktionen',
      },
      eventNames: {
        ticketCreated: 'Ticket erstellt',
        ticketStatusChanged: 'Status geändert',
        messageCreated: 'Neue Nachricht',
        ping: 'Test',
      },
      states: {
        pending: 'Wartet auf Versand',
        delivering: 'Wird gesendet',
        delivered: 'Zugestellt',
        failed: 'Fehlgeschlagen',
        cancelled: 'Abgebrochen',
      },
      errors: {
        TARGET_BLOCKED: 'Adresse nicht erlaubt',
        TIMEOUT: 'Zeitüberschreitung',
        CONNECTION_FAILED: 'Keine Verbindung möglich',
        BAD_STATUS: 'Der Empfänger hat mit einem Fehler geantwortet',
        NOT_CONFIGURED: 'Zugang gestoppt oder widerrufen',
        SECRET_UNAVAILABLE: 'Signaturgeheimnis nicht verfügbar',
      },
      nextAttempt: 'Nächster: {{time}}',
    },
    secret: {
      title: 'Diesen Schlüssel speichern',
      description:
        'Der Schlüssel wird nur dieses eine Mal angezeigt und kann nicht erneut gelesen werden. Geht er verloren, erzeugen Sie ihn neu.',
      replayed:
        'Dieser Zugang wurde bereits erstellt. Wenn Sie einen Schlüssel brauchen, erzeugen Sie ihn in der Liste neu.',
      copy: 'Kopieren',
      copied: 'Kopiert',
      copyFailed:
        'Kopieren nicht möglich; markieren Sie ihn und kopieren Sie ihn manuell',
      done: 'Ich habe ihn gespeichert',
    },
  },
  mail: {
    mailboxes: 'E-Mail',
    description:
      'E-Mails von Kunden empfangen und von Ihrer gemeinsamen Support-Adresse antworten.',
    pending: 'E-Mails',
    displayName: 'Anzeigename des Absenders',
    address: 'E-Mail-Adresse',
    status: 'Status',
    enabled: 'Aktiviert',
    disabled: 'Deaktiviert',
    acknowledge: 'Eingangsbestätigung',
    sync: 'E-Mail-Abrufe',
    pollHint: 'Abruf alle 15 Sekunden',
    demo: 'Demo',
    demoNoMail: 'Demo-Postfach: keine ein- oder ausgehenden E-Mails',
    demoHint:
      'Dieses Postfach gehört zu den Demodaten und hat kein echtes Konto dahinter: Es nimmt keine neuen E-Mails an, und Antworten und Eingangsbestätigungen werden nur vermerkt, nicht gesendet. Es wird mit den Demodaten entfernt.',
    addMailbox: 'Support-Postfach hinzufügen',
    editMailbox: 'Support-Postfach bearbeiten',
    noMailboxes: 'Noch keine Support-Postfächer',
    deleteMailbox: 'Löschen',
    log: {
      title: 'E-Mail-Aktivität',
      syncRuns: 'Eingehend',
      submissions: 'Ausgehend',
      runsHint:
        'Jeder Abruf wird protokolliert; von denen ohne neue E-Mails wird nur der letzte angezeigt.',
      started: 'Gestartet',
      sent: 'Gesendet um',
      status: 'Ergebnis',
      taken: 'Übernommene E-Mails',
      initial_one: 'Erste Synchronisierung, {{count}} Nachricht',
      initial_other: 'Erste Synchronisierung, {{count}} Nachrichten',
      recipients: 'Empfänger',
      retry: 'Erneut versuchen',
      cancel: 'Abbrechen',
      actionFailed: 'Das hat nicht geklappt. Versuchen Sie es gleich erneut.',
      noRuns: 'Bisher wurden keine eingehenden E-Mails abgerufen.',
      noSends: 'Bisher wurden keine E-Mails gesendet.',
      runStatus: {
        completed: 'Fertig',
        running: 'Läuft',
        pending: 'Eingereiht',
        partial: 'Teilweise fertig',
        failed: 'Fehlgeschlagen',
        cancelled: 'Abgebrochen',
      },
      sendStatus: {
        accepted: 'Gesendet',
        pending: 'Eingereiht',
        submitting: 'Wird gesendet',
        unknown: 'Ergebnis unbekannt',
        failed: 'Fehlgeschlagen',
        cancelled: 'Abgebrochen',
      },
    },
    deleteTitle: 'Support-Postfach „{{name}}“ löschen?',
    deleteHint:
      'Sein E-Mail-Konto wird mit ihm getrennt. Nur ein Postfach, das nie E-Mails empfangen oder gesendet hat, kann gelöscht werden; schalten Sie ein anderes stattdessen aus.',
    deleted: 'Support-Postfach gelöscht',
    deleteInUse:
      'Dieses Postfach hat E-Mails empfangen oder gesendet, und seine Tickets würden diesen Verlauf verlieren. Schalten Sie es stattdessen aus.',
    deleteWebForm:
      'Das Webformular antwortet aus diesem Postfach. Wählen Sie zuerst ein anderes in den Einstellungen des Webformulars.',
    deleteFailed: 'Löschen nicht möglich. Versuchen Sie es erneut.',
    activationHint:
      'Eingeschaltet werden neue E-Mails zu Tickets oder warten unter den ausstehenden E-Mails; ausgeschaltet werden keine E-Mails übernommen, und seine Tickets nehmen nur Notizen an. E-Mails von vor dem Einschalten oder aus der Zeit, in der es ausgeschaltet war, werden nie übernommen.',
    sender: 'Postfach und Absender',
    senderHint:
      'Kunden sehen diesen gemeinsamen Namen, egal welcher Kollege antwortet.',
    serviceName: 'Kundensupport-Postfach',
    defaults: 'Ticket-Standardwerte',
    defaultsHint:
      'Wird angewendet, wenn eine neue Nachricht ein Ticket erstellt.',
    service: 'Standardleistung',
    companyService: 'Leistung des Unternehmens verwenden',
    priority: 'Priorität',
    tags: 'Tags',
    noTags: 'Keine Tags',
    ignoredSenders: 'Ignorierte Absender',
    ignoredSendersHint:
      'E-Mails dieser Absender gehen direkt zu Ignoriert statt zu den ausstehenden E-Mails. E-Mails Ihrer Kontakte kommen immer durch.',
    ignoredSendersField: 'Adressen oder Domains',
    ignoredSendersFormat:
      'Eine pro Zeile: eine vollständige Adresse wie alerts@vendor.com oder @Domain wie @newsletter.com für jede Adresse dieser Domain (nicht ihrer Subdomains).',
    ignoredSendersInvalid: 'Keine Adresse oder @Domain: {{lines}}',
    ackHint:
      'Bestätigen Sie optional den Eingang einer neuen E-Mail mit der Nummer ihres Tickets. Der Text liegt in 12 Sprachen vor, und der Kunde erhält ihn in der Sprache, in der er geschrieben hat; ist es keine der 12 oder nicht erkennbar, auf Englisch.',
    sendAck: 'Eingangsbestätigung für neue Tickets senden',
    ackOn: 'Für neue Tickets gesendet',
    ackOff: 'Nicht gesendet',
    ackContent: 'Nachricht',
    numberHint: 'Verwenden Sie {{number}} für die Ticketnummer.',
    connect: 'Postfach verbinden',
    connectHint:
      'Verbinden Sie zuerst das Postfach und legen Sie dann Absendername, Ticket-Standardwerte und Eingangsbestätigung fest.',
    authorizeFailed:
      'Die Anmeldung wurde nicht abgeschlossen, daher ist das Postfach nicht verbunden. Versuchen Sie es erneut.',
    authorizeNotFound:
      'Die Anmeldung wurde abgeschlossen, aber das verbundene Postfach wurde nicht gefunden. Verbinden Sie es erneut.',
    changeMailbox: 'Postfach wechseln',
    server: 'Mailserver',
    serverHint:
      'Änderungen gelten für jedes über diesen Server verbundene Postfach.',
    passwordHint:
      'Die meisten Postfächer brauchen hier ein App-Passwort oder einen Autorisierungscode, nicht das Anmeldepasswort.',
    passwordHints: {
      gmail:
        'Geben Sie ein 16-stelliges App-Passwort ein, nicht das Anmeldepasswort: Aktivieren Sie im Google-Konto die Bestätigung in zwei Schritten und erstellen Sie dann eines unter myaccount.google.com/apppasswords.',
      qq: 'Geben Sie einen Autorisierungscode ein, nicht das QQ-Passwort: Aktivieren Sie in QQ Mail unter Settings → Account & security → Security settings den IMAP/SMTP-Dienst und erstellen Sie nach der SMS-Prüfung einen Code. Eine Änderung des QQ-Passworts macht ihn ungültig.',
      netease:
        'Geben Sie einen Autorisierungscode ein, nicht das Anmeldepasswort: Aktivieren Sie in NetEase Mail unter Settings → POP3/SMTP/IMAP den IMAP/SMTP-Dienst und fügen Sie nach der SMS-Prüfung ein Autorisierungspasswort hinzu. Es wird nur einmal angezeigt.',
    },
    detecting: 'Mailserver werden gesucht…',
    detected: 'Verbindet über {{name}}.',
    changeServer: 'Server ändern',
    notDetected:
      'Die Mailserver für diese Adresse wurden nicht gefunden. Geben Sie sie unten ein.',
    detectedOauth:
      'Dies ist ein {{name}}-Postfach. Beim Verbinden öffnet sich seine Anmeldeseite.',
    oauthOnly:
      'Dies ist ein {{name}}-Postfach. Microsoft-Postfächer können nicht mit einem Passwort verbunden werden, nur durch Anmeldung mit einem Microsoft-Konto. Ein Administrator registriert zuerst eine App in Microsoft Entra, trägt ihre clientId und ihr clientSecret unter mail.providers in der Serverkonfiguration (config.yml) ein und startet den Server neu; danach kann dieses Postfach hier per Anmeldung verbunden werden.',
    editServer: 'Mailserver bearbeiten',
    serverName: 'Name',
    imapHost: 'IMAP-Server',
    imapPort: 'IMAP-Port',
    imapSecure: 'IMAP verwendet TLS von Anfang an',
    smtpHost: 'SMTP-Server',
    smtpPort: 'SMTP-Port',
    smtpSecure: 'SMTP verwendet TLS von Anfang an',
    sentCopies: 'Gesendete Kopien',
    sentCopyServer: 'Der Mailserver speichert sie',
    sentCopyClient: 'NocoSupport speichert sie',
    sentCopiesHint:
      'Antworten von Kunden werden über gesendete Kopien Tickets zugeordnet. Wählen Sie NocoSupport, wenn der Server per SMTP Gesendetes nicht aufbewahrt.',
    connecting: 'Wird verbunden…',
    username: 'Benutzername',
    password: 'Passwort',
    saved: 'Support-Postfach gespeichert',
    subject: 'Betreff',
    from: 'Von',
    cc: 'Cc',
    ccSeparator: ', ',
    supportMailbox: 'Support-Postfach',
    mailState: 'Status',
    ignoredReason: 'Grund für Ignorieren',
    ignoredByPerson: 'Manuell',
    filteredHint:
      'E-Mails von einem automatischen Absender wie noreply oder mailer-daemon oder mit einem Betreff, der eine automatische Antwort oder einen Unzustellbarkeitsbericht anzeigt, werden hier zurückgestellt.',
    threadNotFoundHint:
      'Diese E-Mail ist eine Antwort, aber die E-Mail, auf die sie antwortet, ist nicht hier (etwa aus dem eigenen Postfach von jemandem gesendet), oder die Ticketnummer im Betreff existiert nicht. Machen Sie ein Ticket daraus oder ignorieren Sie sie; sobald die ursprüngliche E-Mail hier eingeht, wird sie automatisch diesem Ticket zugeordnet.',
    threadConflictHint:
      'Die Ticketnummer im Betreff und die E-Mail, auf die geantwortet wird, verweisen auf verschiedene Tickets, daher muss eine Person entscheiden, wohin sie gehört.',
    processingFailedHint:
      'Bei der Verarbeitung dieser E-Mail ist ein unerwarteter Fehler aufgetreten. Sie wird bei jedem Abruf erneut versucht, oder Sie machen jetzt ein Ticket daraus oder ignorieren sie. Schlägt es weiter fehl, prüfen Sie das Serverprotokoll.',
    senderIgnoredHint:
      'Der Absender steht auf der Liste ignorierter Absender dieses Support-Postfachs. Ändern Sie die Liste in den Einstellungen des Postfachs.',
    handledAuto: 'Automatisch',
    handledManual: 'Manuell',
    filterMailbox: 'Support-Postfach',
    filterReason: 'Grund',
    filterHandling: 'Art der Bearbeitung',
    noMatches: 'Keine E-Mail passt zu diesen Filtern',
    reason: 'Braucht Aufmerksamkeit',
    noSubject: '(Kein Betreff)',
    noSender: 'Unbekannter Absender',
    noPending: 'Keine E-Mails warten auf Prüfung',
    pendingView: 'Anzeigen',
    pendingTab: 'Wartend',
    ignoredTab: 'Ignoriert',
    processedTab: 'Verarbeitet',
    ticket: 'Ticket',
    ticketGone: 'Ticket existiert nicht mehr',
    autoCreated: 'Ticket automatisch erstellt',
    autoAdded: 'Automatisch zum Ticket hinzugefügt',
    autoIgnored: 'Automatisch zurückgestellt',
    claimedBy: 'Von {{name}} zum Ticket gemacht',
    someone: 'jemandem',
    noProcessed: 'Keine verarbeiteten E-Mails',
    noProcessedHint:
      'E-Mails, die zu einem Ticket wurden oder in eines eingingen, erscheinen hier.',
    noIgnored: 'Keine ignorierten E-Mails',
    message: 'E-Mail',
    received: 'Eingegangen',
    ignoredAt: 'Ignoriert am',
    noPendingHint:
      'E-Mails, die eine Person brauchen, etwa von einem unbekannten Absender, erscheinen hier.',
    noIgnoredHint:
      'E-Mails, die eine Person ignoriert hat oder die als automatische E-Mails zurückgestellt wurden, erscheinen hier.',
    restore: 'Erneut verarbeiten',
    restoreHint:
      'Sie wird verarbeitet, als wäre sie gerade eingegangen: ein Ticket, wenn der Absender ein Kontakt ist, sonst zurück zu den ausstehenden E-Mails.',
    restored: 'E-Mail erneut verarbeitet',
    noBody: 'Noch kein Nachrichtentext verfügbar.',
    messageBody: 'Nachricht',
    messagePreview: 'Vorschau',
    bodyNotDownloaded: 'Der Text wurde nicht heruntergeladen',
    previewOnly:
      'Der Text wurde nicht heruntergeladen; dies ist die Vorschau des E-Mail-Anbieters.',
    bodyCut:
      'Diese E-Mail ist lang, daher wird nur ihr Anfang angezeigt ({{length}} Zeichen insgesamt).',
    fullBody: 'Ganzen Text anzeigen',
    bodyMissing:
      'Der Text der E-Mail konnte nicht heruntergeladen werden; lesen Sie das Original im Postfach.',
    refusedFiles: 'Nicht ins Ticket übernommene Anhänge: {{list}}',
    quoteHidden:
      'In dieser Antwort zitierte frühere E-Mails sind ausgeblendet.',
    quoteShown: 'Dies enthält die frühere E-Mail, die die Antwort zitiert.',
    showQuote: 'Anzeigen',
    hideQuote: 'Ausblenden',
    wholeMail: 'Ganze E-Mail anzeigen',
    willRefuseFiles:
      'Diese Anhänge werden nicht ins Ticket übernommen: {{list}}',
    refusedFile: '{{name}} ({{reason}})',
    refusalReasons: {
      FILE_TYPE_BLOCKED: 'Dateityp nicht erlaubt',
      FILE_TOO_LARGE: 'über der Größenbeschränkung',
      FILE_TYPE_MISMATCH: 'Inhalt passt nicht zur Dateiendung',
      MAIL_TOO_MANY_ATTACHMENTS: 'über der Anhangsbeschränkung',
      FILES_TOO_MANY: 'mehr Dateien, als eine Nachricht fasst',
      FILE_NOT_FETCHED: 'konnte nicht heruntergeladen werden',
    },
    attachments: 'Anhänge',
    claim: 'Ticket erstellen',
    ticketTitle: 'Tickettitel',
    claimed: 'E-Mail in ein Ticket umgewandelt',
    repliesTo: 'Antwort auf',
    namedTickets: 'Genannte Tickets',
    namedViaSeparator: '; ',
    namedVia: {
      reply:
        'Die E-Mail, auf die direkt geantwortet wird, gehört zu diesem Ticket',
      thread: 'Eine frühere E-Mail in der Antwortkette gehört zu diesem Ticket',
      subject: 'Der Betreff enthält die Nummer dieses Tickets',
    },
    wentInto: 'Eingegangen in',
    handling: 'Bearbeitet',
    claimAs: 'Bearbeiten als',
    joinTicket: 'Zu Ticket #{{number}} hinzufügen',
    newTicket: 'Neues Ticket erstellen',
    joined: 'Zu Ticket #{{number}} hinzugefügt',
    joinReopens:
      'Ticket #{{number}} hat seine Frist zum Wiederöffnen überschritten; das Hinzufügen der E-Mail öffnet es wieder.',
    company: 'Unternehmen',
    chooseCompany: 'Unternehmen auswählen',
    existingContact: 'Bestehender Kontakt',
    newContact: 'Neuer Kontakt',
    email: 'E-Mail',
    phone: 'Telefon',
    jobTitle: 'Position',
    addedOnClaim:
      'Diese Adresse wird dem Kontakt hinzugefügt, wenn die E-Mail zu einem Ticket wird.',
    otherAddress:
      'Dieser Kontakt verwendet bereits eine andere Adresse. Wählen Sie einen anderen Kontakt oder legen Sie einen für {{sender}} an.',
    contactName: 'Name des Kontakts',
    contact: 'Kontakt',
    chooseContact: 'Passenden Kontakt auswählen',
    retryProcessing: 'Erneut versuchen',
    ignore: 'E-Mail ignorieren',
    ignoreTitle: '„{{subject}}“ ignorieren?',
    ignoreHint:
      'Sie wird nach Ignoriert verschoben, und erneute Abrufe erstellen kein Ticket daraus. Sie kann jederzeit erneut verarbeitet werden.',
    ignored: 'E-Mail ignoriert',
    ignoreLater: 'Ignorieren',
    ignoreOnlyThis: 'Nur diese E-Mail',
    ignoreAddress: 'Alle E-Mails von {{address}}',
    ignoreDomain: 'Alle E-Mails von {{domain}}',
    ignoredWithSender: 'Alle E-Mails von {{rule}} ignoriert',
    ignoredOthers_one:
      '{{count}} weitere wartende E-Mail dieses Absenders wurde ebenfalls ignoriert.',
    ignoredOthers_other:
      '{{count}} weitere wartende E-Mails dieses Absenders wurden ebenfalls ignoriert.',
    retryCreated: 'Zu Ticket #{{number}} gemacht',
    retryAdded: 'Zu Ticket #{{number}} hinzugefügt',
    retryWaiting: 'Erneut versucht; die E-Mail braucht weiterhin eine Person',
    retryUnchanged:
      'Erneuter Versuch nicht erfolgreich; die E-Mail wartet weiterhin',
    mergedHint:
      'Dieses Ticket wurde zusammengeführt. Antworten Sie auf dem Zielticket.',
    mergedIntoBefore: 'Dieses Ticket wurde zusammengeführt in ',
    mergedIntoAfter: '. Antworten Sie dort.',
    openTarget: 'Zielticket öffnen',
    rejected: 'Nicht angenommen für: {{addresses}}',
    refreshUnavailable:
      'Der aktuelle Zustellstatus ist nicht verfügbar. Aktualisieren Sie, bevor Sie einen erneuten Versuch beschließen.',
    retryDelivery: 'E-Mail erneut senden',
    sentByMail: 'E-Mail',
    ackSent: 'Eingangsbestätigung · {{status}}',
    recipients: {
      to: 'An',
      cc: 'Cc',
      none: 'Keine',
      edit: 'Cc ändern',
      addCc: 'Cc hinzufügen',
      addAddress: '{name} in Cc setzen',
      invalidAddress: 'Das ist keine gültige E-Mail-Adresse',
      done: 'Fertig',
      noOptions: 'Geben Sie eine E-Mail-Adresse für Cc ein',
      saveFailed: 'Cc wurde nicht gespeichert',
    },
    envelope: {
      from: 'Von',
      to: 'An',
      cc: 'Cc',
      ccMore: '{{count}} weitere',
    },
    merge: 'Ticket zusammenführen',
    mergeHint:
      'Dieses Ticket in ein anderes desselben Kontakts zusammenführen. Dieses Ticket wird geschlossen und behält seinen Inhalt; spätere Antworten des Kunden darauf gehen an das andere.',
    merged: 'Ticket zusammengeführt',
    target: 'Zielticket',
    chooseTarget: 'Tickets nach Titel oder Nummer suchen',
    mergeActivity:
      '{{actor}} hat diese Unterhaltung mit einem anderen Ticket zusammengeführt.',
    mergedIntoActivity:
      '{{actor}} hat dieses Ticket in #{{number}} zusammengeführt und es geschlossen',
    mergedFromActivity:
      '{{actor}} hat #{{number}} in dieses Ticket zusammengeführt',
    failed:
      'Diese Aktion konnte nicht abgeschlossen werden. Prüfen Sie den aktuellen Stand und versuchen Sie es erneut.',
    reasons: {
      MAIL_SERVER_IN_USE:
        'Über diesen Server ist ein Postfach verbunden. Entfernen Sie zuerst diese Verbindung.',
      MAIL_SERVER_NOT_FOUND: 'Dieser Mailserver existiert nicht mehr.',
      MAIL_ADDRESS_TAKEN:
        'Diese Adresse ist bereits für einen anderen Benutzer oder ein anderes Support-Postfach verbunden.',
      MAIL_SENDER_UNKNOWN: 'Absender braucht einen passenden Kontakt',
      MAIL_CONTACT_INACTIVE: 'Kontakt oder Unternehmen ist inaktiv',
      MAIL_IGNORED: 'Von einer Person ignoriert',
      MAIL_FILTERED: 'Automatisch gefiltert',
      MAIL_SENDER_IGNORED: 'Ignorierter Absender',
      MAIL_CONTACT_EMAIL_DIFFERS:
        'Dieser Kontakt verwendet bereits eine andere Adresse. Wählen Sie einen anderen Kontakt oder legen Sie einen an.',
      MAIL_CC_INVALID: 'Ein Support-Postfach kann nicht in Cc gesetzt werden.',
      MAIL_CONTACT_EMAIL_TAKEN:
        'Ein anderer Kontakt dieses Unternehmens verwendet bereits die Adresse des Absenders.',
      MAIL_CONTENT_INCOMPLETE:
        'Text konnte nicht automatisch heruntergeladen werden',
      MAIL_PROCESSING_FAILED: 'Fehler, wird erneut versucht',
      MAIL_SYNC_FAILED:
        'Dieses Postfach konnte nicht abgerufen werden. Prüfen Sie seine Verbindung.',
      MAIL_THREAD_NOT_FOUND: 'Beantwortetes Ticket nicht gefunden',
      MAIL_THREAD_FORBIDDEN: 'Absender gehört nicht zu diesem Ticket',
      MAIL_THREAD_CONFLICT: 'Passt zu mehreren Tickets',
      MAIL_TICKET_CLOSED:
        'Ticket hat seine Frist zum Wiederöffnen überschritten',
      MAILBOX_DISABLED: 'Dieses Support-Postfach ist deaktiviert',
      MAIL_SUBMIT_UNCERTAIN:
        'Das Sendeergebnis ist unsicher. Ein erneuter Versuch verwendet dieselbe Sendeanfrage.',
      SMTP_RECIPIENTS_REJECTED:
        'Einige Empfänger wurden abgelehnt. Angenommene Empfänger erhalten keine weitere Kopie.',
      MAIL_RETRY_NOT_ELIGIBLE:
        'Dieses Ergebnis kann nicht erneut versucht werden. Aktualisieren Sie den Zustellstatus.',
      MAIL_MERGE_CUSTOMER_MISMATCH:
        'Wählen Sie ein Ticket desselben Unternehmens und Kontakts',
      MAIL_MERGE_SELF: 'Wählen Sie ein anderes Zielticket',
      MAIL_ALREADY_MERGED: 'Ein gewähltes Ticket wurde bereits zusammengeführt',
      MAIL_CONTACT_INVALID:
        'Die E-Mail-Adresse des Kontakts muss mit dem Absender übereinstimmen',
      MAIL_ACCOUNT_INVALID:
        'Wählen Sie eine Absenderidentität, die zu diesem Service-Postfach gehört',
      MAIL_ACCOUNT_INACTIVE:
        'Verbinden oder aktivieren Sie zuerst dieses E-Mail-Konto',
      MAIL_SERVICE_USER_REQUIRED:
        'Wählen Sie ein aktives dediziertes Servicekonto',
      MAIL_TOO_MANY_ATTACHMENTS:
        'Die Nachricht überschreitet die zulässige Anzahl an Anhängen',
      FILE_TOO_LARGE: 'Ein Anhang überschreitet die Upload-Größenbeschränkung',
      other: 'Diese Nachricht muss geprüft werden',
    },
    delivery: {
      unsubmitted: 'Nicht übermittelt',
      pending: 'Eingereiht',
      submitting: 'Wird gesendet',
      accepted: 'Gesendet',
      failed: 'Fehlgeschlagen',
      unknown: 'Ergebnis unbekannt',
    },
  },
  ...system,
  ...inbox,
  fileUi: {
    ...fileUi.fileUi,
    'files.previewUnavailable':
      'Diese Datei kann hier nicht angezeigt werden; laden Sie sie herunter, um sie zu öffnen.',
  },
  'inbox.description':
    'Genehmigungen, die auf Ihre Entscheidung warten, und Benachrichtigungen für Sie.',
  'inbox.outcomes.approved': 'Genehmigt',
  'inbox.outcomes.rejected': 'Abgelehnt',
  integrations: {
    status: {
      connected: 'Verbunden',
      off: 'Aus',
      error: 'Fehlerhaft',
      notConfigured: 'Nicht konfiguriert',
    },
    setUp: 'Einrichten',
    manage: 'Verwalten',
    view: 'Anzeigen',
    failed: 'Laden fehlgeschlagen',
  },
  connectionNotifications: {
    title: 'Benachrichtigungen',
    description:
      'Die Gruppen und Kanäle, in die diese Verbindung Benachrichtigungen gepostet hat. Fehlgeschlagene können erneut versucht werden; eine mit unbekanntem Ergebnis wird nicht erneut gesendet.',
    sent: 'Gesendet',
    pending: 'Wird gesendet',
    failed: 'Fehlgeschlagen',
    unknown: 'Unbekannt',
    retry: 'Erneut versuchen',
    retried_one: '{{count}} Benachrichtigung erneut versucht.',
    retried_other: '{{count}} Benachrichtigungen erneut versucht.',
    retryFailed:
      'Der erneute Versuch ist fehlgeschlagen. Versuchen Sie es später noch einmal.',
    retryReason: 'Von der Verbindungsseite erneut versucht',
    log: 'Protokoll anzeigen',
    empty: 'Diese Verbindung hat noch keine Benachrichtigungen gepostet.',
    loadFailed: 'Das Gesendete konnte nicht geladen werden.',
    noAccess:
      'Um das Gesendete zu sehen, ist Zugriff auf das Benachrichtigungsprotokoll nötig.',
  },
  connections: {
    description:
      'Alles, was das Supportsystem mit anderen Systemen verbindet, gruppiert nach Zweck.',
    groups: {
      channels: {
        title: 'Ticketkanäle',
        description: 'Woher Kunden Ihnen Tickets senden können.',
      },
      tasks: {
        title: 'Aufgaben',
        description:
          'Aufgaben eröffnen oder verfolgen einen Eintrag in diesen Systemen: Ist er dort erledigt, ist auch die Aufgabe erledigt.',
      },
      notifications: {
        title: 'Ticket-Push',
        description:
          'Neue Tickets, SLA-Verletzungen und Tickets, die niemand übernommen hat, werden in diese Team-Chats gepostet.',
      },
      agentRead: {
        title: 'Lesezugriff für Agenten',
        description:
          'Woraus der Ticket-Assistent und Untersuchungen lesen dürfen. Nur Lesezugriff; dort wird nichts geschrieben.',
      },
    },
    agentRead: {
      github: {
        description:
          'Liest Issues, Pull Requests, Release Notes und Code in den von Ihnen gewählten Repositorys.',
        repos_one: '{{count}} Repository',
        repos_other: '{{count}} Repositorys',
        none: 'Kein Repository gewählt',
      },
      documents: {
        description:
          'Liest Seiten anderer Websites ein, damit der Agent daraus antworten und sie zitieren kann.',
        sources_one: '{{count}} Quelle',
        sources_other: '{{count}} Quellen',
        none: 'Keine hinzugefügt',
      },
    },
  },
  channels: {
    status: {
      enabled: 'Aktiviert',
      configured: 'Konfiguriert',
      disabled: 'Deaktiviert',
      notConfigured: 'Nicht konfiguriert',
      connected: 'Verbunden',
      connecting: 'Wird verbunden',
      connectionFailed: 'Verbindung fehlgeschlagen',
    },
    setUp: 'Einrichten',
    manage: 'Verwalten',
    view: 'Anzeigen',
    // The lines of a channel's card on the Connections page.
    lines: {
      // As the Connections plugin names a connection's state.
      state: 'Status',
      address: 'Adresse',
      mailboxes: 'Postfächer',
      accesses: 'Zugänge',
      problems: 'Probleme',
      sources: 'Quellen',
    },
    failed: 'Laden fehlgeschlagen',
    portal: {
      description:
        'Kunden melden sich unter {{address}} an, um Tickets einzureichen und zu verfolgen.',
      copy: 'Portaladresse kopieren',
      copied: 'Portaladresse kopiert',
      open: 'Portal öffnen',
      switch: 'Supportportal einschalten',
      offTitle: 'Supportportal ausschalten?',
      offDescription:
        'Kunden können keine Tickets mehr ansehen oder einreichen. Ihre Tickets und Konten bleiben erhalten, und alles ist wieder da, wenn Sie es erneut einschalten.',
      offAction: 'Ausschalten',
      changed:
        'Jemand hat diese Einstellung gerade geändert. Jetzt wird der neueste Stand angezeigt; bitte versuchen Sie es erneut.',
      saveFailed: 'Speichern nicht möglich. Versuchen Sie es später erneut.',
    },
    email: {
      description:
        'An ein Support-Postfach gesendete E-Mails werden zu Tickets.',
      summary_one: '{{count}} Postfach empfängt',
      summary_other: '{{count}} Postfächer empfangen',
      problem_one: 'Bei {{count}} schlägt die Synchronisierung fehl',
      problem_other: 'Bei {{count}} schlägt die Synchronisierung fehl',
    },
    feishu: {
      description:
        'Ein Thema in einer einem Unternehmen zugeordneten Lark- oder Feishu-Themengruppe eröffnet ein Ticket, ebenso eine Erwähnung des Bots in einer Chatgruppe.',
      summary_one: '{{count}} Gruppe einem Unternehmen zugeordnet',
      summary_other: '{{count}} Gruppen Unternehmen zugeordnet',
    },
    whatsapp: {
      description:
        'Ein Kunde, der an Ihre WhatsApp-Nummer schreibt, eröffnet ein Ticket.',
      summary_one: '{{count}} Kunde einem Kontakt zugeordnet',
      summary_other: '{{count}} Kunden Kontakten zugeordnet',
    },
    discord: {
      description:
        'Eine Erwähnung des Bots in einem einem Unternehmen zugeordneten Discord-Kanal eröffnet ein Ticket.',
      summary_one: '{{count}} Kanal einem Unternehmen zugeordnet',
      summary_other: '{{count}} Kanäle Unternehmen zugeordnet',
    },
    teams: {
      description:
        'Eine Erwähnung des Bots in einem einem Unternehmen zugeordneten Teams-Kanal eröffnet ein Ticket.',
      summary_one: '{{count}} Kanal einem Unternehmen zugeordnet',
      summary_other: '{{count}} Kanäle Unternehmen zugeordnet',
    },
    form: {
      copy: 'Formularadresse kopieren',
      copied: 'Formularadresse kopiert',
      open: 'Formular öffnen',
      description:
        'Eine öffentliche Seite, auf der jemand ohne Konto eine Anfrage sendet, die der Support prüft und per E-Mail beantwortet.',
    },
    wechat: {
      description:
        'Ein Kunde, der aus WeChat an Ihr Kundenservice-Konto schreibt, eröffnet ein Ticket.',
      summary_one: '{{count}} Kunde einem Kontakt zugeordnet',
      summary_other: '{{count}} Kunden Kontakten zugeordnet',
    },
    slack: {
      description:
        'Eine Erwähnung des Bots in einem einem Unternehmen zugeordneten Slack-Kanal eröffnet ein Ticket.',
      summary_one: '{{count}} Kanal einem Unternehmen zugeordnet',
      summary_other: '{{count}} Kanäle Unternehmen zugeordnet',
    },
    api: {
      description:
        'Das System eines Kunden erstellt Tickets und tauscht Nachrichten aus.',
      summary_one: '{{count}} Zugang',
      summary_other: '{{count}} Zugänge',
      problem_one: '{{count}} Webhook fehlerhaft',
      problem_other: '{{count}} Webhooks fehlerhaft',
    },
  },
  navigation: {
    ...system.navigation,
    github: 'GitHub',
    changePassword: 'Passwort ändern',
    channels: 'Kanäle',
    connections: 'Verbindungen',
    connectionDetail: 'Verbindung',
    connectPlatform: 'Plattform verbinden',
    feishuGroups: 'Feishu / Lark',
    slackGroups: 'Slack',
    discordGroups: 'Discord',
    teamsGroups: 'Teams',
    whatsappGroups: 'WhatsApp',
    wechatGroups: 'WeChat',
    integrations: 'Integrationen',
    agent: 'Agent',
    agentSettings: 'Agent',
    insights: 'Auswertungen',
    agentEvals: 'Evaluierungen',
    skills: 'Skills',
    knowledgeSection: 'Agenten und Wissen',
    knowledge: 'Wissen',
    knowledgeGaps: 'Wissenslücken',
    knowledgeSources: 'Externe Dokumente',
    models: 'Modelle',
    usage: 'Nutzung',
    apiClients: 'API-Zugang',
    feishu: 'Lark / Feishu',
    slack: 'Slack',
    whatsapp: 'WhatsApp',
    discord: 'Discord',
    teams: 'Microsoft Teams',
    wechat: 'WeChat',
    form: 'Webformular',
    support: 'Support',
    companies: 'Unternehmen',
    contacts: 'Kontakte',
    customers: 'Kunden',
    services: 'Leistungskatalog',
    myTickets: 'Meine Tickets',
    tickets: 'Alle Tickets',
    ticketViews: { sla: 'SLA-Risiko', status: 'Status', tags: 'Tags' },
    tags: 'Tags',
    workflows: 'Workflow-Verwaltung',
    tasks: 'Aufgaben',
    approvals: 'Genehmigungen',
    assignmentRules: 'Zuweisungsregeln',
    channelNotifications: 'Ticket-Push',
    demoData: 'Demodaten',
    inbox: 'Posteingang',
    descriptions: {
      services:
        'Die Supportleistungen, die Kunden kaufen, mit ihren Antwort- und Lösungszielen.',
      tags: 'Die Tags, die Tickets nach Bereich ordnen, und ihre Farben.',
      assignmentRules:
        'An wen ein neues Ticket geht, nach Unternehmen, Leistung, Quelle oder Tags.',
      channelNotifications:
        'Neue Tickets, Tickets mit SLA-Verletzung und nicht zugewiesene Tickets in die Chatkanäle Ihres Teams posten.',
      workflows:
        'Die Workflows für Tickets, Aufgaben und Genehmigungen und jeder ihrer Läufe.',
      channels:
        'Wie Kunden Tickets senden: E-Mail, Chat-Apps, Webformular, API und mehr.',
      connections:
        'Alles, was das Supportsystem mit anderen Systemen verbindet: Ticketkanäle, die Systeme, denen Aufgaben folgen, und was der Agent liest.',
      integrations:
        'GitHub, Linear, Jira und mehr verbinden, um deren Issues aus Aufgaben heraus zu eröffnen oder zu verfolgen.',
      agent:
        'Was der Agent an Tickets tut, welches Modell er verwendet und was er darf.',
      models:
        'Die KI-Modelldienste, die der Agent aufruft, und ihre Schlüssel.',
      agentEvals:
        'Wie der Skill jeder Fähigkeit mit einem echten Modell bei seinem Evaluierungsset abschneidet, und jedes Ergebnis.',
      demoData:
        'Einen Demodatensatz importieren, um die Anwendung auszuprobieren, und ihn wieder entfernen.',
    },
  },
  app: { ...system.app, title: 'NocoSupport' },
  'navigation.brandHome': 'NocoSupport-Startseite',
  'routeOverlay.openPage': 'Ganze Seite öffnen',
  settings: {
    ...system.settings,
    assignedRoles: 'Zugewiesene Rollen',
    backToSource: 'Zurück zur vorherigen Seite',
    editUser: 'Benutzer bearbeiten',
    noAssignedRoles: 'Keine zugewiesenen Rollen',
    noRoleAccess:
      'Dieser Benutzer kann sich weiterhin anmelden und die Grundfunktionen seines Kontos nutzen. Über Rollen wird kein fachlicher Zugriff gewährt.',
    noRolesFound: 'Keine Rollen gefunden.',
    revokeRoleHint:
      'Der durch die aufgeführten Rollen gewährte Zugriff wird entfernt.',
    revokeRoleTitle: 'Rollen von „{{name}}“ entziehen?',
    roleFilterIncomplete:
      'Wählen Sie sowohl einen Rollenbereich als auch eine Rolle, oder setzen Sie die Filter zurück.',
    searchRoles: 'Rollen suchen',
    selectRoles: 'Rollen auswählen',
    total_one: '{{count}} Benutzer',
    total_other: '{{count}} Benutzer',
    usersDescription: 'Konten, Zugriff und aktive Sitzungen verwalten.',
    invalidEmail: 'Geben Sie eine gültige E-Mail-Adresse ein',
    userActionSaved: {
      disable: 'Benutzer „{{name}}“ deaktiviert',
      enable: 'Benutzer „{{name}}“ aktiviert',
      revokeSessions: 'Aktive Sitzungen von „{{name}}“ beendet',
    },
    roleFilter: 'Nach Rolle filtern',
    disableTitle: 'Benutzer „{{name}}“ deaktivieren?',
    disableHint:
      'Dieser Benutzer kann sich nicht mehr anmelden, und bestehende Sitzungen werden beendet.',
    enableTitle: 'Benutzer „{{name}}“ aktivieren?',
    enableHint: 'Dieser Benutzer kann sich wieder anmelden.',
    revokeTitle: 'Sitzungen von „{{name}}“ beenden?',
    revokeHint: 'Dieser Benutzer muss sich erneut anmelden.',
    passwordPolicy:
      'Das Passwort erfüllt die aktuelle Passwortrichtlinie nicht.',
    categories: { business: 'Geschäftskonfiguration' },
    resetPassword: {
      action: 'Passwort zurücksetzen',
      title: 'Passwort von „{{name}}“ zurücksetzen',
      description:
        'Teilen Sie das neue Passwort auf sicherem Weg mit; nach der Anmeldung kann es über das Kontomenü geändert werden.',
      new: 'Neues Passwort',
      hint: 'Mindestens 8 Zeichen',
      confirm: 'Neues Passwort bestätigen',
      save: 'Passwort zurücksetzen',
      tooShort: 'Das neue Passwort braucht mindestens 8 Zeichen',
      tooLong: 'Das neue Passwort darf höchstens 128 Zeichen haben',
      mismatch: 'Die beiden Passwörter stimmen nicht überein',
      saved: 'Das Passwort von „{{name}}“ wurde zurückgesetzt',
    },
    userViews: {
      label: 'Kontoarten',
      staff: 'Mitarbeitende',
      customers: 'Kundenkonten',
    },
    customerCompany: 'Unternehmen',
  },
  actions: {
    ...system.actions,
    create: 'Erstellen',
    edit: 'Bearbeiten',
    add: 'Hinzufügen',
    saving: 'Wird gespeichert…',
    signInAgain: 'Erneut anmelden',
    refresh: 'Aktualisieren',
  },
  'status.sessionExpired':
    'Ihre Sitzung ist abgelaufen. Melden Sie sich erneut an, um fortzufahren.',
  'status.deniedPage': 'Sie haben keine Berechtigung, diese Seite zu öffnen.',
  'auth.forgotNoMail':
    'Zum Zurücksetzen eines Passworts wird E-Mail benötigt, die noch nicht eingerichtet ist. Kunden: Wenden Sie sich an Ihren Support-Anbieter. Mitarbeitende: Bitten Sie einen Administrator, Ihr Passwort zurückzusetzen.',
  'auth.identityFailed': 'Die Anwendung konnte nicht geöffnet werden',
  'auth.identityFailedDescription':
    'Ihre Kontodaten konnten nicht bestätigt werden. Prüfen Sie Ihre Verbindung und versuchen Sie es erneut, oder melden Sie sich ab.',
  authz: {
    collections: {
      companies: 'Unternehmen',
      contacts: 'Kontakte',
      companyServices: 'Leistungen der Kunden',
      services: 'Leistungskatalog',
      tickets: 'Tickets',
      tasks: 'Aufgaben',
      approvals: 'Genehmigungen',
    },
    sections: { support: 'Support' },
    companies: { title: 'Unternehmen' },
    contacts: { title: 'Kontakte' },
    companyServices: { title: 'Leistungen der Kunden' },
    tickets: { title: 'Tickets' },
    tasks: { title: 'Aufgaben' },
    approvals: { title: 'Genehmigungen' },
    recordAccess: {
      ticketsInvolved:
        'Tickets, für die sie verantwortlich sind oder an denen sie beteiligt sind',
      tasksInvolved:
        'Aufgaben, für die sie verantwortlich sind oder die sie erstellt haben',
      approvalsAssigned: 'Ihnen zugewiesene Genehmigungen',
      approvalsApplied: 'Von ihnen angeforderte Genehmigungen',
    },
    actions: {
      connect: 'Postfach verbinden',
      claim: 'E-Mail übernehmen',
      convert: 'Ticket erstellen',
      ignore: 'E-Mail ignorieren',
      retry: 'Zustellung wiederholen',
      merge: 'Tickets zusammenführen',
      view: 'Anzeigen',
      create: 'Erstellen',
      edit: 'Bearbeiten',
      delete: 'Löschen',
      read: 'Lesen',
      update: 'Aktualisieren',
      handle: 'Bearbeiten',
      assign: 'Zuweisen',
      decide: 'Entscheiden',
      evaluate: 'Evaluierungen ausführen',
    },
    settings: {
      imGroups: 'Gruppenchats',
      agent: 'Agent',
      helpCenter: 'Hilfecenter',
      apiClients: 'API-Zugang',
      feishu: 'Lark / Feishu',
      slack: 'Slack',
      github: 'GitHub',
      linear: 'Linear',
      jira: 'Jira',
      studio: 'NocoStudio',
      whatsapp: 'WhatsApp',
      discord: 'Discord',
      teams: 'Microsoft Teams',
      wechat: 'WeChat',
      webForm: 'Webformular',
      formRequests: 'Formularanfragen',
      mailboxes: 'Support-Postfächer',
      pendingMail: 'Ausstehende E-Mails',
      mailOperations: 'E-Mail-Vorgänge an Tickets',
      services: 'Leistungskatalog',
      tags: 'Tags',
      workflows: 'Workflow-Verwaltung',
      assignmentRules: 'Zuweisungsregeln',
      channelNotifications: 'Ticket-Push',
      demoData: 'Demodaten',
    },
    permissionSets: { agent: 'Supportmitarbeiter', supervisor: 'Supervisor' },
  },
  support: {
    moreFields: 'Weitere Felder',
    loadMore_one: 'Mehr laden ({{count}} übrig)',
    loadMore_other: 'Mehr laden ({{count}} übrig)',
    unknownOutcome: {
      message:
        'Das Ergebnis der letzten Übermittlung ist unbekannt: Sie wurde möglicherweise übernommen oder nicht.',
      blocked:
        'Klären Sie die letzte Übermittlung, bevor Sie geänderte Inhalte übermitteln.',
      resend: 'Erneut senden',
      check: 'Prüfen, ob sie übernommen wurde',
      notFound:
        'Die letzte Übermittlung wurde nicht gefunden. Senden Sie sie erneut oder verwerfen Sie sie und bearbeiten Sie weiter.',
      manual:
        'Aktualisiert. Prüfen Sie, ob die letzte Übermittlung bereits auf der Seite steht.',
      alreadyThere: 'Sie ist vorhanden',
      discard: 'Letzte Übermittlung verwerfen',
      checkFailed:
        'Die Prüfung wurde nicht abgeschlossen. Versuchen Sie es später erneut.',
      found: 'Die letzte Übermittlung wurde übernommen.',
    },
    none: 'Nicht festgelegt',
    yes: 'Ja',
    no: 'Nein',
    copied: 'Kopiert',
    openTicketCount_one: '{{count}} offen',
    openTicketCount_other: '{{count}} offen',
    copyFailed:
      'Kopieren nicht möglich. Markieren Sie den Text und kopieren Sie ihn selbst.',
    noCreatePermission:
      'Bitten Sie einen Administrator um die Berechtigung zum Erstellen.',
    filters: { clear: 'Filter zurücksetzen' },
    fields: { updatedAt: 'Aktualisiert', owner: 'Verantwortlich' },
    actions: {
      label: 'Aktionen',
      more: 'Aktionen für {{name}}',
      moreActions: 'Weitere Aktionen',
      open: 'Öffnen',
      edit: 'Bearbeiten',
      delete: 'Löschen',
    },
    error: {
      requestFailed:
        'Laden nicht möglich. Prüfen Sie Ihre Verbindung und versuchen Sie es erneut.',
      forbidden:
        'Sie haben keine Berechtigung, dies anzusehen. Wenden Sie sich an einen Administrator.',
      notFound: 'Dieser Datensatz existiert nicht oder wurde gelöscht.',
    },
    saveError: {
      changed:
        'Jemand anderes hat diesen Datensatz gerade geändert. Jetzt wird die neueste Version angezeigt.',
      forbidden: 'Sie haben keine Berechtigung, dies zu ändern.',
      failed: 'Speichern nicht möglich. Versuchen Sie es später erneut.',
      unclear:
        'Das Speichern konnte nicht bestätigt werden; der aktuelle Stand wird angezeigt.',
    },
    deleteError: {
      forbidden:
        'Sie haben keine Berechtigung, dies zu löschen. Wenden Sie sich an einen Administrator.',
      failed: 'Löschen nicht möglich. Versuchen Sie es später erneut.',
    },
    ownerInvalid: 'Dieser Benutzer existiert nicht oder wurde deaktiviert.',
    tooLong: 'Verwenden Sie höchstens {{max}} Zeichen',
    nameTooLong: 'Verwenden Sie höchstens {{max}} Zeichen',
    nameCount: '{{count}} von {{max}} Zeichen',
    nameCounter: '{{count}} / {{max}}',
    picker: {
      empty: 'Keine Treffer',
      loadFailed: 'Die Optionen konnten nicht geladen werden.',
    },
    property: {
      createNamed: '„{name}“ erstellen',
      search: 'Suchen…',
      noOptions: 'Keine Optionen',
      copy: 'Kopieren',
      edit: '{label} bearbeiten',
      open: '{label} öffnen',
    },
  },
  companies: {
    title: 'Unternehmen',
    filters: {
      allTypes: 'Alle Typen',
      allStatuses: 'Alle Status',
      service: {
        active: 'Mit Leistung',
        expiring: 'Läuft bald ab',
        expired: 'Abgelaufen',
        none: 'Keine Leistung',
      },
    },
    card: {
      openTickets: 'Offene Tickets',
      noOpenTickets: 'Keine offenen Tickets',
      breached_one: '{{count}} verletzt',
      breached_other: '{{count}} verletzt',
      atRisk_one: '{{count}} gefährdet',
      atRisk_other: '{{count}} gefährdet',
      urgent_one: '{{count}} dringend',
      urgent_other: '{{count}} dringend',
      lastActivity: 'Letzte Ticketaktivität',
      noTickets: 'Noch keine Tickets',
      columns: {
        company: 'Name',
        tickets: 'Offene Tickets',
        service: 'Leistung',
        owner: 'Verantwortlich',
        activity: 'Aktualisiert',
      },
      service: {
        active: 'Mit Leistung',
        expiresIn_one: 'Läuft in {{count}} Tag ab',
        expiresIn_other: 'Läuft in {{count}} Tagen ab',
        expiresToday: 'Läuft heute ab',
        expired: 'Abgelaufen',
        none: 'Keine Leistung',
      },
    },
    fields: {
      name: 'Vollständiger Name',
      shortName: 'Kurzname',
      type: 'Typ',
      industry: 'Branche',
      country: 'Land / Region',
      state: 'Bundesland / Provinz',
      city: 'Stadt',
      address: 'Adresse',
      website: 'Website',
      linkedin: 'LinkedIn',
      annualRevenue: 'Jahresumsatz',
      currency: 'Währung',
      amount: 'Betrag',
      employees: 'Mitarbeitende',
      description: 'Über',
      owner: 'Verantwortlich',
      status: 'Status',
      shareTickets: 'Tickets teilen',
      portal: 'Kundenportal',
      portalSignIn: 'Kann sich anmelden',
      location: 'Standort',
    },
    type: {
      direct: 'Direkt',
      partner: 'Partner',
      distributor: 'Distributor',
      other: 'Sonstige',
    },
    industry: {
      software: 'Software',
      manufacturing: 'Fertigung',
      equipment: 'Maschinen und Anlagen',
      medical: 'Medizintechnik',
      retail: 'Einzelhandel',
      ecommerce: 'E-Commerce',
      logistics: 'Logistik',
      telecom: 'Telekommunikation',
      finance: 'Finanzen',
      education: 'Bildung',
      healthcare: 'Gesundheitswesen',
      energy: 'Energie',
      construction: 'Bauwesen',
      government: 'Behörden und öffentlicher Sektor',
      media: 'Medien',
      consulting: 'Beratung',
      hospitality: 'Gastgewerbe',
      other: 'Sonstige',
    },
    employees: {
      '1-10': '1–10',
      '11-50': '11–50',
      '51-200': '51–200',
      '201-500': '201–500',
      '501-1000': '501–1.000',
      '1001-5000': '1.001–5.000',
      '5000+': 'Mehr als 5.000',
    },
    regionNames: {
      TW: 'Taiwan, China',
      HK: 'Hongkong, China',
      MO: 'Macau, China',
    },
    subdivisions: {
      'CN-11': 'Peking',
      'CN-12': 'Tianjin',
      'CN-13': 'Hebei',
      'CN-14': 'Shanxi',
      'CN-15': 'Innere Mongolei',
      'CN-21': 'Liaoning',
      'CN-22': 'Jilin',
      'CN-23': 'Heilongjiang',
      'CN-31': 'Shanghai',
      'CN-32': 'Jiangsu',
      'CN-33': 'Zhejiang',
      'CN-34': 'Anhui',
      'CN-35': 'Fujian',
      'CN-36': 'Jiangxi',
      'CN-37': 'Shandong',
      'CN-41': 'Henan',
      'CN-42': 'Hubei',
      'CN-43': 'Hunan',
      'CN-44': 'Guangdong',
      'CN-45': 'Guangxi',
      'CN-46': 'Hainan',
      'CN-50': 'Chongqing',
      'CN-51': 'Sichuan',
      'CN-52': 'Guizhou',
      'CN-53': 'Yunnan',
      'CN-54': 'Xizang',
      'CN-61': 'Shaanxi',
      'CN-62': 'Gansu',
      'CN-63': 'Qinghai',
      'CN-64': 'Ningxia',
      'CN-65': 'Xinjiang',
      'CN-71': 'Taiwan',
      'CN-91': 'Hongkong',
      'CN-92': 'Macau',
    },
    status: { active: 'Aktiv', inactive: 'Inaktiv' },
    empty: {
      title: 'Noch keine Unternehmen',
      description:
        'Legen Sie ein Kundenunternehmen an und fügen Sie dann seine Kontakte und Leistungen hinzu.',
      noResults: 'Keine Unternehmen passen zu Ihren Filtern',
    },
    create: {
      action: 'Neues Unternehmen',
      title: 'Neues Unternehmen',
      success: 'Unternehmen „{{name}}“ erstellt',
    },
    quickCreate: {
      placeholder:
        'Vollständiger Name des Unternehmens, dann Enter zum Erstellen',
      shortNamePlaceholder: 'Kurzname',
    },
    form: {
      linkedinInvalid:
        'Geben Sie die Adresse einer LinkedIn-Unternehmensseite ein, etwa linkedin.com/company/acme',
      currencyRequired: 'Wählen Sie die Währung des Betrags',
      revenueInvalid:
        'Geben Sie einen ganzzahligen Betrag mit bis zu 16 Stellen ein',
      nameRequired: 'Geben Sie einen Unternehmensnamen ein',
      websiteInvalid:
        'Geben Sie eine URL ein, die mit http:// oder https:// beginnt',
      ownerRequired: 'Wählen Sie einen Verantwortlichen',
      ownerPlaceholder: 'Personen suchen',
      createFailed:
        'Das Unternehmen konnte nicht erstellt werden. Versuchen Sie es später erneut.',
      countryInvalid: 'Wählen Sie ein Land oder eine Region aus der Liste',
      stateInvalid: 'Wählen Sie ein Bundesland oder eine Provinz aus der Liste',
    },
    detail: {
      portalPeople_one: '{{count}} Kontakt',
      portalPeople_other: '{{count}} Kontakte',
      title: 'Unternehmen',
      ownerLine: 'Verantwortlich: {{name}}',
      card: 'Details',
    },
    tabs: {
      label: 'Ansichten des Unternehmens',
      contacts: 'Kontakte',
      services: 'Leistungen',
      tickets: 'Tickets',
      tasks: 'Aufgaben',
      attachments: 'Anhänge',
    },
    tabsDenied:
      'Sie haben keine Berechtigung, Kontakte, Leistungen, Tickets oder Aufgaben anzusehen. Wenden Sie sich an einen Administrator.',
    logo: {
      change: 'Logo ändern',
      upload: 'Logo hochladen',
      replace: 'Logo ersetzen',
      remove: 'Logo entfernen',
      hint: 'PNG, JPEG, WebP oder GIF, bis 2 MB',
      uploading: 'Logo wird hochgeladen',
      updated: 'Logo aktualisiert',
      removed: 'Logo entfernt',
      notImage: 'Wählen Sie ein PNG-, JPEG-, WebP- oder GIF-Bild',
      tooLarge: 'Das Logo darf höchstens 2 MB groß sein',
      forbidden:
        'Sie haben keine Berechtigung, das Logo dieses Unternehmens zu ändern',
      failed:
        'Das Logo konnte nicht aktualisiert werden. Versuchen Sie es erneut.',
      removeFailed:
        'Das Logo konnte nicht entfernt werden. Versuchen Sie es erneut.',
    },
    delete: {
      title: 'Unternehmen „{{name}}“ löschen?',
      description:
        'Dies kann nicht rückgängig gemacht werden. Nur ein Unternehmen ohne Kontakte oder Leistungen kann gelöscht werden.',
      success: 'Unternehmen „{{name}}“ gelöscht',
      inUse:
        'Dieses Unternehmen hat noch Kontakte oder Leistungen. Löschen Sie diese zuerst.',
    },
    tasks: {
      emptyTitle: 'Noch keine Aufgaben',
      emptyDescription:
        'Aufgaben, die mit Tickets dieses Unternehmens verknüpft sind, werden hier aufgeführt.',
    },
  },
  contacts: {
    title: 'Kontakte',
    filters: {
      employedOnly: 'Beschäftigt',
      leftOnly: 'Ausgeschieden',
      portalOn: 'Kann sich anmelden',
      portalOff: 'Kann sich nicht anmelden',
      searchCompany: 'Unternehmen suchen',
    },
    fields: {
      name: 'Name',
      company: 'Unternehmen',
      phone: 'Telefon',
      email: 'E-Mail',
      jobTitle: 'Position',
      gender: 'Geschlecht',
      employed: 'Beschäftigt',
      primary: 'Hauptkontakt',
      owner: 'Verantwortlich',
      portalAccess: 'Portalanmeldung',
    },
    // The contact list's one column for the phone over the email.
    columns: { reach: 'Kontakt' },
    portalBadge: {
      on: 'Kann sich anmelden',
      off: 'Kein Portalzugang',
      lastSignIn: 'Zuletzt angemeldet {{time}}',
      neverSignedIn: 'Noch nicht angemeldet',
    },
    gender: { unknown: 'Unbekannt', male: 'Männlich', female: 'Weiblich' },
    badge: {
      primary: 'Hauptkontakt',
      left: 'Ausgeschieden',
    },
    empty: {
      title: 'Noch keine Kontakte',
      description:
        'Ein Kontakt gehört zu einem Unternehmen. Fügen Sie einen auf der Seite des Unternehmens hinzu oder legen Sie hier einen an.',
      noResults: 'Keine Kontakte passen zu Ihren Filtern',
    },
    tabs: {
      label: 'Ansichten des Kontakts',
      tickets: 'Tickets',
      tasks: 'Aufgaben',
    },
    tabsDenied:
      'Sie dürfen die Tickets oder Aufgaben dieses Kontakts nicht ansehen.',
    directory: {
      search: 'Kontakte suchen',
      searchPlaceholder: 'Name, Position, Telefon oder E-Mail suchen…',
      noMatch: 'Keine passenden Kontakte',
      former_one: '{{count}} ehemaliger Kontakt',
      former_other: '{{count}} ehemalige Kontakte',
      copy: '{{field}} kopieren',
      viewAll: 'Alle {{count}} Kontakte',
    },
    companyEmpty: {
      title: 'Noch keine Kontakte',
      description:
        'Fügen Sie Kontakte hinzu, damit Tickets mit den Personen verknüpft werden können, die sie melden.',
    },
    create: {
      action: 'Neuer Kontakt',
      title: 'Neuer Kontakt',
      success: 'Kontakt „{{name}}“ erstellt',
    },
    quickCreate: {
      placeholder: 'Name des Kontakts, dann Enter zum Erstellen',
    },
    form: {
      primary: 'Hauptkontakt',
      portalPasswordLength: 'Verwenden Sie 8 bis 128 Zeichen.',
      regeneratePassword: 'Anderes Passwort erzeugen',
      nameRequired: 'Geben Sie einen Namen ein',
      companyRequired: 'Wählen Sie ein Unternehmen',
      companyPlaceholder: 'Unternehmen suchen',
      companyInactive:
        'Dieses Unternehmen ist inaktiv, daher können keine Kontakte hinzugefügt werden',
      companyNotFound: 'Dieses Unternehmen existiert nicht oder wurde gelöscht',
      emailInvalid: 'Geben Sie eine gültige E-Mail-Adresse ein',
      emailTaken:
        'Dieses Unternehmen hat bereits einen Kontakt mit dieser E-Mail-Adresse',
      phoneInvalid: 'Das Format der Telefonnummer ist ungültig',
      ownerPlaceholder: 'Der Verantwortliche des Unternehmens',
      createFailed:
        'Der Kontakt konnte nicht erstellt werden. Versuchen Sie es später erneut.',
    },
    detail: {
      title: 'Kontakt',
      card: 'Details',
      portal: 'Kundenportal',
      channels: 'Kanäle',
      letGo: 'Lösen',
      letGoDone: 'Gelöst',
      letGoFailed: 'Nicht gelöst; versuchen Sie es erneut',
      unmatched: 'Nicht zugeordnet',
      match: 'Zuordnen',
      matchPick: 'Jemanden wählen, der in den Gruppen geschrieben hat',
      matchedElsewhere: '{{name}} (jetzt {{contact}})',
      inGroup: '{{name}} · {{group}}',
      matched: 'Zugeordnet',
      matchFailed: 'Nicht zugeordnet; versuchen Sie es erneut',
    },
    primary: {
      set: '„{{name}}“ zum Hauptkontakt gemacht',
      replaced:
        '„{{name}}“ zum Hauptkontakt gemacht; „{{previous}}“ ist es nicht mehr',
    },
    delete: {
      title: 'Kontakt „{{name}}“ löschen?',
      description: 'Dies kann nicht rückgängig gemacht werden.',
      success: 'Kontakt „{{name}}“ gelöscht',
    },
    portal: {
      on: 'An',
      off: 'Aus',
      lastSignIn: 'Zuletzt angemeldet {{time}}',
      neverSignedIn: 'Nie angemeldet',
      needsEmail: 'Fügen Sie zuerst eine E-Mail-Adresse hinzu',
      signInWithEmail:
        'Die Anmeldung erfolgt mit der E-Mail-Adresse des Kontakts',
      signsInWithEmail: 'Meldet sich mit der eigenen E-Mail-Adresse an',
      notEmployed:
        'Der Kontakt ist ausgeschieden; der Zugang kann nicht eingeschaltet werden',
      companyInactive:
        'Das Unternehmen ist inaktiv; der Zugang kann nicht eingeschaltet werden',
      emailTaken: 'Diese E-Mail-Adresse wird von einem anderen Konto verwendet',
      created: { title: 'Portalzugang für „{{name}}“ ist eingeschaltet' },
      reset: { title: 'Passwort von „{{name}}“ zurückgesetzt' },
      email: 'Anmelde-E-Mail',
      password: 'Anfangspasswort',
      copyEmail: 'E-Mail kopieren',
      copyPassword: 'Passwort kopieren',
      once: 'Das Passwort wird nur dieses eine Mal angezeigt. Geben Sie es dem Kunden auf sicherem Weg und bitten Sie ihn, es nach der Anmeldung zu ändern.',
      done: 'Fertig',
      disable: {
        title: 'Portalzugang für „{{name}}“ ausschalten?',
        description:
          'Die Person kann sich nicht mehr anmelden, und angemeldete Geräte werden sofort abgemeldet. Beim erneuten Einschalten wird ein neues Passwort erzeugt.',
        confirm: 'Ausschalten',
        done: 'Portalzugang für „{{name}}“ ist ausgeschaltet',
      },
      resetAction: 'Passwort zurücksetzen',
      resetConfirm: {
        title: 'Passwort von „{{name}}“ zurücksetzen?',
        description:
          'Das alte Passwort funktioniert sofort nicht mehr, und angemeldete Geräte werden abgemeldet.',
        confirm: 'Zurücksetzen',
      },
      resetFailed:
        'Das Passwort konnte nicht zurückgesetzt werden. Versuchen Sie es später erneut.',
      accessOff:
        'Der Portalzugang ist ausgeschaltet; schalten Sie ihn zuerst ein.',
    },
  },
  companyServices: {
    add: 'Leistung hinzufügen',
    addTitle: 'Leistung hinzufügen',
    editTitle: 'Leistung bearbeiten',
    field: {
      service: 'Leistung',
      startDate: 'Startdatum',
      endDate: 'Enddatum',
      status: 'Status',
    },
    status: {
      notStarted: 'Nicht begonnen',
      active: 'Aktiv',
      expiring: 'Läuft bald ab',
      expired: 'Abgelaufen',
    },
    empty: {
      title: 'Noch keine Leistungen',
      description:
        'Fügen Sie die Leistungen hinzu, die dieses Unternehmen gekauft hat, samt Laufzeit, damit seine Tickets deren SLA folgen.',
    },
    form: {
      servicePlaceholder: 'Leistung auswählen',
      serviceRequired: 'Wählen Sie eine Leistung',
      startRequired: 'Wählen Sie ein Startdatum',
      endRequired: 'Wählen Sie ein Enddatum',
      endBeforeStart: 'Das Enddatum darf nicht vor dem Startdatum liegen',
      termOverlap:
        'Eine andere Leistung deckt diese Daten ab. Ändern Sie zuerst deren Daten.',
      serviceDisabled: 'Diese Leistung ist deaktiviert. Wählen Sie eine andere',
      companyInactive:
        'Dieses Unternehmen ist inaktiv, daher können keine Leistungen hinzugefügt werden.',
      optionsFailed: 'Die Optionen konnten nicht geladen werden.',
      noOptions:
        'Noch keine Leistungen verfügbar. Bitten Sie einen Supervisor, sie zum Leistungskatalog hinzuzufügen.',
      addFailed:
        'Die Leistung konnte nicht hinzugefügt werden. Versuchen Sie es später erneut.',
      saveFailed: 'Speichern nicht möglich. Versuchen Sie es später erneut.',
      changed:
        'Jemand anderes hat diese Leistung gerade geändert. Das Formular zeigt jetzt die neueste Version.',
    },
    added: 'Leistung „{{name}}“ hinzugefügt',
    saved: 'Leistung „{{name}}“ gespeichert',
    delete: {
      title: 'Leistung „{{name}}“ löschen?',
      description:
        'Dies kann nicht rückgängig gemacht werden. Die Tickets dieses Unternehmens folgen dann nicht mehr der SLA dieser Leistung.',
      success: 'Leistung „{{name}}“ gelöscht',
    },
  },
  services: {
    title: 'Leistungskatalog',
    description:
      'Die Leistungen, die Sie anbieten, jeweils mit Antwort- und Lösungszielen.',
    readOnly:
      'Sie können dies nur ansehen. Wenden Sie sich an einen Administrator, um es zu ändern.',
    new: 'Neue Leistung',
    newTitle: 'Neue Leistung',
    default: 'Standard',
    companies_one: '{{formatted}} Unternehmen',
    companies_other: '{{formatted}} Unternehmen',
    warnBeforeValue: 'Gefährdet {{duration}} vorher',
    reorder: {
      handle: '„{{name}}“ zum Umsortieren ziehen',
      moveUp: 'Nach oben',
      moveDown: 'Nach unten',
      moved: '„{{name}}“ verschoben',
      changed:
        'Der Katalog wurde gerade von jemand anderem geändert. Der neueste Stand wird angezeigt.',
      unknown:
        'Das Speichern der Reihenfolge konnte nicht bestätigt werden. Die aktuelle Reihenfolge wird angezeigt.',
    },
    detail: {
      yes: 'Ja',
      no: 'Nein',
    },
    defaultMustBeEnabled: 'Die Standardleistung muss aktiviert sein',
    defaultHint:
      'Tickets eines Kunden ohne aktive Leistung folgen der Standardleistung.',
    search: {
      label: 'Leistungen suchen',
      placeholder: 'Leistungsnamen suchen…',
    },
    status: { enabled: 'Aktiviert', disabled: 'Deaktiviert' },
    hours: {
      always: '24×7',
      custom: 'Benutzerdefiniert',
      range: '{{from}}–{{to}}',
      separator: ', ',
    },
    duration: {
      minutes_one: '{{count}} Minute',
      minutes_other: '{{count}} Minuten',
      hours_one: '{{count}} Stunde',
      hours_other: '{{count}} Stunden',
      days_one: '{{count}} Tag',
      days_other: '{{count}} Tage',
    },
    sections: {
      targets: 'Ziele',
    },
    fields: {
      name: 'Name',
      description: 'Beschreibung',
      enabled: 'Aktiviert',
      warnBefore: 'Gefährdet',
      warnValue: '{{priority}} · {{kind}} gefährdet',
      warnUnit: '{{priority}} · {{kind}} Einheit für gefährdet',
      hoursMode: 'Arbeitszeiten',
      workDays: 'Arbeitstage',
      dayStart: 'Beginn',
      dayEnd: 'Ende',
      timezone: 'Zeitzone',
      timezonePlaceholder: 'Zeitzonen suchen',
      priority: 'Priorität',
      targetsHint:
        'Lassen Sie ein Ziel leer, um es nicht zu verfolgen; eine Änderung gilt für danach erstellte Tickets. Lassen Sie Gefährdet leer, um nicht zu markieren; bleibt weniger Zeit als dieser Wert, ist das Ticket gefährdet, und eine Änderung gilt sofort für nicht abgeschlossene Tickets.',
      targetLimit: 'Ziel',
      targetValue: '{{priority}} · {{kind}}',
      targetUnit: '{{priority}} · {{kind}} Einheit',
    },
    priority: {
      urgent: 'Dringend',
      high: 'Hoch',
      normal: 'Normal',
      low: 'Niedrig',
    },
    kind: {
      firstResponse: 'Erste Antwort',
      nextResponse: 'Nächste Antwort',
      resolution: 'Lösung',
    },
    unit: { minutes: 'Minuten', hours: 'Stunden', days: 'Tage' },
    form: {
      nameRequired: 'Geben Sie einen Namen ein',
      nameTaken: 'Eine Leistung mit diesem Namen existiert bereits',
      warnNotShorter: 'Muss kürzer als das Ziel sein',
      warnNeedsTarget: 'Legen Sie zuerst das Ziel fest',
      workDaysRequired: 'Wählen Sie mindestens einen Arbeitstag',
      dayStartRequired: 'Geben Sie eine Startzeit ein',
      dayEndRequired: 'Geben Sie eine Endzeit ein',
      dayEndBeforeStart: 'Die Endzeit muss nach der Startzeit liegen',
      timezoneInvalid: 'Wählen Sie eine gültige Zeitzone',
      targetInvalid:
        'Geben Sie eine ganze Zahl größer als 0 ein oder lassen Sie das Feld leer',
      targetTooLong: 'Höchstens 366 Tage',
      defaultRequired: 'Es muss eine Standardleistung geben.',
      changed: 'Jemand anderes hat diese Leistung gerade geändert.',
      loadLatest: 'Neueste Version laden',
      saveFailed: 'Speichern nicht möglich. Versuchen Sie es später erneut.',
      invalid: 'Prüfen Sie die markierten Felder und versuchen Sie es erneut.',
    },
    saved: 'Leistung „{{name}}“ gespeichert',
    discard: {
      title: 'Nicht gespeicherte Änderungen verwerfen?',
      description: 'Ihre Änderungen an dieser Leistung gehen verloren.',
      cancel: 'Weiter bearbeiten',
      confirm: 'Verwerfen',
    },
    empty: {
      title: 'Noch keine Leistungen',
      description:
        'Legen Sie eine Leistung mit Antwort- und Lösungszielen für jede Priorität an.',
      noResults: 'Keine Leistungen passen zu Ihrer Suche',
    },
    delete: {
      title: 'Leistung „{{name}}“ löschen?',
      description:
        'Dies kann nicht rückgängig gemacht werden. Eine Leistung, die Kunden nutzen, kann nicht gelöscht, aber deaktiviert werden.',
      success: 'Leistung „{{name}}“ gelöscht',
      inUse:
        'Kunden nutzen diese Leistung. Sie können sie stattdessen deaktivieren.',
      defaultRequired:
        'Dies ist die Standardleistung. Machen Sie zuerst eine andere Leistung zum Standard.',
    },
  },
  supportEdit: {
    changed: 'Jemand hat diesen Datensatz gerade geändert.',
    loadLatest: 'Neueste laden',
    saveFailed: 'Speichern nicht möglich. Versuchen Sie es später erneut.',
    discardTitle: 'Nicht gespeicherte Änderungen verwerfen?',
    discardDescription: 'Ihre Änderungen gehen verloren.',
    keepEditing: 'Weiter bearbeiten',
    discard: 'Verwerfen',
  },
  listToolbar: {
    filters: 'Filter',
    filtersApplied: 'Filter ({{count}} aktiv)',
    removeFilter: 'Filter {{name}} entfernen',
    keyword: 'Stichwort',
    searchIn: {
      companies: 'Unternehmen suchen',
      contacts: 'Kontakte suchen',
      tickets: 'Tickets suchen',
      tasks: 'Aufgaben suchen',
      approvals: 'Genehmigungen suchen',
      files: 'Dateien suchen',
      users: 'Benutzer suchen',
      groups: 'Gruppen suchen',
      mail: 'E-Mails suchen',
      formRequests: 'Formularanfragen suchen',
      executions: 'Ausführungen suchen',
    },
  },
  tickets: {
    title: 'Tickets',
    description: 'Alle Tickets, die Kunden eingereicht oder Sie erfasst haben.',
    views: {
      all: 'Nicht erledigt',
      mine: 'Meine Tickets',
      unassigned: 'Nicht zugewiesen',
      awaitingReply: 'Wartet auf Antwort',
      warning: 'Gefährdet',
      breached: 'Verletzt',
      everything: 'Alle Tickets',
    },
    filters: {
      allStatuses: 'Alle Status',
      wholeChannel: 'Alle',
      searchOwner: 'Personen suchen',
      searchCompany: 'Unternehmen suchen',
      createdPresets: {
        today: 'Heute',
        last7: 'Letzte 7 Tage',
        last30: 'Letzte 30 Tage',
        thisMonth: 'Dieser Monat',
      },
      unknown: 'Unbekannt',
    },
    fields: {
      number: '#',
      title: 'Titel',
      description: 'Beschreibung',
      company: 'Unternehmen',
      contact: 'Kontakt',
      service: 'Leistung',
      source: 'Kanal',
      mergedFrom: 'Zusammengeführt aus',
      impact: 'Auswirkung',
      externalId: 'Externe ID',
      externalIdShort: 'ID',
      priority: 'Priorität',
      status: 'Status',
      tags: 'Tags',
      owner: 'Verantwortlich',
      participants: 'Beteiligte',
      sla: 'SLA',
      createdAt: 'Erstellt',
      updatedAt: 'Aktualisiert',
      pausedUntil: 'Pausiert bis',
    },
    number: '#{{number}}',
    moreTags: '{{count}} weitere Tags: {{names}}',
    participantsCount: '{{count}} Personen',
    pausedUntilShort: 'bis {{time}}',
    status: { open: 'Offen', paused: 'Pausiert', done: 'Erledigt' },
    delete: {
      title: 'Ticket „{{name}}“ löschen?',
      description:
        'Das Ticket und sein Verlauf werden dauerhaft gelöscht. Verknüpfte Aufgaben bleiben, ohne Verknüpfung.',
      success: 'Ticket {{number}} „{{name}}“ gelöscht',
      notManual:
        'Ein vom Kunden eingereichtes Ticket kann nicht gelöscht werden. Sie können es stattdessen schließen.',
      hasApprovals:
        'Dieses Ticket hat Genehmigungen und kann daher nicht gelöscht werden. Sie können es stattdessen schließen.',
    },
    marks: {
      awaitingReply: 'Wartet auf Antwort',
      openWork: 'Beim Team',
      openWorkHint: 'Eine verknüpfte Aufgabe oder Genehmigung ist noch offen',
    },
    substatus: {
      open: 'Offen',
      new: 'Neu',
      inProgress: 'In Bearbeitung',
      waitingInternal: 'Wartet auf Team',
      waitingCustomer: 'Wartet auf Kunden',
      scheduled: 'Zurückgestellt',
      resolved: 'Gelöst',
      closed: 'Geschlossen',
    },
    noteEdit: {
      action: 'Bearbeiten',
      label: 'Notiz',
      save: 'Speichern',
      edited: 'Bearbeitet',
      empty: 'Eine Notiz darf nicht leer sein',
      denied: 'Nur der Verfasser einer Notiz kann sie bearbeiten',
      gone: 'Diese Notiz existiert nicht mehr',
      failed:
        'Die Notiz wurde nicht gespeichert. Bitte versuchen Sie es erneut',
    },
    noteDelete: {
      action: 'Löschen',
      title: 'Diese Notiz löschen?',
      description:
        'Ihr Text und ihre Dateien werden dauerhaft gelöscht und können nicht wiederhergestellt werden. Der Verlauf behält eine Zeile, wer sie wann gelöscht hat.',
      done: 'Notiz gelöscht',
      line: '{{name}} hat eine Notiz gelöscht',
    },
    priorityLine: 'Priorität: {{priority}}',
    source: {
      api: 'API',
      email: 'E-Mail',
      feishu: 'Lark / Feishu',
      slack: 'Slack',
      whatsapp: 'WhatsApp',
      discord: 'Discord',
      teams: 'Microsoft Teams',
      wechat: 'WeChat',
      form: 'Webformular',
      manual: 'Von Mitarbeitenden erfasst',
      portal: 'Kundenportal',
    },
    sourceHint: 'Kanal: {{name}}',
    copyLink: 'Ticketlink kopieren',
    mergedInto: 'Zusammengeführt in {{number}}',
    linkCopied: 'Ticketlink kopiert',
    impact: {
      self: 'Nur ich',
      team: 'Einige meiner Kollegen',
      business: 'Unser Betrieb steht still',
    },
    unassigned: 'Nicht zugewiesen',
    sla: {
      headerPaused: 'SLA pausiert',
      headerOk: 'SLA im Plan',
      headerMet: 'SLA eingehalten',
      headerMissed: 'SLA verfehlt',
      result: { met: 'Eingehalten', missed: 'Verfehlt' },
      title: 'SLA',
      status: {
        ok: 'Im Plan',
        warning: 'Gefährdet',
        breached: 'Verletzt',
        none: 'Nicht verfolgt',
      },
      remaining: 'Noch {{duration}}',
      overdue: '{{duration}} überfällig',
      dueAt: 'Fällig {{time}}',
      met: 'Eingehalten',
      metRounds_one: 'Einmal eingehalten',
      metRounds_other: '{{count}}-mal eingehalten',
      respondedLate: 'Verspätet geantwortet',
      completedLate: 'Verspätet gelöst',
      lateRounds: '{{late}} von {{total}} verspätet',
      earlierRounds: 'Davor: {{late}} von {{total}} verspätet',
      earlierRoundsMet: 'Davor: alle {{total}} eingehalten',
      paused: 'Pausiert',
      none: 'Nicht verfolgt',
      startsOnCustomerReply: 'Beginnt, wenn der Kunde antwortet',
      pausedTotal: 'Insgesamt pausiert',
      hours: 'Geschäftszeiten',
      noTargets: 'Diese Leistung legt keine SLA-Ziele fest.',
    },
    duration: {
      d: '{{d}} T.',
      h: '{{h}} Std.',
      m: '{{m}} Min.',
      hm: '{{h}} Std. {{m}} Min.',
      dh: '{{d}} T. {{h}} Std.',
    },
    create: {
      action: 'Neues Ticket',
      title: 'Neues Ticket',
      companyPlaceholder: 'Unternehmen suchen…',
      contactPlaceholder: 'Kontakte suchen…',
      contactNeedsCompany: 'Wählen Sie zuerst ein Unternehmen',
      descriptionPlaceholder:
        'Notieren Sie die eigenen Worte des Kunden aus dem Anruf, der E-Mail oder dem Chat.',
      ownerMe: 'Ich',
      created: 'Ticket {{number}} erstellt',
      discardTitle: 'Dieses Ticket verwerfen?',
      discardDescription: 'Ihre Eingaben gehen verloren.',
    },
    form: {
      titleRequired: 'Geben Sie einen Titel ein',
      companyRequired: 'Wählen Sie ein Unternehmen',
      contactRequired: 'Wählen Sie einen Kontakt',
      companyInactive:
        'Dieses Unternehmen ist inaktiv, daher können keine Tickets dafür erstellt werden',
      companyInvalid: 'Dieses Unternehmen existiert nicht',
      contactInvalid:
        'Dieser Kontakt ist ausgeschieden oder gehört zu einem anderen Unternehmen',
      tagInvalid: 'Ein Tag wurde deaktiviert oder gelöscht; wählen Sie erneut',
      participantInvalid:
        'Ein Beteiligter existiert nicht oder ist deaktiviert',
      serviceInvalid:
        'Diese Leistung kann für dieses Ticket nicht verwendet werden; wählen Sie erneut',
      tooLong: 'Höchstens {{max}} Zeichen',
      failed:
        'Das Ticket konnte nicht erstellt werden. Versuchen Sie es später erneut.',
      noService:
        'Der Leistungskatalog enthält noch keine Leistung; fügen Sie eine hinzu, bevor Sie ein Ticket erstellen.',
      noServiceOpenCatalog: 'Leistungskatalog öffnen',
      noServiceAskAdmin:
        'Der Leistungskatalog enthält noch keine Leistung. Bitten Sie einen Administrator, eine hinzuzufügen, und erstellen Sie dann das Ticket.',
      contentRequired: 'Geben Sie einen Text ein',
    },
    detail: {
      title: 'Ticket',
      editTitle: 'Titel bearbeiten',
      titleMore: 'Titelaktionen',
      readOnly:
        'Sie dürfen keine Tickets bearbeiten, daher können Sie dieses nur ansehen.',
      panes: { details: 'Details' },
    },
    claim: {
      action: 'Übernehmen',
      hint: 'Sich selbst als Verantwortlichen dieses Tickets eintragen',
      readOnly:
        'Noch niemand ist für dieses Ticket verantwortlich. Übernehmen Sie es, um daran zu arbeiten.',
      done: 'Übernommen: Sie sind jetzt für dieses Ticket verantwortlich',
      taken:
        'Dieses Ticket wurde gerade geändert; der neueste Stand wird angezeigt',
      failed: 'Das Ticket wurde nicht übernommen. Versuchen Sie es erneut.',
    },
    edit: {
      title: 'Ticket bearbeiten',
      saved: 'Ticket {{number}} gespeichert',
      descriptionFromCustomer:
        'Die Beschreibung stammt vom Kunden und kann nicht geändert werden. Ergänzen Sie Weiteres in einer Notiz.',
    },
    cards: { properties: 'Details', customer: 'Kunde' },
    queue: {
      view: 'Ansicht auswählen',
      sort: 'Sortieren',
      sorts: {
        'attention:desc': 'Dringendste zuerst',
        'updatedAt:desc': 'Zuletzt aktualisiert',
        'createdAt:desc': 'Neueste zuerst',
        'priority:desc': 'Höchste Priorität zuerst',
        'slaDueAt:asc': 'SLA am frühesten fällig',
      },
      empty: 'Hier gibt es keine Tickets',
      emptyHint:
        'Tickets, die zu dieser Ansicht und ihren Filtern passen, erscheinen hier.',
      more: 'Mehr laden',
      moreFailed: 'Weitere Tickets konnten nicht geladen werden.',
      changeOwner: 'Verantwortlich: {{name}}. Verantwortlichen ändern',
      previous: 'Vorheriges Ticket',
      next: 'Nächstes Ticket',
      stepper: 'Tickets in dieser Liste',
      position: '{{index}} / {{total}}',
      positionLabel: 'Ticket {{index}} von {{total}} in dieser Liste',
    },
    options: {
      failed: 'Optionen konnten nicht geladen werden.',
    },
    replyLanguage: {
      unknown: 'Noch nicht bekannt',
      found: 'Laut den Nachrichten des Kunden',
      sources: {
        detected: 'Aus den Nachrichten des Kunden',
        requested: 'Vom Kunden gewünscht',
        person: 'Von einem Kollegen gewählt',
      },
      translate: 'In {{language}} übersetzen',
      translated: 'In {{language}} übersetzt: Prüfen Sie es vor dem Senden',
      restore: 'Ihren Text wiederherstellen',
      failed:
        'Diese Antwort konnte nicht übersetzt werden. Versuchen Sie es gleich erneut.',
      off: 'Übersetzen ist ausgeschaltet. Schalten Sie es auf der Seite Agent ein.',
      unsentTitle: 'Diese Antwort ist noch nicht auf {{language}}',
      unsentDescription:
        'Der Kunde liest {{language}}, und diese Antwort ist noch in der Sprache, in der sie geschrieben wurde. Übersetzen Sie sie, um sie vor dem Senden zu prüfen, oder senden Sie sie unverändert, wenn sie bereits auf {{language}} ist.',
      otherTitle:
        'Diese Antwort ist auf {{translated}}, der Kunde liest {{language}}',
      otherDescription:
        'Diese Antwort wurde in {{translated}} übersetzt, nicht in die Sprache des Kunden ({{language}}). Übersetzen Sie sie in {{language}}, um sie vor dem Senden zu prüfen, oder senden Sie sie unverändert, wenn {{translated}} gewollt ist.',
      sendAnyway: 'Unverändert senden',
      customerLanguage: 'Sprache des Kunden',
      alreadyIn:
        'Die Antwort ist bereits auf {{language}}: nichts zu übersetzen.',
    },
    original: {
      label: 'Original · {{language}}',
      plain: 'Original',
      hint: 'Vor dem Senden maschinell übersetzt; der Kunde sieht nur die Übersetzung oben',
      hide: 'Original ausblenden',
      show: 'Original anzeigen',
    },
    sentText: 'Was gesendet wurde',
    translation: {
      label: 'Übersetzung',
      fromInto: 'Aus {{language}} in {{target}} übersetzt',
      into: 'In {{target}} übersetzt',
      titleLabel: 'Übersetzung: {{title}}',
      titleFromInto: 'Aus {{language}} in {{target}} übersetzt: {{title}}',
      pending: 'Wird übersetzt…',
      failed: 'Diese Nachricht konnte nicht übersetzt werden',
      hide: 'Übersetzung ausblenden',
      show: 'Übersetzung anzeigen',
      translateInto: 'In {{language}} übersetzen',
      translate: 'Übersetzen',
      translateTitle: 'Titel in {{language}} übersetzen',
      otherLanguage: 'Zielsprache auswählen',
      menuLabel: 'Übersetzen in',
      translated: 'Übersetzt',
      original: 'Original',
      retry: 'Erneut übersetzen',
      translateFailed:
        'Übersetzung nicht möglich. Versuchen Sie es später erneut.',
      noneNeeded: 'Bereits auf {{language}}: nichts zu übersetzen.',
      noneNeededAny: 'Nichts zu übersetzen.',
    },
    timeline: {
      label: 'Verlauf',
      issueComment: 'Kommentar zu {{label}}',
      issueCommenter: 'Jemand auf {{platform}}',
      customerOnly: 'Nur Nachrichten mit dem Kunden',
      showAll: 'Alle Nachrichten anzeigen',
      more: 'Nachrichtenaktionen',
      copyLink: 'Nachrichtenlink kopieren',
      linkCopied: 'Nachrichtenlink kopiert',
      copyMessage: 'Nachricht kopieren',
      flag: 'Als falsch markieren',
      flagged: 'Als falsch markiert; das zählt gegen das direkte Senden',
      flaggedMark: 'Als falsch markiert',
      unflag: 'Markierung als falsch aufheben',
      unflagged: 'Nicht mehr als falsch markiert',
      older: 'Frühere Einträge laden',
      olderFailed: 'Frühere Einträge konnten nicht geladen werden.',
      description: 'Beschreibung',
      customerMessage: 'Kundennachricht',
      repliedOn: 'Auf #{{number}} geantwortet',
      recordedBy: 'Erfasst von {{name}}',
      form: { name: 'Name', email: 'E-Mail', company: 'Unternehmen' },
      reply: 'Antwort',
      replyManual: 'Erfasste Antwort',
      note: 'Interne Notiz',
      system: 'System',
      agent: 'Agent',
      agents: {
        triage: 'Ticket-Einordnung',
        investigation: 'Tickets untersuchen',
        reply: 'Automatische Antwort',
      },
      customer: 'Kunde',
      someone: 'Jemand',
    },
    activity: {
      pausedReason: 'Grund: {{reason}}',
      created: '{{actor}} hat das Ticket erstellt',
      statusChanged: '{{actor}} hat den Status geändert: {{from}} → {{to}}',
      substatusChanged: '{{actor}} hat den Status geändert: {{from}} → {{to}}',
      priorityChanged:
        '{{actor}} hat die Priorität geändert: {{from}} → {{to}}',
      assigned:
        '{{actor}} hat den Verantwortlichen geändert: {{from}} → {{to}}',
      unassigned: '{{actor}} hat den Verantwortlichen {{from}} entfernt',
      tagsAdded: '{{actor}} hat die Tags {{names}} hinzugefügt',
      tagsRemoved: '{{actor}} hat die Tags {{names}} entfernt',
      participantsAdded: '{{actor}} hat die Beteiligten {{names}} hinzugefügt',
      participantsRemoved: '{{actor}} hat die Beteiligten {{names}} entfernt',
      serviceChanged: '{{actor}} hat die Leistung geändert: {{from}} → {{to}}',
      titleChanged: '{{actor}} hat das Ticket umbenannt',
      titleFrom: 'Vorher: {{title}}',
      titleTo: 'Jetzt: {{title}}',
      descriptionChanged: '{{actor}} hat die Beschreibung bearbeitet',
      fallback: '{{actor}} hat das Ticket aktualisiert',
      none: 'keine',
      separator: ', ',
      taskRef: '{{number}} „{{title}}“',
      taskRefTitle: '„{{title}}“',
      taskLinked: '{{actor}} hat die Aufgabe {{task}} verknüpft',
      taskUnlinked:
        '{{actor}} hat die Verknüpfung zur Aufgabe {{task}} aufgehoben',
      taskStatusChanged:
        '{{actor}} hat die Aufgabe {{task}} verschoben: {{from}} → {{to}}',
      taskDeleted: '{{actor}} hat die Aufgabe {{task}} gelöscht',
      approvalSubmitted:
        '{{actor}} hat die Genehmigung {{number}} ({{detail}}) an {{approver}} übermittelt',
      approvalSubmittedNoApprover:
        '{{actor}} hat die Genehmigung {{number}} ({{detail}}) übermittelt',
      approvalApproved: '{{actor}} hat {{number}} ({{detail}}) genehmigt',
      approvalRejected: '{{actor}} hat {{number}} ({{detail}}) abgelehnt',
      approvalWithdrawn: '{{actor}} hat {{number}} ({{detail}}) zurückgezogen',
      approvalDetailAmount: '{{item}}, {{amount}}',
      customerActor: '{{name}} (Kunde)',
      customerResolved: '{{actor}} hat es als gelöst markiert',
      viaAgent: '(Vorschlag des Agenten übernommen)',
      autoReply: 'Automatische Antwort',
      autoReplyInSentence: 'automatische Antwort',
      autoReplyUsed: '{{reply}} übernommen',
      autoReplyEdited: '{{reply}} bearbeitet',
      draftedByAgent: 'Vom Agenten entworfen',
      sentByAgent: 'Von KI gesendet',
      assignedByRule:
        'Durch die Zuweisungsregel „{{rule}}“ an {{to}} zugewiesen',
      assignedByRuleNoName: 'Durch eine Zuweisungsregel an {{to}} zugewiesen',
      autoClosed:
        'Automatisch geschlossen nach {{days}} Tagen ohne Antwort des Kunden',
      taskReturned:
        'Die Aufgabe {{task}} ist erledigt; das Ticket ist wieder in Bearbeitung',
      taskReturnedSame: 'Die Aufgabe {{task}} ist erledigt',
    },
    composer: {
      replyTo: 'Senden an',
      replyThrough: '{{channel}} von #{{number}}',
      replyViaWhy: 'wo der Kunde zuletzt geschrieben hat',
      chatFileTooLarge:
        'Dateien über {{size}} gehen nicht an {{channel}}: Der Kunde sieht einen Hinweis, dass einige Anhänge nicht gesendet wurden.',
      teamsFiles:
        'PNG-, JPEG- und statische GIF-Bilder bis {{size}} und 1024 × 1024 Pixel können inline gesendet werden. Andere Dateien werden erst als SharePoint-Links gesendet, nachdem ein Administrator Zugriff auf die Website des Kanals gewährt und das Team die aktualisierte App angenommen hat. Dateien, die nicht gesendet werden können, bleiben hier und werden dem Kunden als Anzahl gemeldet.',
      wechatFileMessages:
        'Jede Datei geht als eigene Nachricht an WeChat und verbraucht eine der fünf Nachrichten, die bis zur nächsten Nachricht des Kunden erlaubt sind. Dateien, die nicht passen, werden in der Antwort gezählt.',
      topicClosed:
        'Das {{channel}}-Thema dieses Tickets ist geschlossen, daher kann eine Antwort den Kunden nicht erreichen. Halten Sie sie in einer Notiz fest; sobald das Thema in {{channel}} wieder geöffnet ist und der Kunde dort schreibt, können Sie wieder antworten.',
      feishuLargeImage:
        'Bilder über {{size}} passen nicht in eine Feishu-Nachricht: Sie folgen ihr als eigene Dateien.',
      replyUnavailable:
        'Der Kunde kann dieses Ticket nicht sehen, daher würde eine Antwort ihn nicht erreichen. Verwenden Sie stattdessen eine interne Notiz.',
      windowClosed: {
        whatsapp:
          'WhatsApp-Beschränkung: {{hours}} Stunden nach der letzten Nachricht des Kunden lassen sich nur noch genehmigte Vorlagen senden. Senden Sie eine Vorlage, um ihn zu erreichen; sobald er wieder schreibt, können Sie antworten.',
        wechat:
          'Beschränkung des WeChat-Kundendienstes: {{hours}} Stunden nach der letzten Nachricht des Kunden ist keine Antwort mehr möglich. Sobald er wieder schreibt, können Sie antworten.',
      },
      messagesUsed:
        'Beschränkung des WeChat-Kundendienstes: höchstens fünf Nachrichten, bis der Kunde wieder schreibt, und sie sind aufgebraucht. Sobald er wieder schreibt, können Sie antworten.',
      groupRemoved:
        'Die {{channel}}-Gruppe, aus der dieses Ticket stammt, wurde entfernt, daher kann eine Antwort den Kunden nicht erreichen. Halten Sie sie in einer Notiz fest; sobald der Bot wieder in der Gruppe ist und sie erneut zugeordnet ist, eröffnen neue Nachrichten neue Tickets.',
      mailboxDisabled:
        'Das Support-Postfach „{{name}}“ ist ausgeschaltet, daher kann eine Antwort den Kunden nicht erreichen. Schreiben Sie eine Notiz oder schalten Sie das Postfach in seinen Einstellungen wieder ein.',
      channelOff:
        'Der Kanal dieses Tickets, {{channel}}, ist ausgeschaltet, daher kann eine Antwort den Kunden nicht erreichen. Schreiben Sie eine Notiz oder schalten Sie den Kanal in seinen Einstellungen wieder ein.',
      apiRevoked:
        'Alle API-Schlüssel dieses Unternehmens wurden widerrufen, daher kann eine Antwort den Kunden nicht erreichen. Schreiben Sie eine Notiz oder erstellen Sie in den API-Einstellungen einen neuen Schlüssel.',
      label: 'Antwort oder Notiz schreiben',
      close: 'Schließen',
      heading: {
        reply: 'Antwort an {{name}}',
      },
      draftWaiting: 'Die automatische Antwort hat einen Entwurf bereit',
      handoffWaiting:
        'Die automatische Antwort hat dies an einen Kollegen übergeben',
      modes: {
        reply: 'Antworten',
        note: 'Interne Notiz',
      },
      placeholder: {
        reply: 'Dem Kunden antworten…',
        note: 'Interne Notiz schreiben…',
      },
      hint: {
        replyPortal: 'Der Kunde sieht dies',
        note: 'Der Kunde sieht dies nicht',
      },
      send: {
        reply: 'Antworten',
        replyAndPause: 'Antworten & {{name}}',
        replyAndComplete: 'Antworten & lösen',
        replyAndClose: 'Antworten & schließen',
        more: 'Weitere Antwortoptionen',
        note: 'Interne Notiz hinzufügen',
      },
      count: '{{count}} / {{max}}',
      failed:
        'Nicht gesendet. Ihr Text bleibt erhalten; versuchen Sie es erneut.',
      stateChanged:
        'Der Status des Tickets hat sich gerade geändert, daher wurde nichts gesendet.',
      repliedAndPaused: 'Geantwortet; Ticket auf „{{name}}“ gesetzt',
      repliedAndCompleted: 'Geantwortet; Ticket gelöst',
      repliedAndClosed: 'Geantwortet; Ticket geschlossen',
    },
    transitions: {
      pause: 'Pausieren',
      resume: 'Fortsetzen',
      complete: 'Abschließen',
      reopen: 'Wieder öffnen',
      wake: 'Bei Fälligkeit fortsetzen',
      customerReplied: 'Bei Antwort des Kunden fortsetzen',
      changeOpenSubstatus: 'Status ändern',
      changePausedSubstatus: 'Status ändern',
      changeDoneSubstatus: 'Status ändern',
      autoClose: 'Ohne Antwort geschlossen',
      taskReturned: 'Nach Erledigung der Aufgabe fortgesetzt',
      customerResolved: 'Vom Kunden gelöst',
    },
    lifecycle: {
      auto: 'Automatisch: {{label}}',
      created: 'Erstellt',
      moved: 'Ticket auf „{{status}}“ gesetzt',
      blockers: {
        TICKET_HANDLE_DENIED: 'Sie dürfen dieses Ticket nicht bearbeiten.',
        fallback: 'Das ist gerade nicht möglich.',
      },
      reopenUntil: 'Eine Antwort des Kunden öffnet es bis {{time}} wieder',
      pausedUntilTitle: 'Zurückstellen bis',
      pausedReason: 'Grund',
      pausedReasonHint: 'Optional; nur Ihr Team kann ihn sehen',
      pausedUntilDate: 'Datum',
      pausedUntilTime: 'Uhrzeit',
      pausedUntilRequired:
        'Wählen Sie Datum und Uhrzeit, bis zu der pausiert werden soll',
      pausedUntilPast: 'Wählen Sie einen Zeitpunkt in der Zukunft',
      pauseConfirm: 'Zurückstellen',
    },
    customer: {
      left: 'Ausgeschieden',
      defaultService: 'Standardleistung',
      chooseService: 'Leistung auswählen',
      changeService: 'Ändern',
      expired: 'Beendet am {{date}}. Die SLA folgt weiterhin dieser Leistung.',
      serviceOption: '{{name}} · endet am {{date}}',
    },
    empty: {
      title: 'Noch keine Tickets',
      noOpen: 'Keine offenen Tickets',
      description:
        'Tickets, die Kunden im Portal einreichen oder die Sie erfassen, erscheinen hier.',
      companyTitle: 'Noch keine Tickets für dieses Unternehmen',
      companyDescription:
        'Erstellen Sie ein Ticket, um die Anfrage dieses Unternehmens zu erfassen.',
    },
    error: {
      notFound: 'Dieses Ticket existiert nicht oder wurde gelöscht.',
    },
    tasks: {
      title: 'Aufgaben',
      add: 'Aufgabe hinzufügen',
      new: 'Neue Aufgabe',
      fromIntegration: 'Aus einer Integration',
      githubFollow: 'Issue oder Pull Request verknüpfen',
      githubOpen: 'Neues Issue',
      notConnected: 'Nicht verbunden',
      link: 'Bestehende Aufgabe verknüpfen',
      empty: 'Keine verknüpften Aufgaben.',
      failed: 'Aufgaben konnten nicht geladen werden.',
      linkTitle: 'Bestehende Aufgabe verknüpfen',
      task: 'Aufgabe',
      taskPlaceholder: 'Aufgabentitel suchen…',
      taskRequired: 'Wählen Sie mindestens eine Aufgabe',
      linked: 'Aufgabe {{number}} „{{title}}“ verknüpft',
      linkedMany: '{{count}} Aufgaben verknüpft',
      unlinked: 'Verknüpfung zur Aufgabe {{number}} „{{title}}“ aufgehoben',
      copyLink: 'Aufgabenlink kopieren',
      linkCopied: 'Aufgabenlink kopiert',
      unlinkAction: 'Verknüpfung aufheben',
      unlinkConfirm: 'Verknüpfung zur Aufgabe {{number}} „{{title}}“ aufheben?',
      markDone: '„{{title}}“ als erledigt markieren',
      markNotDone: '„{{title}}“ als nicht erledigt markieren',
      completeHint: 'Als erledigt markieren',
      reopenHint: 'Als nicht erledigt markieren',
      unlinkFailed:
        'Die Verknüpfung konnte nicht aufgehoben werden. Versuchen Sie es später erneut.',
      linkFailed:
        'Die Aufgabe konnte nicht verknüpft werden. Versuchen Sie es später erneut.',
    },
  },
  tasks: {
    unlinkConfirm: {
      description:
        'Aufgabe und Ticket bleiben beide bestehen; nur die Verknüpfung zwischen ihnen wird entfernt. Sie können wieder verknüpft werden.',
      confirm: 'Verknüpfung aufheben',
      keep: 'Verknüpft lassen',
    },
    numberLabel: 'T-{{number}}',
    title: 'Aufgaben',
    description:
      'Ihre Aufgaben und die aller anderen, bearbeitet nach Fälligkeit.',
    views: {
      label: 'Aufgabenansichten',
      mine: 'Meine Aufgaben',
      all: 'Nicht erledigt',
      done: 'Erledigt',
    },
    sorts: {
      label: 'Sortieren',
      'dueAt:asc': 'Am frühesten fällig',
      'updatedAt:desc': 'Zuletzt aktualisiert',
      'createdAt:desc': 'Neueste zuerst',
    },
    new: 'Neue Aufgabe',
    platforms: {
      linear: {
        name: 'Linear',
        followItem: 'Issue verknüpfen',
        openItem: 'Neues Issue',
        followTitle: 'Linear-Issue verfolgen',
        openTitle: 'Neues Linear-Issue',
        followHint:
          'Titel, Beschreibung und Status kommen aus Linear. Verantwortlicher, Fälligkeit und Tickets bleiben hier.',
        openNoFiles:
          'Ein neues Linear-Issue nimmt keine Dateien an: Fügen Sie sie in Linear hinzu, sobald es angelegt ist.',
        linkLabel: 'Issue-Link',
        linkPlaceholder:
          'Linear-Issue-Link oder eine ID wie {{example}} einfügen',
        createLabel: 'Linear-Team',
        createPlaceholder: 'Team-Schlüssel, etwa ENG',
        repoInvalid: 'Geben Sie den Schlüssel des Teams ein, etwa ENG.',
        repoNotFound:
          'Linear hat kein solches Team, oder der API-Schlüssel kann es nicht erreichen.',
        statusFrom:
          'Erledigt folgt Linear: Die Aufgabe ist erledigt, wenn ihr Issue abgeschlossen oder abgebrochen wird',
        failed:
          'Linear hat kein solches Issue, oder der API-Schlüssel kann es nicht erreichen. Die Aufgabe bleibt unverändert, bis es wieder möglich ist.',
        openOn: 'In Linear öffnen',
        copyLink: 'Linear-Link kopieren',
        linkCopied: 'Linear-Link kopiert',
        followsHint: 'Titel, Beschreibung und Status kommen aus Linear.',
        followPlaceholder:
          'Linear-Issue-Link oder eine ID wie {{example}} einfügen, Enter zum Erstellen',
        openPlaceholder: 'Titel des neuen Linear-Issues, Enter zum Erstellen',
      },
      jira: {
        name: 'Jira',
        followItem: 'Arbeitselement verknüpfen',
        openItem: 'Neues Arbeitselement',
        followTitle: 'Jira-Arbeitselement verfolgen',
        openTitle: 'Neues Jira-Arbeitselement',
        followHint:
          'Titel, Beschreibung und Status kommen aus Jira. Verantwortlicher, Fälligkeit und Tickets bleiben hier.',
        openNoFiles:
          'Ein neues Jira-Arbeitselement nimmt keine Dateien an: Fügen Sie sie in Jira hinzu, sobald es angelegt ist.',
        linkLabel: 'Link zum Arbeitselement',
        linkPlaceholder:
          'Link zu einem Jira-Arbeitselement oder einen Schlüssel wie {{example}} einfügen',
        createLabel: 'Jira-Projekt',
        createPlaceholder: 'Projektschlüssel, etwa SUP',
        repoInvalid: 'Geben Sie den Schlüssel des Projekts ein, etwa SUP.',
        repoNotFound:
          'Jira hat kein solches Projekt, oder das Konto kann es nicht sehen.',
        statusFrom:
          'Erledigt folgt Jira: Die Aufgabe ist erledigt, wenn ihr Arbeitselement einen Status der Kategorie Fertig erreicht',
        failed:
          'Jira hat kein solches Arbeitselement, oder das Konto kann es nicht sehen. Die Aufgabe bleibt unverändert, bis es wieder möglich ist.',
        openOn: 'In Jira öffnen',
        copyLink: 'Jira-Link kopieren',
        linkCopied: 'Jira-Link kopiert',
        followsHint: 'Titel, Beschreibung und Status kommen aus Jira.',
        followPlaceholder:
          'Link zu einem Jira-Arbeitselement oder einen Schlüssel wie {{example}} einfügen, Enter zum Erstellen',
        openPlaceholder:
          'Titel des neuen Jira-Arbeitselements, Enter zum Erstellen',
      },
      studio: {
        name: 'NocoStudio',
        followItem: 'Bestehendes Issue verfolgen',
        openItem: 'Neues Issue',
        followTitle: 'NocoStudio-Issue verfolgen',
        openTitle: 'Neues NocoStudio-Issue',
        followHint:
          'Titel, Beschreibung und Status kommen aus NocoStudio; Verantwortlicher, Fälligkeit und verknüpfte Tickets bleiben hier.',
        openNoFiles: 'Ein neues NocoStudio-Issue nimmt keine Dateien an.',
        linkLabel: 'Issue-Link',
        linkPlaceholder: 'NocoStudio-Issue-Link oder ID einfügen (etwa PM-123)',
        createLabel: 'NocoStudio-Projekt',
        createPlaceholder: 'Projekt auswählen',
        repoInvalid: 'Wählen Sie ein Projekt.',
        repoNotFound:
          'NocoStudio hat kein solches Projekt, oder der Schlüssel kann es nicht sehen.',
        statusFrom:
          'Erledigt folgt NocoStudio: Die Aufgabe ist erledigt, sobald ihr Issue erledigt oder abgebrochen ist',
        failed:
          'NocoStudio hat kein solches Issue, oder der Schlüssel kann es nicht sehen. Die Aufgabe bleibt unverändert, bis es wieder gelesen werden kann.',
        openOn: 'In NocoStudio öffnen',
        copyLink: 'NocoStudio-Link kopieren',
        linkCopied: 'NocoStudio-Link kopiert',
        followsHint: 'Titel, Beschreibung und Status kommen aus NocoStudio.',
        followPlaceholder:
          'NocoStudio-Issue-Link oder ID einfügen (etwa PM-123), dann Enter drücken',
        openPlaceholder:
          'Titel des neuen NocoStudio-Issues, dann Enter drücken',
      },
    },
    external: {
      comments: {
        title: 'Kommentare auf {{platform}}',
        titleCount: 'Kommentare auf {{platform}} ({{count}})',
        empty: 'Noch keine Kommentare.',
        loadFailed: 'Die Kommentare konnten nicht geladen werden.',
        someone: 'Jemand',
        more: '{{count}} weitere anzeigen',
        fewer: 'Weniger anzeigen',
      },
      statusFromGithub:
        'Erledigt folgt GitHub: Die Aufgabe ist erledigt, wenn ihr Issue geschlossen oder ihr Pull Request gemergt wird',
      linkLabel: 'Link zu Issue oder Pull Request',
      linkPlaceholder:
        'Link zu einem GitHub-Issue oder Pull Request oder eine ID wie owner/repo#12 einfügen',
      createLabel: 'GitHub-Repository',
      createPlaceholder: 'owner/repository',
      open: 'Auf GitHub öffnen',
      copyLink: 'GitHub-Link kopieren',
      linkCopied: 'GitHub-Link kopiert',
      unlink: 'Nicht mehr verfolgen',
      unlinkConfirm: {
        title: '{{key}} nicht mehr verfolgen?',
        description:
          'Die Aufgabe wird zu einer gewöhnlichen Aufgabe und behält Titel, Beschreibung und Erledigt-Status in ihrem jetzigen Zustand. Sie folgt {{platform}} nicht mehr und kann hier bearbeitet werden. {{key}} auf {{platform}} wird nicht geändert.',
        keep: 'Weiter verfolgen',
      },
      syncedAt: 'Gelesen {{time}}',
      assignedTo: 'Zugewiesen an {{name}}',
      failed:
        'GitHub zeigt dieses Issue oder diesen Pull Request nicht mehr an, oder das Token kann es nicht sehen. Die Aufgabe bleibt unverändert, bis es wieder möglich ist.',
      followsHint: 'Titel, Beschreibung und Status kommen aus GitHub.',
      from: 'Von {{name}}',
      errors: {
        GITHUB_NOT_FOUND:
          'GitHub hat kein solches Issue und keinen solchen Pull Request, den das Token sehen kann.',
        GITHUB_UNREACHABLE:
          'GitHub war nicht erreichbar. Versuchen Sie es später erneut.',
        GITHUB_REFUSED:
          'GitHub hat dies abgelehnt: Das Token kann dieses Repository nicht erreichen oder hat keinen Zugriff auf seine Issues oder Pull Requests.',
        GITHUB_NOT_CONNECTED: 'GitHub ist nicht mehr verbunden.',
        LINEAR_NOT_CONNECTED: 'Linear ist nicht mehr verbunden.',
        LINEAR_NOT_FOUND:
          'Linear hat kein solches Issue, oder der API-Schlüssel kann es nicht erreichen.',
        LINEAR_UNREACHABLE:
          'Linear war nicht erreichbar. Versuchen Sie es später erneut.',
        LINEAR_REFUSED:
          'Linear hat dies abgelehnt: Der API-Schlüssel kann dieses Team oder Issue nicht erreichen.',
        JIRA_NOT_CONNECTED: 'Jira ist nicht mehr verbunden.',
        JIRA_NOT_FOUND:
          'Jira hat kein solches Arbeitselement, oder das Konto kann es nicht sehen.',
        JIRA_UNREACHABLE:
          'Jira war nicht erreichbar. Versuchen Sie es später erneut.',
        JIRA_REFUSED:
          'Jira hat dies abgelehnt: Das Konto kann dieses Projekt oder Arbeitselement nicht sehen oder darf keines erstellen.',
        STUDIO_NOT_CONNECTED: 'NocoStudio ist getrennt.',
        STUDIO_NOT_FOUND:
          'NocoStudio hat kein solches Issue, oder der Schlüssel kann es nicht sehen.',
        STUDIO_UNREACHABLE:
          'NocoStudio ist nicht erreichbar. Versuchen Sie es später erneut.',
        STUDIO_REFUSED:
          'NocoStudio hat dies abgelehnt: Der Schlüssel kann das Projekt oder Issue nicht sehen oder darf keine Issues erstellen.',
        STUDIO_OWNER_REQUIRED:
          'Niemand in NocoStudio hat die E-Mail-Adresse des Aufgabenverantwortlichen, daher hätte das neue Issue keinen Verantwortlichen. Legen Sie unter Integrationen › NocoStudio einen Standardverantwortlichen fest.',
        EXTERNAL_ALREADY_LINKED:
          'Eine andere Aufgabe verfolgt dieses Issue oder diesen Pull Request bereits.',
        INVALID_INPUT:
          'Das sieht nicht nach einem Issue, einem Pull Request oder einem Repository aus.',
        failed: 'Das hat nicht geklappt. Versuchen Sie es später erneut.',
      },
    },
    quickCreate: {
      placeholder: 'Aufgabentitel, Enter zum Erstellen',
      followPlaceholder:
        'Link zu einem GitHub-Issue oder Pull Request oder eine ID wie owner/repo#12 einfügen, Enter zum Erstellen',
      openPlaceholder: 'Titel des neuen GitHub-Issues, Enter zum Erstellen',
      descriptionPlaceholder: 'Beschreibung hinzufügen…',
      ticketPlaceholder: 'Tickets verknüpfen…',
    },
    status: {
      todo: 'Nicht erledigt',
      done: 'Erledigt',
      all: 'Alle Status',
    },
    due: {
      overdue: 'Überfällig',
      week: 'Fällig innerhalb von 7 Tagen',
      none: 'Keine Fälligkeit',
    },
    integration: { none: 'Keine Integration' },
    owner: { placeholder: 'Personen suchen…' },
    fields: {
      number: 'Nummer',
      title: 'Titel',
      description: 'Beschreibung',
      owner: 'Verantwortlich',
      integration: 'Integration',
      dueAt: 'Fällig',
      status: 'Status',
      tickets: 'Verknüpfte Tickets',
      createdBy: 'Erstellt von',
      createdAt: 'Erstellt',
      completedAt: 'Abgeschlossen',
      updatedAt: 'Aktualisiert',
    },
    ticketsMore: '+{{count}}',
    resetSort: 'Wieder nach Fälligkeit sortieren',
    empty: {
      title: 'Noch keine Aufgaben',
      description:
        'Erstellen Sie eine Aufgabe, um Folgearbeit an einen Kollegen zu übergeben.',
      mineTitle: 'Sie haben noch keine Aufgaben',
      mineDescription: 'Ihnen zugewiesene Aufgaben erscheinen hier.',
      doneTitle: 'Noch nichts erledigt',
      doneDescription: 'Abgehakte Aufgaben erscheinen hier.',
      todoTitle: 'Nichts zu tun',
      mineTodoDescription: 'Alles, was Ihnen zugewiesen ist, ist erledigt.',
      showDone: 'Erledigte anzeigen',
      todoDescription: 'Erledigte Aufgaben finden Sie unter „Alle Status“.',
      allTodoDescription: 'Alle Aufgaben sind erledigt.',
      showAll: 'Alle Status anzeigen',
    },
    form: {
      newTitle: 'Neue Aufgabe',
      drafted:
        'Der Assistent hat dies entworfen. Prüfen und ändern Sie es, bevor Sie es erstellen; bis dahin wird nichts erstellt.',
      editTitle: 'Aufgabe bearbeiten',
      titleRequired: 'Geben Sie einen Titel ein',
      ownerRequired: 'Wählen Sie einen Verantwortlichen',
      followTitle: 'GitHub-Issue oder Pull Request verfolgen',
      openTitle: 'Neues GitHub-Issue',
      openNoFiles:
        'Ein neues GitHub-Issue nimmt keine Dateien an: Fügen Sie sie auf GitHub hinzu, sobald es angelegt ist.',
      alreadyFollowed:
        '{{number}} verfolgt dieses Issue oder diesen Pull Request bereits.',
      linkTaken: '{{number}} mit diesem Ticket verknüpfen',
      takenOnTicket: 'Sie ist bereits mit diesem Ticket verknüpft.',
      issueRequired:
        'Fügen Sie einen Link zu einem Issue oder Pull Request ein',
      assignee: 'Auf {{platform}} zuweisen',
      assigneeNone: 'Nicht zugewiesen',
      assigneeWaiting: 'Wählen Sie zuerst, wohin das Issue geht',
      followHint:
        'Titel, Beschreibung und Status kommen aus GitHub. Verantwortlicher, Fälligkeit und Tickets bleiben hier.',
      linkedTicket: 'Verknüpftes Ticket',
      createFailed:
        'Die Aufgabe konnte nicht erstellt werden. Versuchen Sie es später erneut.',
      discardTitle: 'Diese Aufgabe verwerfen?',
      discardDescription: 'Ihre Eingaben gehen verloren.',
    },
    dueInput: {
      date: 'Datum',
      time: 'Uhrzeit',
      datePlaceholder: 'Keine Fälligkeit',
      dateRequired: 'Wählen Sie ein Datum',
      timeRequired: 'Geben Sie eine Uhrzeit ein',
      clearTime: 'Keine Uhrzeit: fällig bis Tagesende',
      past: 'Dieser Zeitpunkt ist vorbei; die Aufgabe wird als überfällig angezeigt.',
      clear: 'Löschen',
      done: 'Fertig',
    },
    duePopover: {
      title: 'Fälligkeit ändern',
      saved: 'Fälligkeit der Aufgabe {{number}} „{{title}}“ aktualisiert',
      cleared: 'Fälligkeit der Aufgabe {{number}} „{{title}}“ entfernt',
      failed:
        'Die Fälligkeit konnte nicht gespeichert werden. Versuchen Sie es später erneut.',
    },
    created: 'Aufgabe {{number}} „{{title}}“ erstellt',
    saved: 'Aufgabe {{number}} „{{title}}“ gespeichert',
    deleted: 'Aufgabe {{number}} „{{title}}“ gelöscht',
    alreadyDeleted: 'Aufgabe {{number}} „{{title}}“ wurde bereits gelöscht.',
    error: {
      notFound: 'Diese Aufgabe existiert nicht oder wurde gelöscht.',
      ticketNotFound: 'Dieses Ticket existiert nicht oder wurde gelöscht.',
      ticketGoneNamed:
        'Ticket {{number}} existiert nicht mehr. Entfernen Sie es und versuchen Sie es erneut.',
      ticketDenied: 'Sie dürfen dieses Ticket nicht ändern.',
      ticketDeniedNamed: 'Sie dürfen das Ticket „{{number}}“ nicht ändern.',
      deleteFailed:
        'Die Aufgabe konnte nicht gelöscht werden. Versuchen Sie es später erneut.',
    },
    detail: {
      title: 'Aufgabe',
      noDescription: 'Keine Beschreibung. Doppelklicken, um eine hinzuzufügen.',
      noDescriptionReadOnly: 'Keine Beschreibung.',
      readOnly: 'Sie können diese Aufgabe nur ansehen.',
      editTitle: 'Titel bearbeiten',
      editDescription: 'Beschreibung bearbeiten',
      titleRequired: 'Geben Sie einen Titel ein',
    },
    cards: {
      properties: 'Details',
      description: 'Beschreibung',
      tickets: 'Verknüpfte Tickets',
    },
    transitions: {
      complete: 'Abschließen',
      reopen: 'Wieder öffnen',
    },
    lifecycle: {
      moved: 'Aufgabe {{number}} „{{title}}“ auf „{{status}}“ gesetzt',
      undo: 'Rückgängig',
      created: 'Erstellt',
      unavailable: 'Das ist gerade nicht möglich.',
    },
    links: {
      add: 'Ticket verknüpfen',
      dialogTitle: 'Ticket verknüpfen',
      ticket: 'Ticket',
      ticketPlaceholder: 'Nach Nummer oder Titel suchen…',
      ticketRequired: 'Wählen Sie ein Ticket',
      confirm: 'Verknüpfen',
      added: '„{{number}}“ verknüpft',
      addedMany: '{{count}} Tickets verknüpft',
      notLinked: '{{numbers}} nicht verknüpft: {{reason}}',
      removed: 'Verknüpfung zu „{{number}}“ aufgehoben',
      unlink: 'Verknüpfung zu „{{number}}“ aufheben',
      unlinkConfirm: 'Verknüpfung zum Ticket „{{number}}“ aufheben?',
      empty: 'Keine verknüpften Tickets.',
      failed:
        'Das Ticket konnte nicht verknüpft werden. Versuchen Sie es später erneut.',
      unlinkFailed:
        'Die Verknüpfung konnte nicht aufgehoben werden. Versuchen Sie es später erneut.',
    },
    delete: {
      title: 'Aufgabe „{{title}}“ löschen?',
      description:
        'Ihre Notizen und ihr Verlauf werden mit ihr gelöscht; verknüpfte Tickets vermerken das Löschen. Dies kann nicht rückgängig gemacht werden.',
    },
    composer: {
      label: 'Kommentar schreiben',
      placeholder: 'Kommentar schreiben, @ um einen Kollegen zu erwähnen…',
      send: 'Kommentieren',
      failed:
        'Der Kommentar wurde nicht gepostet; Ihr Text bleibt erhalten. Versuchen Sie es erneut.',
    },
    timeline: {
      label: 'Verlauf',
      empty: 'Noch kein Verlauf.',
      note: 'Kommentar',
    },
    activity: {
      created: '{{actor}} hat die Aufgabe erstellt',
      titleChanged: '{{actor}} hat sie umbenannt',
      descriptionChanged: '{{actor}} hat die Beschreibung bearbeitet',
      ownerChanged:
        '{{actor}} hat den Verantwortlichen geändert: {{from}} → {{to}}',
      dueChanged: '{{actor}} hat die Fälligkeit auf {{to}} gesetzt',
      dueCleared: '{{actor}} hat die Fälligkeit entfernt',
      statusChanged: '{{actor}} hat den Status geändert: {{from}} → {{to}}',
      ticketLinked: '{{actor}} hat das Ticket {{number}} verknüpft',
      ticketUnlinked:
        '{{actor}} hat die Verknüpfung zum Ticket {{number}} aufgehoben',
      externalLinked: '{{actor}} hat das {{platform}}-Issue {{key}} verknüpft',
      externalUnlinked:
        '{{actor}} verfolgt das {{platform}}-Issue {{key}} nicht mehr',
      externalLinkedPull:
        '{{actor}} hat den {{platform}}-Pull-Request {{key}} verknüpft',
      externalUnlinkedPull:
        '{{actor}} verfolgt den {{platform}}-Pull-Request {{key}} nicht mehr',
      externalTitle:
        '{{actor}} hat den neuen Titel von GitHub übernommen: „{{to}}“',
      externalDescription:
        '{{actor}} hat die Beschreibung von GitHub übernommen',
      fallback: '{{actor}} hat die Aufgabe aktualisiert',
    },
  },
  userRoleScopes: { customerPortal: 'Kundenportal', customer: 'Kunde' },
  portal: {
    closed: {
      title: 'Das Supportportal ist nicht verfügbar',
      description:
        'Das Supportteam hat es vorübergehend geschlossen. Ihre Tickets und Ihr Konto bleiben erhalten, und Sie können fortfahren, sobald es wieder geöffnet ist.',
    },
    header: { title: 'Supportportal', accountMenu: 'Kontomenü' },
    account: {
      menu: 'Konto und Passwort',
      signOut: 'Abmelden',
      signingOut: 'Wird abgemeldet…',
      signOutFailed: 'Abmelden nicht möglich. Versuchen Sie es erneut.',
    },
    loadFailed:
      'Laden nicht möglich. Prüfen Sie Ihre Verbindung und versuchen Sie es erneut.',
    retry: 'Erneut versuchen',
    back: 'Zurück',
    list: {
      greeting: {
        morning: 'Guten Morgen, {{name}}',
        afternoon: 'Guten Tag, {{name}}',
        evening: 'Guten Abend, {{name}}',
      },
      waitingCount: 'Tickets, die auf Ihre Antwort warten: {{count}}.',
      overview: 'Meine Tickets',
      overviewAll: 'Alle Tickets',
      services: {
        title: 'Supportleistungen',
        none: 'Keine gültigen Leistungen',
        from: 'Ab {{date}}',
        until: 'Bis {{date}}',
      },
      unread: 'Neue Antwort',
      descriptionNoCompany:
        'Reichen Sie hier Probleme ein und verfolgen Sie den Fortschritt.',
      tabs: {
        label: 'Ticketansichten',
        mine: 'Meine',
        company: 'Meines Unternehmens',
      },
      new: 'Neues Ticket',
      status: { all: 'Alle' },
      submitter: {
        label: 'Eingereicht von',
        search: 'Einreichende suchen',
        none: 'Keine passenden Einreichenden',
      },
      sort: {
        label: 'Sortieren',
        activity: 'Letzte Aktivität',
        created: 'Zuletzt eingereicht',
      },
      sharingOff: 'Ihr Unternehmen teilt keine Tickets mehr',
      empty: {
        title: 'Noch keine Tickets',
        description:
          'Wenn etwas nicht funktioniert, reichen Sie hier ein Ticket ein, und wir melden uns bei Ihnen.',
      },
      noResults: 'Keine passenden Tickets',
      clear: 'Filter zurücksetzen',
    },
    status: {
      inProgress: 'In Bearbeitung',
      waitingForYou: 'Wartet auf Sie',
      resolved: 'Gelöst',
      closed: 'Geschlossen',
    },
    new: {
      title: 'Neues Ticket',
      fieldTitle: 'Betreff',
      fieldDescription: 'Wie können wir helfen?',
      fieldImpact: 'Auswirkung',
      impactNone: 'Nicht sicher',
      impactHint: 'Das hilft uns einzuschätzen, wie dringend es ist.',
      create: 'Erstellen',
      creating: 'Wird erstellt…',
      titleRequired: 'Geben Sie einen Betreff ein',
      descriptionRequired: 'Beschreiben Sie das Problem',
      tooLong: 'Verwenden Sie höchstens {{max}} Zeichen',
      failed:
        'Das Ticket konnte nicht erstellt werden. Versuchen Sie es später erneut.',
      noService:
        'Tickets können gerade nicht eingereicht werden. Bitte wenden Sie sich an das Team, das Sie betreut.',
      created: 'Ticket {{number}} erstellt',
      discardTitle: 'Dieses Ticket verwerfen?',
      discardDescription: 'Ihre Eingaben gehen verloren.',
      keepEditing: 'Weiter bearbeiten',
      discard: 'Verwerfen',
    },
    ticket: {
      title: 'Ticket',
      details: 'Details',
      submittedBy: 'Eingereicht von',
      submittedAt: 'Eingereicht',
      lastActivity: 'Letzte Aktualisierung',
      support: 'Support · {{name}}',
      agent: 'KI-Assistent',
      notFound:
        'Dieses Ticket existiert nicht, oder Sie dürfen es nicht ansehen.',
      conversation: 'Unterhaltung',
      reopensOnReplyNote:
        'Dieses Ticket ist abgeschlossen. Besteht das Problem weiterhin, antworten Sie innerhalb von {{remaining}}, dann wird es wieder geöffnet.',
      closedNote:
        'Dieses Ticket ist abgeschlossen und kann nicht mehr beantwortet werden. Wenn Sie weiterhin Hilfe brauchen, eröffnen Sie ein neues Ticket.',
      mergedNoteBefore: 'Dieses Ticket wurde zusammengeführt in ',
      mergedNoteAfter: '. Bitte setzen Sie die Unterhaltung dort fort.',
      mergedElsewhere:
        'Dieses Ticket wurde in #{{number}} zusammengeführt. Der Support macht dort weiter und erreicht Sie auf dem Weg, auf dem jenes Ticket eingegangen ist, etwa per E-Mail.',
      autoClosedNote:
        'Dieses Ticket wurde automatisch geschlossen, weil wir nichts von Ihnen gehört haben; Antworten sind nicht mehr möglich. Wenn Sie weiterhin Hilfe brauchen, eröffnen Sie ein neues Ticket.',
      newTicket: 'Neues Ticket',
      older: 'Frühere Nachrichten laden',
      olderFailed: 'Frühere Nachrichten konnten nicht geladen werden.',
    },
    composer: {
      label: 'Antwort schreiben',
      placeholder: 'Antwort schreiben…',
      send: 'Senden',
      failed:
        'Ihre Antwort wurde nicht gesendet; der Text bleibt erhalten. Versuchen Sie es erneut.',
      closedMeanwhile:
        'Das Ticket wurde gerade geschlossen; Ihre Antwort wurde nicht gesendet.',
      unsentLabel: 'Ihre nicht gesendete Antwort',
      copyUnsent: 'Antwort kopieren',
    },
    resolve: {
      action: 'Als gelöst markieren',
      title: '„{{title}}“ als gelöst markieren?',
      description_one:
        'Das Ticket wird als gelöst markiert. Besteht das Problem weiterhin, antworten Sie innerhalb von {{count}} Tag, dann wird es wieder geöffnet.',
      description_other:
        'Das Ticket wird als gelöst markiert. Besteht das Problem weiterhin, antworten Sie innerhalb von {{count}} Tagen, dann wird es wieder geöffnet.',
      confirm: 'Bestätigen',
      cancel: 'Abbrechen',
      done: '{{number}} „{{title}}“ als gelöst markiert',
      failed: 'Das hat nicht geklappt. Versuchen Sie es später erneut.',
      changed: 'Das Ticket wurde gerade geändert und neu geladen.',
    },
    denied: {
      title: 'Ihr Konto kann das Supportportal derzeit nicht nutzen',
      description: 'Wenden Sie sich an Ihren Support-Anbieter.',
    },
    staffOnly: {
      title: 'Diese Seite ist für Kunden',
      description: 'Sie sind mit einem Mitarbeiterkonto angemeldet.',
      home: 'Zur Startseite',
    },
    accountPage: {
      title: 'Konto und Passwort',
      description: 'Ihre Anmeldedaten und Ihr Passwort.',
      card: 'Konto',
      cardDescription:
        'Ihr Supportteam verwaltet Ihren Namen und Ihre E-Mail-Adresse.',
      name: 'Name',
      email: 'E-Mail',
      company: 'Unternehmen',
    },
    password: {
      card: 'Passwort ändern',
      description: 'Andere Geräte werden nach der Änderung abgemeldet.',
      current: 'Aktuelles Passwort',
      new: 'Neues Passwort',
      newHint: 'Mindestens 8 Zeichen',
      confirm: 'Neues Passwort bestätigen',
      save: 'Speichern',
      saving: 'Wird gespeichert…',
      currentRequired: 'Geben Sie Ihr aktuelles Passwort ein',
      tooShort: 'Verwenden Sie mindestens 8 Zeichen',
      tooLong: 'Verwenden Sie höchstens 128 Zeichen',
      mismatch: 'Die neuen Passwörter stimmen nicht überein',
      same: 'Wählen Sie ein anderes Passwort als das aktuelle',
      wrongCurrent: 'Das aktuelle Passwort ist nicht korrekt',
      failed:
        'Das Passwort wurde nicht geändert. Versuchen Sie es später erneut.',
      saved: 'Passwort geändert; andere Geräte wurden abgemeldet',
    },
  },
  myTickets: {
    title: 'Meine Tickets',
    scopes: { unfinished: 'Nicht erledigt', done: 'Erledigt', all: 'Alle' },
    role: {
      owner: 'Verantwortlich',
      participant: 'Beteiligt',
    },
    me: { owner: 'Verantwortlich', participant: 'Beteiligt' },
    column: { me: 'Meine Rolle' },
    empty: {
      title: 'Gerade braucht Sie nichts',
      description:
        'Tickets, die Ihnen zugewiesen sind oder an denen Sie beteiligt sind, erscheinen hier.',
    },
  },
  approvals: {
    title: 'Genehmigungen',
    files: {
      draftHint:
        'Fügen Sie Dateien unter Bearbeiten hinzu oder entfernen Sie sie; nach dem Übermitteln können sie nicht mehr geändert werden.',
      submitNote:
        'Die Dateien werden mit übermittelt und können danach nicht mehr geändert werden.',
    },
    numberLabel: 'A-{{number}}',
    composer: {
      label: 'Kommentar',
      placeholder: 'Kommentar schreiben…',
      send: 'Kommentieren',
      failed: 'Der Kommentar wurde nicht gesendet. Versuchen Sie es erneut.',
      noFiles:
        'Kommentare zu einer Genehmigung nehmen keine Dateien an: Fügen Sie sie hinzu, indem Sie die Genehmigung bearbeiten.',
    },
    sorts: {
      label: 'Sortieren',
      'submittedAt:asc': 'Zuerst übermittelte',
      'submittedAt:desc': 'Zuletzt übermittelte',
      'updatedAt:desc': 'Zuletzt aktualisiert',
      'number:desc': 'Neueste',
    },
    views: {
      label: 'Genehmigungsansichten',
      approver: 'Mir zugewiesen',
      mine: 'Von mir erstellt',
      all: 'Alle',
    },
    new: 'Neue Genehmigung',
    status: {
      all: 'Alle Status',
      draft: 'Entwurf',
      pending: 'Ausstehend',
      approved: 'Genehmigt',
      rejected: 'Abgelehnt',
      withdrawn: 'Zurückgezogen',
    },
    items: {
      refund: 'Erstattung',
      discount: 'Rabatt',
      extendService: 'Leistungsverlängerung',
      outOfScope: 'Support außerhalb des Leistungsumfangs',
      other: 'Sonstiges',
    },
    fields: {
      item: 'Gegenstand',
      ticket: 'Ticket',
      description: 'Beschreibung',
      applicant: 'Erstellt von',
      approver: 'Genehmigende Person',
      owner: 'Verantwortlich',
      status: 'Status',
      createdAt: 'Erstellt',
      submittedAt: 'Übermittelt',
      decidedAt: 'Entschieden',
      updatedAt: 'Aktualisiert',
      comment: 'Kommentar',
    },
    empty: {
      approverTitle: 'Ihnen sind keine Genehmigungen zugewiesen',
      approverDescription: 'An Sie übermittelte Genehmigungen erscheinen hier.',
      pendingTitle: 'Nichts wartet auf Sie',
      pendingDescription:
        'Die von Ihnen entschiedenen finden Sie unter „Alle Status“.',
      showAll: 'Alle Status anzeigen',
      mineTitle: 'Sie haben noch keine Genehmigung angefordert',
      mineDescription:
        'Braucht ein Ticket eine Erstattung, einen Rabatt oder etwas außerhalb Ihrer Befugnis, erstellen Sie daraus eine Genehmigung.',
      allTitle: 'Noch keine Genehmigungen',
      allDescription:
        'Erstellen Sie aus einem Ticket eine Genehmigung für jemanden, der entscheiden darf.',
      noCreate:
        'Zum Erstellen von Genehmigungen ist eine Berechtigung nötig; fragen Sie einen Administrator.',
      noView:
        'Sie können noch keine Genehmigungen ansehen oder erstellen; fragen Sie einen Administrator.',
    },
    detail: {
      title: 'Genehmigung',
      noDescription: 'Keine Beschreibung.',
      noDescriptionEditable:
        'Keine Beschreibung. Doppelklicken, um eine hinzuzufügen.',
      editDescription: 'Beschreibung bearbeiten',
      changeTicket: 'Verknüpftes Ticket ändern',
      changeTicketShort: 'Ändern',
      ticketLocked: 'Nur ein Entwurf kann zu einem anderen Ticket wechseln.',
      result: 'Entscheidung',
      waiting: 'Wartet auf {{name}}',
      waitingNoApprover: 'Wartet auf eine Entscheidung',
      withdrawnLine: 'Zurückgezogen von {{name}} am {{time}}',
      history: 'Verlauf',
      info: 'Details',
      reloadFailed:
        'Aktualisieren nicht möglich; die Anzeige ist möglicherweise veraltet.',
      someone: 'Jemand',
    },
    approverHint: {
      matching: 'Einstellung der genehmigenden Personen wird gelesen…',
      ruleFailed:
        'Die Einstellung der genehmigenden Personen konnte nicht gelesen werden.',
    },
    actions: {
      submit: 'Zur Genehmigung übermitteln',
      approve: 'Genehmigen',
      reject: 'Ablehnen',
      withdraw: 'Zurückziehen',
      saveDraft: 'Entwurf speichern',
    },
    submitBlocked: {
      description: 'Fügen Sie zuerst eine Beschreibung hinzu',
    },
    submitConfirm: {
      title: 'Genehmigung „{{number}}“ übermitteln?',
      description:
        'Solange sie aussteht, kann sie nicht geändert, aber zurückgezogen werden.',
      noApprover:
        'Keine genehmigende Person festgelegt: Bearbeiten Sie die Genehmigung und wählen Sie eine.',
      noDescription: 'Fügen Sie zuerst eine Beschreibung hinzu.',
      loadFailed:
        'Die genehmigende Person konnte nicht gelesen werden. Versuchen Sie es erneut.',
      edit: 'Bearbeiten',
      confirm: 'Übermitteln',
    },
    approveDialog: {
      title: '„{{number}}“ genehmigen',
    },
    rejectDialog: {
      title: '„{{number}}“ ablehnen',
      reason: 'Grund',
      reasonRequired: 'Geben Sie einen Grund ein',
    },
    commentTooLong: 'Verwenden Sie höchstens {{max}} Zeichen',
    withdrawConfirm: {
      title: 'Genehmigung „{{number}}“ zurückziehen?',
      description:
        'Die genehmigende Person kann sie dann nicht mehr genehmigen oder ablehnen. Sie können sie ändern und erneut übermitteln oder löschen.',
    },
    delete: {
      title: 'Genehmigung „{{number}}“ löschen?',
      description:
        'Eine gelöschte Genehmigung kann nicht wiederhergestellt werden.',
      done: 'Genehmigung „{{number}}“ gelöscht',
      gone: 'Genehmigung „{{number}}“ wurde bereits gelöscht.',
      notDraft:
        'Diese Genehmigung wurde übermittelt und kann nicht mehr gelöscht werden.',
      failed: 'Löschen nicht möglich. Versuchen Sie es später erneut.',
    },
    toast: {
      saved: 'Entwurf „{{number}}“ gespeichert',
      submitted: '„{{number}}“ an {{name}} übermittelt',
      submittedNoName: '„{{number}}“ übermittelt',
      approved: '„{{number}}“ genehmigt',
      rejected: '„{{number}}“ abgelehnt',
      withdrawn: '„{{number}}“ zurückgezogen',
      changed: 'Die Genehmigung wurde gerade geändert und neu geladen.',
      linkCopied: 'Genehmigungslink kopiert',
    },
    form: {
      newTitle: 'Neue Genehmigung',
      editTitle: 'Genehmigung „{{number}}“ bearbeiten',
      ticketRequired: 'Wählen Sie ein Ticket',
      itemRequired: 'Wählen Sie einen Gegenstand',
      descriptionRequired:
        'Fügen Sie vor dem Übermitteln eine Beschreibung hinzu',
      approverRequired:
        'Wählen Sie vor dem Übermitteln eine genehmigende Person',
      approverSelf: 'Sie können Ihre eigene Anfrage nicht genehmigen',
      approverInvalid:
        'Diese Person kann nicht genehmigen; wählen Sie jemand anderen',
      approverNotConfigured:
        'Wählen Sie eine der für diesen Gegenstand festgelegten genehmigenden Personen',
      itemDisabled:
        'Dieser Gegenstand ist deaktiviert; wählen Sie einen anderen',
      ticketPlaceholder: 'Nach Ticketnummer oder Titel suchen…',
      itemPlaceholder: 'Gegenstand auswählen',
      approverPlaceholder: 'Nach Namen suchen…',
      approverInline: 'Genehmigende Person auswählen',
      descriptionPlaceholder: 'Beschreibung hinzufügen…',
      noOwner: 'Das Ticket hat noch keinen Verantwortlichen',
      ownerFromTicket: 'Wird angezeigt, sobald ein Ticket gewählt ist',
      ownerLocked:
        'Verantwortlich für eine Genehmigung ist der Verantwortliche ihres Tickets',
      itemsLoading: 'Gegenstände werden geladen…',
      itemsFailed: 'Die Genehmigungsgegenstände konnten nicht geladen werden.',
      itemDisabledSuffix: '{{name}} (deaktiviert)',
      notDraft:
        'Diese Genehmigung wurde übermittelt und kann nicht mehr geändert werden.',
      editForbidden:
        'Nur die anfordernde Person kann einen Entwurf oder eine zurückgezogene Genehmigung ändern.',
      forbidden: 'Sie können diese Genehmigung nicht ändern.',
      ticketDenied: 'Sie können für dieses Ticket keine Genehmigung erstellen.',
      failed: 'Nicht gespeichert. Versuchen Sie es später erneut.',
      discardTitle: 'Diese Genehmigung verwerfen?',
      discardEditTitle: 'Ihre Änderungen an „{{number}}“ verwerfen?',
      discardDescription: 'Ihre Eingaben gehen verloren.',
    },
    error: {
      notFound: 'Diese Genehmigung existiert nicht oder wurde gelöscht.',
      forbidden: 'Sie können diese Genehmigung nicht ansehen.',
      decideForbidden: 'Sie können über diese Genehmigung nicht entscheiden.',
      failed: 'Das hat nicht geklappt. Versuchen Sie es später erneut.',
    },
    history: {
      create: '{{actor}} hat den Entwurf erstellt',
      submit: '{{actor}} hat sie an {{approver}} übermittelt',
      submitNoApprover: '{{actor}} hat sie übermittelt',
      approve: '{{actor}} hat sie genehmigt',
      reject: '{{actor}} hat sie abgelehnt',
      withdraw: '{{actor}} hat sie zurückgezogen',
      ticketChanged:
        '{{actor}} hat sie zu einem anderen Ticket verschoben: {{from}} → {{to}}',
      itemChanged: '{{actor}} hat den Gegenstand geändert: {{from}} → {{to}}',
      approverChanged:
        '{{actor}} hat die genehmigende Person geändert: {{from}} → {{to}}',
      approverSet: '{{actor}} hat {{to}} als genehmigende Person festgelegt',
      approverCleared: '{{actor}} hat die genehmigende Person entfernt',
      descriptionChanged: '{{actor}} hat die Beschreibung geändert',
      comment: 'Kommentar: {{comment}}',
    },
    card: {
      title: 'Genehmigungen',
      empty: 'Noch keine Genehmigungen.',
      failed: 'Die Genehmigungen konnten nicht geladen werden.',
      approverLine: 'Genehmigende Person: {{name}}',
      copyLink: 'Genehmigungslink kopieren',
      applicantLine: 'Angefordert von {{name}}',
    },
    lifecycle: {
      created: 'Erstellt',
      states: {
        draft: 'Entwurf',
        pending: 'Ausstehend',
        approved: 'Genehmigt',
        rejected: 'Abgelehnt',
        withdrawn: 'Zurückgezogen',
      },
      transitions: {
        submit: 'Übermitteln',
        approve: 'Genehmigen',
        reject: 'Ablehnen',
        withdraw: 'Zurückziehen',
      },
    },
  },
  tags: {
    title: 'Tags',
    description: 'Kategorien für Tickets, auch als Anfragearten verwendet.',
    new: 'Neuer Tag',
    newTitle: 'Neuer Tag',
    search: { label: 'Tags suchen', placeholder: 'Tag-Namen suchen…' },
    readOnly:
      'Sie können dies nur ansehen; bitten Sie einen Administrator, es zu ändern.',
    reorder: {
      column: 'Reihenfolge',
      handle: '„{{name}}“ zum Umsortieren ziehen',
      moveUp: 'Nach oben',
      moveDown: 'Nach unten',
      moved: '„{{name}}“ verschoben',
      changed:
        'Die Tags wurden gerade von jemand anderem geändert. Der neueste Stand wird angezeigt.',
      unknown:
        'Das Speichern der Reihenfolge konnte nicht bestätigt werden. Die aktuelle Reihenfolge wird angezeigt.',
    },
    preview: 'Vorschau',
    customColor: {
      picker: 'Eigene Farbe wählen',
      code: 'Farbcode',
      apply: 'Übernehmen',
    },
    fields: {
      name: 'Name',
      color: 'Farbe',
      description: 'Beschreibung',
      descriptionPlaceholder: 'Beschreibung hinzufügen',
      ticketCount: 'Tickets',
      enabled: 'Aktiviert',
    },
    colors: {
      gray: 'Grau',
      red: 'Rot',
      orange: 'Orange',
      amber: 'Bernstein',
      green: 'Grün',
      teal: 'Petrol',
      blue: 'Blau',
      violet: 'Violett',
      pink: 'Rosa',
    },
    created: 'Tag „{{name}}“ erstellt',
    enabledToast: 'Tag „{{name}}“ aktiviert',
    disabledToast: 'Tag „{{name}}“ deaktiviert',
    capNotice:
      'Nur die ersten {{count}} Tags werden angezeigt. Grenzen Sie die Ergebnisse mit der Suche ein.',
    empty: {
      title: 'Noch keine Tags',
      description: 'Legen Sie Tags an, um Tickets zu ordnen.',
    },
    delete: {
      title: 'Tag „{{name}}“ löschen?',
      description: 'Dies kann nicht rückgängig gemacht werden.',
      success: 'Tag „{{name}}“ gelöscht',
      inUse: 'Tickets verwenden diesen Tag; deaktivieren Sie ihn stattdessen.',
    },
    form: {
      nameRequired: 'Geben Sie einen Namen ein',
      nameTaken: 'Ein Tag mit diesem Namen existiert bereits',
    },
  },
  workflows: {
    title: 'Workflow-Verwaltung',
    description: 'Geschäftsprozesse und ihre Läufe.',
    tabs: {
      definitions: 'Definitionen',
      executions: 'Ausführungen',
    },
    tickets: {
      title: 'Ticketbearbeitung',
      description:
        'Wie Tickets zwischen offen, pausiert und erledigt wechseln und wie lange ein erledigtes Ticket wieder geöffnet werden kann.',
      flow: {
        customerReplied: 'Antwort des Kunden',
        wake: 'Zeit abgelaufen',
        autoClose_one: 'Nach {{count}} Tag',
        autoClose_other: 'Nach {{count}} Tagen',
        reopen_one: 'Kunde antwortet innerhalb von {{count}} Tag',
        reopen_other: 'Kunde antwortet innerhalb von {{count}} Tagen',
        customerResolved: 'Kunde löst',
        groups: { unfinished: 'Nicht abgeschlossen', ended: 'Beendet' },
        routesLabel: 'Änderungen, die keine Person vornimmt',
        route: '{{from}} zu {{to}}: {{label}}',
        listSeparator: ', ',
        legend: {
          customer: 'Durch den Kunden',
          automatic: 'Automatisch',
          manual:
            'Personen können jeden Status wählen; beim Zurückstellen wird ein Zeitpunkt abgefragt.',
        },
      },
    },
    tasks: {
      title: 'Aufgabenbearbeitung',
      description:
        'Aufgaben von nicht erledigt zu erledigt und wieder geöffnet.',
      diagramLabel: 'Diagramm der Aufgabenbearbeitung',
    },
    approvals: {
      title: 'Genehmigungsprozess',
      description:
        'Genehmigungen gehen vom Entwurf zu ausstehend, dann zu genehmigt, abgelehnt oder zurückgezogen. Die genehmigende Person wird beim Übermitteln über die Einstellung der genehmigenden Personen bestimmt.',
      diagramLabel: 'Diagramm des Genehmigungsprozesses',
    },
    empty: 'Noch keine Workflows',
    definitions: {
      detailTitle: 'Workflow-Details',
      workflow: 'Workflow',
      executionCount: 'Ausführungen',
      executionActivity: 'Ausführungen und letzte Aktivität',
      never: 'Nie ausgeführt',
      latest: 'Zuletzt {{time}}',
      count_one: '{{count}} Ausführung',
      count_other: '{{count}} Ausführungen',
    },
    diagram: 'Diagramm',
    diagramLabel: 'Diagramm der Ticketbearbeitung',
    parameters: 'Parameter',
    noParameters: 'Dieser Workflow hat keine einstellbaren Parameter.',
    executions: {
      workflowFilter: 'Workflow',
      task: 'Aufgabe',
      approval: 'Genehmigung',
      detailTitle: 'Ausführungsdetails',
      empty: {
        title: 'Noch keine Ausführungen',
        description: 'Sie erscheinen, sobald Tickets sich bewegen.',
      },
      filters: { state: 'Status' },
      record: 'Ticket',
      owner: 'Verantwortlich',
      workflow: 'Workflow',
      state: 'Aktueller Status',
      changedAt: 'Letzter Übergang',
      previous: 'Vorherige Seite',
      next: 'Nächste Seite',
      page: 'Seite {{page}} von {{pages}}',
      noEffects: 'Dieser Workflow führt keine Folgeaktionen aus.',
      recordedParam: '{{value}} (erfasst)',
      recordedLine: '{{label}}: {{value}}',
      notRecorded: 'Nicht erfasst',
      notFound: 'Diese Ausführung existiert nicht.',
      history: {
        processDiagram: 'Diagramm',
        history: 'Verlauf',
        historyHint:
          'Wählen Sie einen Schritt, um den Workflow zu jenem Zeitpunkt zu sehen.',
        step: 'Schritt',
        transition: 'Übergang',
        from: 'Von',
        to: 'Nach',
        actor: 'Durch',
        time: 'Zeit',
        noHistory: 'Noch keine Übergänge.',
        effects: 'Folgeaktionen',
        effect: 'Aktion',
        state: 'Status',
        attempts: 'Versuche',
        error: 'Fehler',
        executionParameters: 'Erfasste Parameter',
        snapshotHint: 'Die Werte, die bei jedem Übergang verwendet wurden.',
        showStep: 'Schritt {{step}} anzeigen',
        system: 'System',
        unknownUser: 'Unbekannter Benutzer',
      },
    },
    params: {
      reopenWithinDays:
        'Tage nach Abschluss eines Tickets, in denen es wieder geöffnet werden kann',
      unit: 'Tage',
      invalid: 'Geben Sie eine ganze Zahl von 1 bis 90 ein',
      effective: 'Gilt sofort für jedes erledigte Ticket.',
      groups: {
        waitingCustomer: 'Warten auf den Kunden',
        reopening: 'Wiederöffnen',
        approvers: 'Genehmigende Personen',
      },
      enabled: 'Aktiviert',
      approversDescription:
        'Legen Sie für jeden Gegenstand Personen oder Rollen fest: Eine Person entscheidet allein; aus mehreren wählt die anfordernde Person eine; ist niemand festgelegt, wählt die anfordernde Person beliebig. Eine Änderung gilt für danach erstellte Genehmigungen.',
      approversPlaceholder: 'Personen oder Rollen auswählen',
      approversNone: 'Nicht festgelegt: Die anfordernde Person wählt',
      optionGroups: { role: 'Rollen', user: 'Personen' },
      remindAfterDays: 'Verantwortlichen erinnern nach',
      closeAfterDays: 'Schließen nach',
      closeAfterRemind:
        'Der Tag des Schließens muss nach der Erinnerung liegen.',
      daysRange: 'Geben Sie eine ganze Zahl von {{min}} bis {{max}} ein',
      waitingTiming:
        'Kalendertage ab dem Zeitpunkt, an dem das Ticket auf den Kunden wartet; eine Statusänderung startet sie neu.',
      invalidValues:
        'Diese Werte werden nicht akzeptiert. Prüfen Sie sie und versuchen Sie es erneut.',
      savedGroup: 'Parameter „{{group}}“ gespeichert',
      conflict:
        'Jemand hat diese Parameter gerade geändert. Ihre Änderungen bleiben erhalten; laden Sie die neuesten Werte und speichern Sie dann.',
      unknown: 'Das Speichern der Parameter konnte nicht bestätigt werden.',
      resave: 'Erneut speichern',
      checkCurrent: 'Aktuelle Werte prüfen',
      sameAsSaved: 'Gespeichert.',
      notSavedYet: 'Noch nicht gespeichert; Sie können erneut speichern.',
      forbidden: 'Sie haben keine Berechtigung, Workflow-Parameter zu ändern.',
      readOnlyHint:
        'Sie können die Parameter ansehen; zum Ändern ist ein Administrator nötig.',
      configureLabel: '{{label}} festlegen',
      nodeLinks: {
        waitingCustomer: 'Warten auf den Kunden',
      },
      rulesLink: 'Zuweisungsregeln',
      saved: 'Workflow-Parameter gespeichert',
      changed:
        'Jemand hat die Parameter gerade geändert; Ihre Eingaben bleiben erhalten.',
      loadLatest: 'Neueste laden',
      saveFailed: 'Speichern nicht möglich. Versuchen Sie es später erneut.',
    },
  },
  notificationKinds: {
    contributor: 'NocoSupport',
    businessRule:
      'Wird mit der auslösenden Änderung erfasst und nach dem Speichern gesendet; ein fehlgeschlagener Versand wird von der Aufgabe Support-Erinnerungen alle fünf Minuten erneut versucht.',
    languagePolicy:
      'In der Standardsprache der Anwendung verfasst, wenn das Ereignis eintritt.',
    variables: {
      title: 'Titel der Benachrichtigung',
      body: 'Text der Benachrichtigung',
    },
    categories: {
      tickets: 'Tickets',
      tasks: 'Aufgaben',
      approvals: 'Genehmigungen',
      agents: 'Agenten',
      sources: 'Kanäle und Dokumente',
    },
    name: {
      ticketAssigned: 'Ticket Ihnen zugewiesen',
      ticketCustomerMessage: 'Neue Kundennachricht',
      ticketCustomerSilent: 'Kunde hat nicht geantwortet',
      ticketSlaWarning: 'SLA bald fällig',
      ticketSlaBreached: 'SLA überfällig',
      ticketTaskCompleted: 'Aufgabe an Ihrem Ticket erledigt',
      ticketReplyUndelivered: 'Antwort nicht zugestellt',
      taskAssigned: 'Aufgabe Ihnen zugewiesen',
      taskMentioned: 'In einer Aufgabe erwähnt',
      taskSyncFailed: 'Aufgabe hat ihr Issue verloren',
      approvalRequested: 'Genehmigung wartet auf Sie',
      approvalDecided: 'Über Genehmigung entschieden',
      approvalCommented: 'Kommentar zu einer Genehmigung',
      agentRunFailed: 'Agent konnte nicht arbeiten',
      agentHandoff: 'Agent übergibt',
      knowledgeSyncFailed: 'Dokumentsynchronisierung fehlgeschlagen',
      channelGroupUnbound: 'Gruppe wartet auf Zuordnung',
    },
    trigger: {
      ticketAssigned:
        'Wenn jemand anderes oder eine Zuweisungsregel Sie zum Verantwortlichen eines Tickets macht',
      ticketCustomerMessage:
        'Wenn ein Kunde an einem Ticket schreibt, für das Sie verantwortlich oder an dem Sie beteiligt sind',
      ticketCustomerSilent:
        'Wenn ein Ticket, für das Sie verantwortlich sind, seit Tagen auf den Kunden wartet',
      ticketSlaWarning:
        'Wenn ein Ticket, für das Sie verantwortlich sind, kurz vor einem SLA-Ziel steht',
      ticketSlaBreached:
        'Wenn ein Ticket, für das Sie verantwortlich sind, ein SLA-Ziel verfehlt',
      ticketTaskCompleted:
        'Wenn jemand eine Aufgabe an einem Ticket erledigt, für das Sie verantwortlich sind',
      ticketReplyUndelivered:
        'Wenn eine Antwort an einem Ticket, für das Sie verantwortlich sind, nicht an ihre Gruppe oder Nummer gesendet werden konnte',
      taskAssigned:
        'Wenn jemand anderes Sie zum Verantwortlichen einer Aufgabe macht',
      taskMentioned: 'Wenn jemand Sie in einem Aufgabenkommentar mit @ erwähnt',
      taskSyncFailed:
        'Wenn eine Aufgabe, für die Sie verantwortlich sind, ihr GitHub-Issue oder ihren Pull Request nicht mehr lesen kann',
      approvalRequested:
        'Wenn jemand eine Genehmigung übermittelt, über die Sie entscheiden',
      approvalDecided:
        'Wenn eine von Ihnen übermittelte Genehmigung genehmigt oder abgelehnt wird',
      approvalCommented:
        'Wenn jemand eine Genehmigung kommentiert, die Sie übermittelt haben oder über die Sie entscheiden',
      agentRunFailed:
        'Wenn der Agent an einem Ticket, für das Sie verantwortlich sind, nicht arbeiten konnte oder sein Modell nicht aufrufen kann',
      agentHandoff:
        'Wenn der Agent meint, eine Person sollte ein Ticket übernehmen, für das Sie verantwortlich sind',
      knowledgeSyncFailed:
        'Wenn eine externe Dokumentquelle, die Sie zuletzt gespeichert haben, überhaupt nicht synchronisiert werden konnte',
      channelGroupUnbound:
        'Wenn eine Gruppe in einem von Ihnen verwalteten Kanal darauf wartet, einem Unternehmen zugeordnet zu werden',
    },
    recipients: {
      ticketAssigned: 'Der neue Verantwortliche des Tickets',
      ticketCustomerMessage: 'Verantwortlicher und Beteiligte des Tickets',
      ticketCustomerSilent: 'Der Verantwortliche des Tickets',
      ticketSlaWarning: 'Der Verantwortliche des Tickets',
      ticketSlaBreached: 'Der Verantwortliche des Tickets',
      ticketTaskCompleted: 'Der Verantwortliche des Tickets',
      ticketReplyUndelivered: 'Der Verantwortliche des Tickets',
      taskAssigned: 'Der neue Verantwortliche der Aufgabe',
      taskMentioned: 'Der erwähnte Kollege',
      taskSyncFailed: 'Der Verantwortliche der Aufgabe',
      approvalRequested: 'Die genehmigenden Personen',
      approvalDecided: 'Wer die Genehmigung übermittelt hat',
      approvalCommented:
        'Anfordernde und genehmigende Personen der Genehmigung, außer der kommentierenden',
      agentRunFailed: 'Der Verantwortliche des Tickets',
      agentHandoff: 'Der Verantwortliche des Tickets',
      knowledgeSyncFailed: 'Wer die Quelle zuletzt gespeichert hat',
      channelGroupUnbound: 'Die Verwalter des Kanals',
    },
  },
  supportInbox: {
    withFiles_one: ' (mit {{count}} Datei)',
    withFiles_other: ' (mit {{count}} Dateien)',
    filesOnly_one: 'hat {{count}} Datei gesendet',
    filesOnly_other: 'hat {{count}} Dateien gesendet',
    settingsLink: 'Benachrichtigungseinstellungen',
    header: {
      unread_one: 'Posteingang, {{count}} ungelesen',
      unread_other: 'Posteingang, {{count}} ungelesen',
    },
    approval: { open: 'Genehmigung öffnen' },
    objects: { task: 'Aufgabe' },
    body: {
      recent: 'Letzte Aktivität',
      customerMessage: 'Kundennachricht',
      said: '{{actor}}: {{text}}',
      gone: {
        ticket: 'Dieses Ticket wurde gelöscht.',
        task: 'Diese Aufgabe wurde gelöscht.',
        approval: 'Diese Genehmigung wurde gelöscht.',
        service: 'Diese Leistung wurde vom Unternehmen entfernt.',
      },
      forbidden: {
        ticket: 'Sie können dieses Ticket nicht mehr ansehen.',
        task: 'Sie können diese Aufgabe nicht mehr ansehen.',
        approval: 'Sie können diese Genehmigung nicht mehr ansehen.',
        company: 'Sie können dieses Unternehmen nicht mehr ansehen.',
      },
    },
    channelGroup: { channel: 'Kanal', group: 'Gruppe' },
    open: {
      ticket: 'Ticket öffnen',
      task: 'Aufgabe öffnen',
      company: 'Unternehmen öffnen',
      sources: 'Externe Dokumente öffnen',
      channel: 'Zuordnen',
    },
    when: {
      today: 'heute um {{time}}',
      tomorrow: 'morgen um {{time}}',
      date: 'am {{date}} um {{time}}',
      todayDate: 'heute',
      tomorrowDate: 'morgen',
      day: 'am {{date}}',
    },
    types: {
      channelGroupUnbound: {
        label: 'Gruppe wartet auf ein Unternehmen',
        sentence:
          'Dort wurde der Bot erwähnt. Sobald die Gruppe zugeordnet ist, werden ihre Nachrichten zu Tickets.',
      },
      knowledgeSyncFailed: {
        label: 'Externe Dokumente nicht synchronisiert',
        sentence:
          'Diese Quelle konnte überhaupt nicht gelesen werden; ihre Artikel bleiben unverändert. Prüfen Sie sie auf der Seite Externe Dokumente.',
      },
      taskSyncFailed: {
        label: 'Aufgabe hat ihr GitHub-Issue oder ihren Pull Request verloren',
        sentence:
          'GitHub zeigt das Issue oder den Pull Request dieser Aufgabe nicht mehr an. Prüfen Sie es oder verfolgen Sie es nicht mehr.',
      },
      customerSpike: {
        label: 'Sprunghaft mehr Tickets eines Kunden',
        sentence:
          '{{tickets}} Tickets diese Woche; eine übliche Woche hat etwa {{usual}}.',
        thisWeek: 'Diese Woche',
        usual: 'Übliche Woche',
      },
      agentHandoff: {
        label: 'Agent übergibt',
        sentence: 'Weil {{reason}}. Bitte übernehmen Sie dieses Ticket.',
      },
      agentRunFailed: {
        label: 'Agent-Lauf fehlgeschlagen',
        sentence:
          'Der Agent konnte dieses Ticket nicht analysieren. Die Bearbeitung ist davon nicht betroffen.',
        installation:
          'Der Agent kann sein Modell nicht aufrufen. Prüfen Sie die Modelldienste. Sie werden heute nicht noch einmal benachrichtigt.',
      },
      ticketReplyUndelivered: {
        label: 'Antwort hat den Kunden nicht erreicht',
        sentence:
          'Ihre Antwort hat den Kunden nicht erreicht. Senden Sie sie erneut aus dem Ticket.',
      },
      ticketAssigned: {
        label: 'Mir zugewiesenes Ticket',
        byActor: '{{actor}} hat es Ihnen zugewiesen',
        byRule: 'Ihnen durch eine Regel zugewiesen',
        byRuleNamed: 'Ihnen durch die Regel „{{rule}}“ zugewiesen',
      },
      taskAssigned: {
        label: 'Mir zugewiesene Aufgabe',
        byActor: '{{actor}} hat sie Ihnen zugewiesen',
      },
      taskMentioned: {
        label: 'In einer Aufgabe erwähnt',
        byActor: '{{actor}} hat Sie in einem Kommentar erwähnt',
      },
      ticketCustomerMessage: {
        label: 'Neue Nachricht',
        detailLabel: 'Neue Nachricht zu Ihrem Ticket',
        sentence: '{{customer}}: {{excerpt}}',
        recorded: '{{customer}}: {{excerpt}} (erfasst von {{recorder}})',
        anonymous: 'Kunde: {{excerpt}}',
      },
      ticketCustomerSilent: {
        label: 'Kunde hat nicht geantwortet',
        sentence: 'Wartet seit {{days}} Tagen auf den Kunden',
        sentenceClosing:
          'Wartet seit {{days}} Tagen auf den Kunden; wird {{when}} geschlossen',
      },
      ticketTaskCompleted: {
        label: 'Aufgabe erledigt',
        sentence: '{{actor}} hat die Aufgabe „{{task}}“ erledigt',
        sentenceResumed:
          '{{actor}} hat die Aufgabe „{{task}}“ erledigt; das Ticket ist wieder in Bearbeitung',
      },
      ticketSlaWarning: {
        label: 'Ticket fast überfällig',
        sentence: '{{timer}} ist fällig {{when}}',
      },
      ticketSlaBreached: {
        label: 'Ticket überfällig',
        sentence: '{{timer}} ist überfällig seit {{when}}',
      },
      taskDueSoon: {
        label: 'Aufgabe bald fällig',
        sentence: 'Fällig {{when}}',
      },
      serviceExpiring: {
        label: 'Leistung endet bald',
        sentence: 'Endet am {{date}}',
      },
      approvalCommented: {
        label: 'Kommentar zu einer Genehmigung',
        byActor: '{{actor}}: {{comment}}',
      },
      approvalRequested: {
        label: 'Genehmigung wartet auf mich',
        byActor: '{{actor}} hat sie Ihnen zur Entscheidung übermittelt',
      },
      approvalDecided: {
        label: 'Über Genehmigung entschieden',
        approved: 'Genehmigt von {{approver}}',
        rejected: 'Abgelehnt von {{approver}}: {{reason}}',
        rejectedNoReason: 'Abgelehnt von {{approver}}',
      },
    },
  },
  attachments: {
    editor: {
      toolbar: 'Formatierung',
      mentionList: 'Kollegen zum Erwähnen',
      uploading: 'Wird hochgeladen…',
      bold: 'Fett',
      italic: 'Kursiv',
      strike: 'Durchgestrichen',
      code: 'Code',
      bulletList: 'Aufzählung',
      orderedList: 'Nummerierte Liste',
      quote: 'Zitat',
      heading: {
        menu: 'Textstil',
        paragraph: 'Text',
        h1: 'Überschrift 1',
        h2: 'Überschrift 2',
        h3: 'Überschrift 3',
      },
      insertFile: 'Hier ein Bild oder eine Datei einfügen',
      fullscreen: 'Vollbild',
      exitFullscreen: 'Vollbild beenden',
      emoji: 'Emoji',
      link: 'Link',
      linkAddress: 'Linkadresse',
      linkInvalid: 'Geben Sie eine Webadresse oder eine E-Mail-Adresse ein.',
      linkApply: 'Übernehmen',
      unlink: 'Link entfernen',
      emojiSearch: 'Emoji suchen',
      emojiEmpty: 'Kein Emoji gefunden',
      emojiGroups: {
        recent: 'Zuletzt verwendet',
        common: 'Häufig',
        smileys: 'Smileys',
        people: 'Personen',
        animals: 'Tiere und Natur',
        food: 'Essen und Trinken',
        travel: 'Reisen und Orte',
        activities: 'Aktivitäten',
        objects: 'Objekte',
        symbols: 'Symbole',
        flags: 'Flaggen',
      },
    },
    add: 'Dateien anhängen',
    labels: {
      title: 'Anhänge',
      images: 'Bilder',
      files: 'Dateien',
      pending: 'Zu sendende Dateien',
      upload: 'Hochladen',
      uploading: '„{name}“ wird hochgeladen…',
      preview: 'Vorschau von „{name}“',
      download: '„{name}“ herunterladen',
      remove: '„{name}“ entfernen',
      retry: '„{name}“ erneut hochladen',
      previous: 'Vorherige Datei',
      next: 'Nächste Datei',
      cancel: 'Abbrechen',
    },
    visibleNow: {
      customer: 'Diese Dateien sind für den Kunden sichtbar',
      internal: 'Diese Dateien sind nur intern',
    },
    policyCompany:
      'Bis {{size}} pro Datei; hineinziehen oder in diesen Bereich klicken und einfügen',
    uploaded: '„{{name}}“ hochgeladen',
    uploadFailed: '„{{name}}“ wurde nicht hochgeladen',
    reason: {
      tooLarge: 'Größer als {{size}}',
      tooLargeUnknown: 'Zu groß',
      blocked: 'Dieser Dateityp ist nicht erlaubt',
      unreadable: 'Diese Datei kann nicht gelesen werden',
      failed: 'Hochladen fehlgeschlagen',
      forbidden: 'Sie können hier nichts hochladen',
      notAttachable:
        'Nicht mehr verfügbar; entfernen Sie die Datei und hängen Sie sie erneut an',
      notAdded: 'Nicht zum Unternehmen hinzugefügt',
      tooMany:
        'Mehr als {{max}} Dateien auf einmal; fügen Sie den Rest separat hinzu',
    },
    notAdded: '„{{name}}“ wurde nicht angehängt: {{reason}}.',
    notAddedMore_one: '{{count}} weitere Datei wurde nicht angehängt.',
    notAddedMore_other: '{{count}} weitere Dateien wurden nicht angehängt.',
    tooMany_one:
      'Bis zu {{max}} Dateien; {{count}} weitere wurde nicht angehängt.',
    tooMany_other:
      'Bis zu {{max}} Dateien; {{count}} weitere wurden nicht angehängt.',
    tooManyOnSend: 'Bis zu {{max}} Dateien',
    waiting_one: 'Warten auf den Upload von {{count}} Datei',
    waiting_other: 'Warten auf den Upload von {{count}} Dateien',
    fixFailed:
      'Eine Datei wurde nicht hochgeladen: Wiederholen oder entfernen Sie sie vor dem Senden',
    expiredDropped_one: '{{count}} Anhang war abgelaufen und wurde entfernt.',
    expiredDropped_other:
      '{{count}} Anhänge waren abgelaufen und wurden entfernt.',
    contentOrFiles: 'Schreiben Sie etwas oder hängen Sie eine Datei an',
    downloadDenied: 'Sie können „{{name}}“ nicht herunterladen',
    downloadGone: '„{{name}}“ existiert nicht mehr',
    downloadFailed:
      '„{{name}}“ wurde nicht heruntergeladen. Versuchen Sie es erneut.',
    company: {
      emptyTitle: 'Noch keine Anhänge',
      emptyEditor:
        'Laden Sie Verträge und andere Dokumente hoch; alle, die dieses Unternehmen sehen können, sehen sie.',
      emptyReader:
        'Kollegen, die dieses Unternehmen bearbeiten dürfen, können Anhänge hochladen.',
      added_one: '{{count}} Anhang hinzugefügt',
      added_other: '{{count}} Anhänge hinzugefügt',
      removeTitle: 'Anhang „{name}“ entfernen?',
      removeDescription:
        'Personen, die dieses Unternehmen sehen können, sehen ihn dann nicht mehr. Dies kann nicht rückgängig gemacht werden.',
      removeConfirm: 'Entfernen',
      removing: 'Wird entfernt…',
      removed: 'Anhang „{{name}}“ entfernt',
      gone: 'Der Anhang existiert nicht mehr',
      removeFailed: 'Wurde nicht entfernt. Versuchen Sie es erneut.',
      removeUnknown:
        'Das Entfernen konnte nicht bestätigt werden; die Ansicht wurde aktualisiert',
      forbidden: 'Sie können die Anhänge dieses Unternehmens nicht ändern',
    },
  },
  workflowPresets: {
    on: 'An',
    off: 'Aus',
    assignment: {
      title: 'Automatische Zuweisung',
      description:
        'Neue Tickets ohne Verantwortlichen nach den Zuweisungsregeln zuweisen.',
      offConfirm:
        'Neue Tickets werden nicht mehr automatisch zugewiesen. Bereits zugewiesene Tickets sind nicht betroffen.',
    },
    waiting: {
      title: 'Warten auf den Kunden',
      description:
        'Wartet ein Ticket zu lange auf den Kunden, wird sein Verantwortlicher erinnert und das Ticket dann geschlossen. Eine Änderung gilt für danach erstellte Tickets.',
    },
    portalImpact: {
      title: 'Priorität nach Auswirkung',
      description:
        'Ein Ticket, das ein Kunde im Portal einreicht oder das über die API mit einer Auswirkung erstellt wird, beginnt mit der hier festgelegten Priorität. Mitarbeitende können sie danach ändern.',
      changed:
        'Jemand hat diese Einstellung gerade geändert. Der neueste Stand wird angezeigt; wählen Sie erneut.',
      failed: 'Speichern nicht möglich. Versuchen Sie es gleich erneut.',
    },
    reopen: {
      title: 'Zeitraum zum Wiederöffnen',
      description:
        'Ein erledigtes Ticket kann innerhalb des Zeitraums wieder geöffnet werden; danach eröffnen Sie ein neues Ticket. Eine Änderung gilt für danach erstellte Tickets.',
    },
    offTitle: '„{{preset}}“ ausschalten?',
    offButton: 'Ausschalten',
    turnedOn: '„{{preset}}“ eingeschaltet',
    turnedOff: '„{{preset}}“ ausgeschaltet',
    changedElsewhere:
      '„{{preset}}“ wurde gerade von jemand anderem geändert. Die neuesten Einstellungen werden angezeigt.',
    unknown: 'Die Änderung von „{{preset}}“ konnte nicht bestätigt werden.',
    invalid:
      '„{{preset}}“ konnte nicht gespeichert werden. Aktualisieren Sie und versuchen Sie es erneut.',
    forbidden: 'Sie haben keine Berechtigung, Voreinstellungen zu ändern.',
    readOnly:
      'Sie können die Voreinstellungen ansehen; zum Ändern ist ein Administrator nötig.',
  },
  channelNotifications: {
    title: 'Ticket-Push',
    description:
      'Neue Tickets, Tickets mit SLA-Verletzung und nicht zugewiesene Tickets in die Chatkanäle Ihres Teams posten.',
    add: 'Hinzufügen',
    newTitle: 'Push-Regel hinzufügen',
    editTitle: 'Push-Regel bearbeiten',
    readOnly: 'Sie können diese Regeln sehen, aber nicht ändern.',
    events: {
      ticketCreated: 'Neues Ticket',
      ticketSlaBreached: 'SLA verletzt',
      ticketUnassigned: 'Nicht zugewiesen',
    },
    eventWithDelay: '{{event}} ({{minutes}} Min.)',
    platforms: {
      discord: 'Discord-Bot',
      feishu: 'Feishu-Bot',
      slack: 'Slack-Bot',
    },
    columns: {
      event: 'Ereignis',
      connection: 'Verbindung',
      channel: 'Postet in',
      enabled: 'Aktiviert',
    },
    connectionGone: 'Verbindung gelöscht',
    rowActions: 'Aktionen für {{name}}',
    enableRule: 'In {{name}} posten',
    state: { on: 'An', off: 'Aus' },
    enabledToast: 'Benachrichtigungen werden wieder in {{name}} gepostet',
    disabledToast: 'Benachrichtigungen werden nicht mehr in {{name}} gepostet',
    disable: {
      title: 'Posten in {{name}} beenden?',
      description: 'Dort wird nichts gepostet, bis Sie es wieder einschalten.',
      confirm: 'Ausschalten',
    },
    forbidden: 'Sie können keine Ticket-Push-Regeln ändern.',
    gone: 'Diese Regel wurde bereits gelöscht.',
    test: {
      action: 'Test senden',
      sending: 'Test an {{name}} wird gesendet…',
      accepted: 'Test an {{name}} gesendet',
      failed: 'Der Test hat {{name}} nicht erreicht',
      pending:
        'Der Test ist noch auf dem Weg zu {{name}}. Sehen Sie gleich dort nach.',
      unknown:
        'Es ist nicht bekannt, ob der Test {{name}} erreicht hat. Sehen Sie dort nach.',
    },
    delete: {
      title: 'Benachrichtigung an {{name}} löschen?',
      description: 'Dort wird nichts mehr gepostet. Bereits Gepostetes bleibt.',
      done: 'Benachrichtigungen werden nicht mehr in {{name}} gepostet',
    },
    empty: {
      title: 'Noch keine Push-Regeln',
      description:
        'Fügen Sie eine hinzu, um neue Tickets, Tickets mit SLA-Verletzung und nicht zugewiesene Tickets in die Chatkanäle Ihres Teams zu posten.',
      readOnly: 'Bisher hat niemand eine Push-Regel hinzugefügt.',
    },
    form: {
      event: 'Ereignis',
      connection: 'Verbindung',
      chooseConnection: 'Verbindung auswählen',
      connectionRequired: 'Wählen Sie eine Verbindung.',
      channel: 'Kanal',
      chooseChannel: 'Kanal auswählen',
      channelRequired: 'Wählen Sie einen Kanal.',
      loadingChannels: 'Kanäle werden geladen…',
      noChannels:
        'Der Bot kann in keinem Kanal posten. Laden Sie ihn auf einen Server ein und geben Sie ihm die Berechtigung, Nachrichten zu senden und Links einzubetten.',
      group: 'Gruppe',
      chooseGroup: 'Gruppe auswählen',
      groupRequired: 'Wählen Sie eine Gruppe.',
      loadingGroups: 'Gruppen werden geladen…',
      noGroups:
        'Der Bot ist noch in keiner Gruppe. Fügen Sie ihn in den Einstellungen der Feishu-Gruppe unter Bots hinzu.',
      groupPrivateHint:
        'Verwenden Sie eine Gruppe nur Ihres Teams: Kunden darin würden diese Hinweise ebenfalls sehen.',
      privateHint:
        'Verwenden Sie einen Kanal, den nur Ihr Team sehen kann: Kunden darin würden diese Hinweise ebenfalls sehen.',
      noConnections:
        'Noch keine Verbindung kann Benachrichtigungen posten. Verbinden Sie einen Discord-, Feishu- oder Slack-Bot und schalten Sie seine Benachrichtigungen ein.',
      openConnections: 'Verbindungen öffnen',
      exists: 'Dieses Ereignis wird dort bereits gepostet.',
      created: 'Benachrichtigungen werden in {{name}} gepostet',
      saved: 'Benachrichtigung an {{name}} gespeichert',
      delay: 'Minuten nach Erstellung ohne Verantwortlichen',
      minutes: 'Minuten',
      delayInvalid: 'Geben Sie eine ganze Zahl von 5 bis 1440 ein.',
    },
    channelErrors: {
      NOTIFICATIONS_OFF:
        'Bei dieser Verbindung sind Benachrichtigungen ausgeschaltet. Schalten Sie sie in ihren Einstellungen ein.',
      BOT_TOKEN_MISSING:
        'Diese Verbindung hat kein Bot-Token. Geben Sie eines in ihren Einstellungen ein.',
      DISCORD_UNAVAILABLE:
        'Discord hat abgelehnt oder war nicht erreichbar. Versuchen Sie es später erneut.',
      FEISHU_UNAVAILABLE:
        'Feishu hat abgelehnt oder war nicht erreichbar. Versuchen Sie es später erneut.',
      CONNECTION_NOT_FOUND: 'Diese Verbindung existiert nicht mehr.',
      failed: 'Die Liste konnte nicht geladen werden.',
      forbidden: 'Sie können nicht sehen, wohin diese Verbindung posten kann.',
    },
  },
  assignmentRules: {
    unknownPerson: 'Gelöschter Benutzer',
    title: 'Zuweisungsregeln',
    description:
      'Tickets, die ohne Verantwortlichen erstellt werden, werden nach diesen Regeln zugewiesen.',
    explain: {
      order:
        'Aktivierte Regeln werden der Reihe nach geprüft; die erste passende entscheidet.',
      fallback:
        'Die von einer Regel gewählten Personen müssen aktivierte Kollegen sein; andere werden übersprungen, und bleibt niemand übrig, bleibt das Ticket nicht zugewiesen.',
      scope:
        'Gilt nur für Tickets, die ohne Verantwortlichen erstellt werden, auch für solche aus dem Kundenportal.',
    },
    featureTitle: 'Automatische Zuweisung',
    featureOff:
      'Die automatische Zuweisung ist ausgeschaltet; die Regeln gelten nicht.',
    new: 'Neue Regel',
    newTitle: 'Neue Zuweisungsregel',
    editTitle: 'Zuweisungsregel „{{name}}“ bearbeiten',
    editBreadcrumb: 'Zuweisungsregel bearbeiten',
    columns: {
      order: 'Reihenfolge',
      name: 'Name',
      conditions: 'Bedingungen',
      assignTo: 'Zuweisen an',
      enabled: 'Aktiviert',
    },
    state: { on: 'Aktiviert', off: 'Deaktiviert' },
    enableRule: '„{{name}}“ aktivieren',
    any: 'Jedes Ticket',
    cond: {
      service: 'Leistung: {{names}}',
      tags: 'Tags: {{names}}',
      source: 'Kanal: {{names}}',
      priority: 'Priorität: {{names}}',
      window: '{{days}} {{from}}–{{to}} ({{zone}})',
    },
    source: {
      api: 'API',
      email: 'E-Mail',
      feishu: 'Lark / Feishu',
      slack: 'Slack',
      whatsapp: 'WhatsApp',
      discord: 'Discord',
      teams: 'Microsoft Teams',
      wechat: 'WeChat',
      form: 'Webformular',
      manual: 'Von Mitarbeitenden erfasst',
      portal: 'Kundenportal',
    },
    strategy: {
      fixed: 'Fest: {{name}}',
      roundRobin: 'Reihum: {{names}}',
      leastLoad: 'Geringste Auslastung: {{names}}',
    },
    strategyLabel: {
      fixed: 'Eine Person',
      roundRobin: 'Reihum innerhalb einer Gruppe',
      leastLoad:
        'Wer die wenigsten offenen Tickets hat (ausstehend und pausiert)',
    },
    disabledPerson: ' (deaktiviert)',
    rowActions: 'Aktionen für „{{name}}“',
    form: {
      basics: 'Grundlagen',
      name: 'Name',
      namePlaceholder: 'z. B. Dringende Tickets tagsüber',
      nameRequired: 'Geben Sie einen Namen ein',
      nameTaken: 'Eine Regel mit diesem Namen existiert bereits',
      enabled: 'Aktiviert',
      conditions: 'Bedingungen',
      conditionsHint: 'Alle leer lassen, um jedes Ticket zu erfassen.',
      service: 'Leistung',
      anyService: 'Jede Leistung',
      searchService: 'Leistungen suchen',
      tags: 'Tags',
      anyTag: 'Jeder Tag',
      searchTag: 'Tags suchen',
      tagsHint: 'Das Ticket hat einen dieser Tags',
      noOption: 'Keine passende Option',
      disabledOption: '{{name}} (deaktiviert)',
      optionsFailed:
        'Die Optionen wurden nicht geladen. Versuchen Sie es später erneut.',
      optionsChanged:
        'Eine gewählte Leistung oder ein gewählter Tag ist nicht mehr verfügbar. Wählen Sie erneut.',
      source: 'Kanal',
      priority: 'Priorität',
      window: 'Nur zu diesen Zeiten',
      weekdays: 'Tage',
      from: 'Von',
      to: 'Bis',
      timezone: 'Zeitzone',
      timezoneSearch: 'Zeitzonen suchen',
      timezoneNone: 'Keine passende Zeitzone',
      windowHint:
        'Ein „Bis“ vor dem „Von“ reicht über Mitternacht, z. B. 22:00–08:00.',
      assignTo: 'Zuweisen an',
      method: 'Methode',
      people: 'Personen',
      person: 'Person',
      addPerson: 'Person hinzufügen',
      remove: '{{name}} entfernen',
      peopleRequired: 'Wählen Sie Personen',
      peopleInvalid:
        'Eine gewählte Person ist kein aktivierter Kollege. Wählen Sie erneut.',
      tooMany: 'Höchstens 20 Personen',
      weekdayRequired: 'Wählen Sie mindestens einen Tag',
      timeRequired: 'Wählen Sie eine Uhrzeit',
      sameTime: 'Beginn und Ende dürfen nicht gleich sein',
      keptFirst: 'Die erste Person wurde behalten: {{name}}',
      disabledPersonHint: 'Deaktiviert; wird übersprungen',
    },
    create: 'Erstellen',
    creating: 'Wird erstellt…',
    moveUp: 'Nach oben',
    moveDown: 'Nach unten',
    moveFirst: 'Ganz nach oben',
    disable: {
      title: 'Zuweisungsregel „{{name}}“ deaktivieren?',
      description:
        'Neue passende Tickets gehen dann an die nachfolgenden Regeln.',
      confirm: 'Deaktivieren',
    },
    delete: {
      title: 'Zuweisungsregel „{{name}}“ löschen?',
      description:
        'Dies kann nicht rückgängig gemacht werden. Bereits zugewiesene Tickets sind nicht betroffen.',
      done: 'Zuweisungsregel „{{name}}“ gelöscht',
    },
    created: 'Zuweisungsregel „{{name}}“ erstellt',
    saved: 'Zuweisungsregel „{{name}}“ gespeichert',
    enabledToast: 'Zuweisungsregel „{{name}}“ aktiviert',
    disabledToast: 'Zuweisungsregel „{{name}}“ deaktiviert',
    moved: '„{{name}}“ verschoben',
    reorderChanged:
      'Die Reihenfolge wurde gerade von jemand anderem geändert. Der neueste Stand wird angezeigt.',
    reorderUnknown:
      'Das Speichern der Reihenfolge konnte nicht bestätigt werden. Die aktuelle Reihenfolge wird angezeigt.',
    changed:
      'Jemand hat diese Regel gerade geändert. Ihre Änderungen bleiben erhalten.',
    rowChanged: 'Jemand hat diese Regel gerade geändert; aktualisiert.',
    rowUnknown:
      'Die Änderung von „{{name}}“ konnte nicht bestätigt werden. Der aktuelle Stand wird angezeigt.',
    gone: 'Diese Regel wurde gelöscht.',
    backToList: 'Zurück zu den Zuweisungsregeln',
    forbidden: 'Sie haben keine Berechtigung, Zuweisungsregeln zu ändern.',
    empty: {
      title: 'Keine Zuweisungsregeln',
      description:
        'Sobald Sie eine Regel hinzufügen, werden neue Tickets danach zugewiesen.',
      readOnly:
        'Bitten Sie einen Administrator, Zuweisungsregeln hinzuzufügen.',
    },
    readOnly:
      'Sie können die Regeln ansehen; zum Ändern ist ein Administrator nötig.',
  },
  demoData: {
    banner: {
      offer:
        'Noch keine Demodaten. Importieren Sie einen Beispieldatensatz, um Tickets, Aufgaben und Genehmigungen mit realistischen Datensätzen auszuprobieren.',
      importing: 'Demodaten werden importiert…',
      open: 'Demodaten importieren',
      dismiss: 'Ausblenden',
    },
    title: 'Demodaten',
    description:
      'Einen Demodatensatz importieren, um den Support-Desk auszuprobieren, und ihn wieder entfernen. Ihre eigenen Datensätze werden nie berührt.',
    statusTitle: 'Demodatensatz',
    status: {
      none: 'Nicht importiert',
      importing: 'Wird importiert',
      present: 'Importiert',
      removing: 'Wird entfernt',
      failed: 'Fehlgeschlagen',
    },
    statusHint: {
      none: 'Nichts vom Demodatensatz ist in dieser Installation.',
      importing: 'Der Demodatensatz wird importiert.',
      removing: 'Der Demodatensatz wird entfernt.',
      failed: 'Der letzte Lauf wurde nicht abgeschlossen.',
    },
    presentSince: 'Importiert am {{date}}.',
    contents:
      'Fünfzehn Kundenunternehmen mit ihren Kontakten und Leistungslaufzeiten; 99 Tickets aus Kundenportal, E-Mail, Feishu-Gruppen, Slack-, Discord- und Teams-Kanälen, WeCom-Kundenservice, WhatsApp, Webformular und manueller Erfassung, in jedem Status, mit ihren Unterhaltungen und SLA-Timern; Aufgaben, Genehmigungen, Wissensartikel, drei Mitarbeiterkonten und über zwanzig Kundenportal-Konten.',
    importing: 'Wird importiert…',
    removing: 'Wird entfernt…',
    failedHint:
      'Entfernen Sie die Demodaten, um aufzuräumen, was der Lauf hinterlassen hat, und importieren Sie sie dann erneut.',
    counts: {
      companies: 'Unternehmen',
      contacts: 'Kontakte',
      companyServices: 'Leistungslaufzeiten',
      tickets: 'Tickets',
      tasks: 'Aufgaben',
      approvals: 'Genehmigungen',
      services: 'Katalogleistungen',
      tags: 'Tags',
      accounts: 'Demokonten',
    },
    accountsTitle: 'Demokonten',
    roles: {
      supervisor: 'Supervisor',
      agent: 'Supportmitarbeiter',
      customer: 'Kundenportal',
    },
    password: 'Passwort',
    moreCustomers_one: 'Und {{count}} weiteres Kundenportal-Konto.',
    moreCustomers_other: 'Und {{count}} weitere Kundenportal-Konten.',
    accountsHint:
      'Beim Entfernen der Demodaten werden diese Konten deaktiviert.',
    language: 'Sprache',
    languages: { 'zh-CN': 'Chinesisch', 'en-US': 'Englisch' },
    readOnly:
      'Sie können die Demodaten ansehen; zum Importieren oder Entfernen ist ein Administrator nötig.',
    import: 'Demodaten importieren',
    remove: 'Demodaten entfernen',
    cancel: 'Abbrechen',
    confirmImport: {
      title: 'Demodaten importieren?',
      description:
        'Demo-Unternehmen, Kontakte, Tickets, Aufgaben, Genehmigungen, Wissensartikel und Konten werden neben Ihren eigenen Datensätzen angelegt. Sie können sie jederzeit wieder entfernen. Der Administrator wird außerdem Supervisor und erhält einige Tickets und Aufgaben.',
      action: 'Importieren',
    },
    confirmRemove: {
      title: 'Demodaten entfernen?',
      description:
        'Jeder vom Import erstellte Datensatz wird gelöscht, samt allem, was seitdem zu den Demo-Unternehmen und -Tickets hinzugefügt wurde, und die Demokonten werden deaktiviert. Dies kann nicht rückgängig gemacht werden.',
      action: 'Entfernen',
    },
    imported: 'Demodaten importiert',
    removed: 'Demodaten entfernt',
    importFailed: 'Die Demodaten konnten nicht importiert werden',
    removeFailed: 'Die Demodaten konnten nicht entfernt werden',
    problems: {
      forbidden:
        'Sie haben keine Berechtigung, die Demodaten zu importieren oder zu entfernen.',
      refused:
        'Der Zustand der Demodaten hat sich inzwischen geändert; die Seite zeigt den aktuellen Stand.',
      failed:
        'Der Server war nicht erreichbar. Die Seite zeigt den aktuellen Stand der Demodaten.',
    },
  },
  globalSearch: {
    label: 'Alles durchsuchen',
    nav: 'Suche',
    placeholder:
      'Tickets, Aufgaben, Genehmigungen, Unternehmen und Kontakte suchen…',
    hint: 'Tickets, Aufgaben, Genehmigungen, Unternehmen und Kontakte nach Nummer, Titel oder Name suchen.',
    searching: 'Wird gesucht…',
    noResults: 'Nichts passt zu „{{q}}“',
    showAll: 'Alle in {{list}} anzeigen',
    groups: {
      tickets: 'Tickets',
      tasks: 'Aufgaben',
      approvals: 'Genehmigungen',
      companies: 'Unternehmen',
      contacts: 'Kontakte',
    },
  },
  overrides: {
    '@nocobase/app-plugin-connections': {
      page: {
        description:
          'Alles, was das Supportsystem mit anderen Systemen verbindet, gruppiert nach Zweck.',
      },
    },
  },
};

export default deDE;
