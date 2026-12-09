// French (France) copy of the application's own strings; keys follow en-US.ts.
import inbox from '../extensions/nocobase-inbox/locales/fr-FR.js';
import fileUi from '../extensions/nocobase-file-component-ui/locales/fr-FR.js';
import type { AppResource } from './en-US.js';
import system from './template/fr-FR.js';

const frFR: AppResource = {
  languageNames: {
    simplifiedChinese: 'Chinois (simplifié)',
    traditionalChinese: 'Chinois (traditionnel)',
  },
  loginActivity: {
    heading: 'Chaque ticket, pris en charge par l’équipe et l’Agent ensemble',
    description:
      'Les clients écrivent depuis n’importe quel canal ; l’Agent accuse réception, trie, enquête et rédige, et votre équipe vérifie et répond jusqu’à la résolution.',
    phases: {
      received: 'Reçu',
      handling: 'En traitement',
      resolved: 'Résolu',
    },
    statuses: {
      new: 'Nouveau',
      open: 'Ouvert',
      waitingCustomer: 'En attente',
      resolved: 'Résolu',
    },
    ticket: {
      number: '#128',
      channel: 'Discord',
      title: 'L’export Excel expire depuis la mise à jour d’hier soir',
      customer: 'Huaxin Telecom · Daniel Wu',
      priority: 'Haute',
      slaLeft: 'Première réponse dans 3 h',
      slaMet: 'SLA respecté',
    },
    timeline: 'Activité',
    participants: {
      customer: 'Daniel Wu',
      agent: 'Agent',
      colleague: 'Mia Li',
    },
    steps: {
      asked:
        'a demandé dans un canal Discord : l’export Excel expire depuis la mise à jour',
      acknowledged: 'a répondu avoir reçu la demande, avec son numéro',
      triaged: 'l’a passé en priorité haute avec l’étiquette Export',
      investigated:
        'a trouvé un ticket similaire, #97, un article et où chercher',
      drafted: 'a rédigé une réponse à partir de ses trouvailles',
      replied: 'a modifié une ligne et envoyé la réponse',
      confirmed: 'a répondu : l’export fonctionne maintenant, merci',
      resolved: 'l’a résolu, dans les délais du SLA',
    },
    capabilities: {
      channels: 'Tous les canaux',
      translation: 'Traduction',
      triage: 'Tri',
      investigation: 'Enquête',
      draft: 'Brouillons de réponse',
      sla: 'SLA',
    },
  },
  landing: {
    noRole: {
      title: 'Vous n’avez encore aucun rôle',
      description:
        'Demandez à un administrateur de vous attribuer le rôle Agent ou Superviseur dans la gestion des utilisateurs, puis reconnectez-vous.',
    },
  },
  setupGuide: {
    title: 'Étapes de configuration',
    hint: 'Commencez ici : ce qu’il faut faire sur la plateforme, et où trouver ce que demande le formulaire ci-dessous',
    copy: 'Copier {{value}}',
    feishu: {
      appTitle: 'Configurer l’application',
      groupTitle: 'Connecter le groupe d’un client',
      create:
        'Ouvrez la console développeur{link} et choisissez Create custom app, avec un nom et une icône.',
      bot: 'Dans l’application, sous Features → Add features, trouvez Bot et ajoutez-le.',
      scopes:
        'Sous Development Configuration → Permissions & Scopes, ajoutez des autorisations : recherchez, sélectionnez et confirmez ces six-là.',
      notes: {
        mentions: 'Recevoir les messages qui mentionnent le bot',
        reply: 'Répondre dans le groupe en tant que bot',
        groupName: 'Lire le nom du groupe',
        threads:
          'Recevoir chaque message du groupe, pour que les clients n’aient pas à mentionner le bot ; seuls ceux qui concernent un ticket sont conservés',
        sendFiles: 'Envoyer les pièces jointes d’une réponse dans le groupe',
        keepFiles:
          'Conserver les images et fichiers du groupe sur le ticket (pas pour les groupes externes)',
        receive: 'Recevoir les messages',
        botAdded:
          'Afficher un groupe sous Support > Canaux > Feishu / Lark dès que le bot y est ajouté',
        botRemoved: 'Retirer un groupe quand le bot en est retiré',
        disbanded:
          'Retirer un groupe dissous de Support > Canaux > Feishu / Lark',
        chatUpdated:
          'Paramètres du groupe modifiés : un groupe renommé affiche ici son nouveau nom',
      },
      credentials:
        'Copiez l’App ID et l’App Secret sous Credentials & Basic Info → App Credentials, saisissez-les ci-dessous, choisissez l’édition (Feishu ou Lark) puis Enregistrer et connecter.',
      events:
        'De retour dans la console, sous Events & Callbacks → Event Configuration, choisissez de recevoir les événements par une connexion persistante et enregistrez (l’enregistrement ne passe qu’une fois l’étape précédente connectée). Choisissez ensuite Add events et ajoutez ces cinq événements.',
      publish:
        'Sous App Release → Version Management & Release, créez une version dont la disponibilité inclut les collègues qui ajouteront le bot aux groupes. Pour rejoindre les groupes externes des clients, autorisez l’ajout du bot aux groupes externes sous le partage externe (grisé tant que l’organisation n’est pas vérifiée). Enregistrez, soumettez la version et faites-la approuver par un administrateur. Les changements d’autorisations, d’événements et de bot ne prennent effet qu’avec une version publiée.',
      createGroup:
        'Créez le groupe du client avec, pour l’instant, uniquement vos collègues, en choisissant **Topic** comme mode de groupe : tout ce qui s’y dit appartient à un sujet, si bien qu’un client ne peut pas compléter un ticket hors de son fil par erreur, et un nouveau sujet d’un client ouvre un ticket sans mentionner le bot.',
      group:
        'Ajoutez le bot au groupe : dans les paramètres du groupe, sous Group bots, choisissez Add bot et sélectionnez cette application.',
      bind: 'Le groupe apparaît sous Support > Canaux > Feishu / Lark : associez-le à une entreprise et, si vous le souhaitez, à un contact par défaut.',
      invite:
        'Une fois le groupe associé, invitez-y le client : ce qu’il écrit dès le début ouvre des tickets.',
    },
    slack: {
      appTitle: 'Configurer l’application',
      channelTitle: 'Connecter le canal d’un client',
      create:
        'Sur la page des applications Slack{link}, choisissez Create an App, puis Paste a manifest sous From scratch, effacez l’exemple déjà présent, collez tout le manifeste ci-dessous (JSON ou YAML sont acceptés), puis choisissez l’espace de travail (il ne pourra plus être changé) et Next. Sous Review your app, vérifiez que What it can do in Slack en liste 9 et What it can respond to in Slack en liste 11, puis choisissez Create. Cela active Socket Mode et ajoute les scopes et événements nécessaires au bot, de sorte qu’un client qui répond dans le fil d’un ticket est entendu sans le mentionner. L’application reçoit chaque message de ses canaux ; cette application ne conserve que ceux qui appartiennent à un ticket.',
      manifest: 'le manifeste',
      appToken:
        'Sous Basic Information → App-Level Tokens, choisissez Generate Token and Scopes, ajoutez ce scope et générez le jeton. Le jeton commençant par xapp- est l’App-Level Token ci-dessous.',
      install:
        'Sous Install App, choisissez Install to Workspace et autorisez (réinstallez après avoir changé les scopes). Le Bot User OAuth Token, commençant par xoxb-, est le Bot Token ci-dessous ; saisissez-le avec l’App-Level Token et enregistrez.',
      channel:
        'Dans le canal, tapez /invite @ suivi du nom du bot pour l’inviter.',
      createChannel:
        'Dans Slack, choisissez + à côté de Channels dans la barre latérale et créez un canal pour le client, par exemple ext-nom-du-client, public ou privé. Limitez-le pour l’instant à vos collègues.',
      bind: 'Le canal apparaît aussitôt sous Support > Canaux > Slack : associez-le à une entreprise et, si vous le souhaitez, à un contact par défaut.',
      invite:
        'Une fois le canal associé, invitez le client : choisissez le nom du canal, puis Invite people from other companies sous Add people, et saisissez son e-mail (c’est Slack Connect, généralement sur une offre payante). Une mention du bot ouvre alors un ticket ; ce que vos collègues écrivent dans le fil d’un ticket compte comme une réponse du support.',
    },
    whatsapp: {
      create:
        'Dans le tableau de bord développeur de Meta{link}, choisissez Create App avec le cas d’usage de connexion aux clients via WhatsApp, et choisissez un portefeuille d’entreprise. Réservez-la à cette application : une application Meta n’a qu’une adresse de rappel.',
      ids: 'Sous API Setup de l’application, choisissez le numéro dédié et copiez son ID de numéro de téléphone et l’ID du compte WhatsApp Business (Messaging account ID sur les écrans récents).',
      token:
        'Dans les paramètres d’entreprise de Meta{link}, sous System Users, ajoutez un utilisateur système, attribuez-lui l’application et le compte WhatsApp avec un contrôle total, et générez un jeton avec ces trois autorisations.',
      secret:
        'Sous Settings → Basic de l’application, affichez et copiez l’App Secret.',
      save: 'Saisissez ci-dessous l’ID du numéro de téléphone, l’ID du compte d’entreprise, le jeton d’accès et l’App Secret, puis enregistrez.',
      webhook:
        'Après l’enregistrement, saisissez l’URL de rappel et le jeton de vérification de la section Webhook ci-dessous dans la configuration webhook de l’application (Use cases → Customize → Configuration sur les applications récentes, WhatsApp → Configuration sur les anciennes) puis, une fois vérifiée, abonnez-vous à ce champ. L’application doit être accessible à une adresse HTTPS publique.',
      live: 'Mettez l’application en production comme l’exige sa section Publish, sinon Meta ne transmet rien des vrais clients.',
    },
    discord: {
      create:
        'Dans le portail développeur de Discord{link}, choisissez New Application.',
      token:
        'Sur la page Bot, choisissez Reset Token et copiez le jeton du bot.',
      intent:
        'Sur la même page, sous Privileged Gateway Intents, activez Message Content Intent. Sans cela, le bot ne peut pas lire les fils et l’enregistrement est refusé.',
      save: 'Saisissez le jeton ci-dessous et enregistrez.',
      invite:
        'Après l’enregistrement, ouvrez le lien d’invitation affiché ci-dessous pour ajouter le bot à un serveur.',
      channel:
        'Mentionnez le bot dans un canal. Le canal apparaît alors sous Support > Canaux > Discord : associez-le à une entreprise et à un contact par défaut. Si collègues et clients partagent le serveur, saisissez aussi les rôles de vos collègues.',
    },
    api: {
      title: 'Utilisation',
      hint: 'Une fois que les développeurs du client ont la clé, voici comment leur système appelle l’API',
      key: 'Choisissez Ajouter un accès en haut à droite, nommez le système et choisissez une entreprise. La clé n’est **affichée qu’une fois** : remettez-la à leurs développeurs pour qu’ils la conservent. Une clé perdue ne peut être que régénérée depuis le menu de cette ligne, et l’ancienne cesse aussitôt de fonctionner.',
      call: 'Leur système envoie chaque requête à l’adresse ci-dessous, avec la clé dans l’en-tête **x-api-key**. La création et l’envoi exigent aussi un **Idempotency-Key** (un horodatage en millisecondes, un point et un UUID) : répéter une requête avec la même valeur renvoie le premier résultat, si bien qu’un délai dépassé peut être retenté sans risque.',
      ticket:
        '**Créer un ticket** avec un titre, une description et l’adresse du contact (contactEmail). Si l’entreprise n’a pas encore ce contact, un nom (contactName) l’accompagnant le crée. Mettez leur propre numéro dans externalId : le ticket est retrouvé grâce à lui, et cela évite de le créer deux fois.',
      example: 'Exemple de requête',
      messages:
        '**Lire les réponses et écrire à nouveau** : la conversation contient les messages du client et les réponses du support, jamais les notes internes ; afterId ne renvoie que les nouveautés. Un message du client relance un ticket en attente et rouvre un ticket résolu. Plus rien ne peut être envoyé une fois que canReply du ticket vaut false.',
      files:
        '**Envoyer des fichiers** : téléversez d’abord chacun d’eux, puis mettez les ids renvoyés dans fileIds du ticket ou du message. Chaque pièce jointe de la conversation a une adresse pour la télécharger avec la même clé.',
      limits:
        'Chaque accès autorise par défaut **300 lectures, 60 écritures et 30 téléversements par minute**. En cas de 429 RATE_LIMITED, attendez le nombre de secondes indiqué dans Retry-After et retentez les écritures avec le même Idempotency-Key. Si 429 PENDING_UPLOADS_FULL apparaît, joignez certains fichiers en attente ou laissez-les expirer. Le quota par défaut est de 100 fichiers ou 500 Mio, selon la première limite atteinte.',
      webhook:
        'Pour être prévenu aussitôt d’une nouvelle réponse ou d’un changement de statut, configurez un **Webhook** depuis le menu de cette ligne ; sinon, interrogez régulièrement les changements avec updatedAfter et afterId.',
      docs: 'Chaque champ, réponse et erreur figure dans la documentation de l’API {link}, sous « Support API ».',
    },
    teams: {
      create:
        'Dans le portail Azure{link}, choisissez Create a resource et créez un Azure Bot, avec Single Tenant comme type de Microsoft App ID (le multi-tenant ne peut plus être créé).',
      channel:
        'Dans la nouvelle ressource, sous Channels, ajoutez Microsoft Teams, acceptez les conditions et appliquez.',
      secret:
        'Sous Configuration, copiez le Microsoft App ID et l’App Tenant ID, choisissez Manage à côté du Microsoft App ID et ajoutez un nouveau secret client sous Certificates & secrets, en copiant sa valeur (Value).',
      save: 'Saisissez ci-dessous le Microsoft App ID, le secret client et l’ID du tenant, puis enregistrez.',
      endpoint:
        'Après l’enregistrement, saisissez le point de terminaison de messagerie affiché ci-dessous comme Messaging endpoint de l’Azure Bot sous Configuration. Ce doit être une adresse HTTPS publique.',
      siteConsent:
        'Pour les documents des canaux, ajoutez l’autorisation d’application Microsoft Graph Sites.Selected dans Entra et accordez le consentement administrateur. Utilisez l’ID du tenant hôte ; n’accordez jamais au bot un accès aux fichiers de tout le tenant.',
      siteGrant:
        'Pour chaque canal de support, ouvrez Files → Open in SharePoint. Un administrateur SharePoint également membre de ce site doit accorder au bot l’accès en écriture à ce site, avec un outil d’administration disposant de Sites.FullControl.All. Les canaux partagés et privés ont des sites distincts. Cela donne accès à tous les fichiers du site choisi.',
      filePackage:
        'Applications existantes : téléchargez ce package mis à jour, mettez à jour l’application dans Teams et faites accepter File.Read.Group par le propriétaire de l’équipe. Installez-le aussi dans le canal partagé ou privé pris en charge. Testez la réception et l’envoi d’un fichier dans chaque canal ; le consentement du tenant seul ne prouve pas l’accès au site ni l’accès RSC. Pour révoquer, retirez l’accès au site ou le consentement Sites.Selected.',
      package:
        'Téléchargez le package de l’application ci-dessous, importez-le dans Teams et ajoutez-le à une équipe. Le canal choisi apparaît pour l’association à une entreprise avant que quiconque y écrive ; les autres canaux apparaissent à leur première mention du bot.',
    },
    wechat: {
      api: 'Dans la console d’administration de WeCom{link}, ouvrez App Management → WeChat Customer Service, choisissez API, sélectionnez une application auto-développée pour l’appeler et associez les comptes à connecter. Les règles d’accueil propres à WeCom ne s’appliquent plus à ces comptes.',
      corpId: 'Copiez le Corp ID en bas de My Company → Company Info.',
      secret:
        'Ouvrez l’application sous App Management → Self-built, puis affichez et copiez son Secret. Sa visibilité doit inclure les collègues qui reçoivent les clients, sinon les appels échouent avec 60030.',
      save: 'Saisissez ci-dessous le Corp ID et le Secret de l’application, puis enregistrez.',
      callback:
        'Après l’enregistrement, saisissez l’URL, le Token et l’EncodingAESKey affichés ci-dessous sous Receive messages → API receiving settings de l’application. WeCom vérifie l’adresse à l’enregistrement : ce doit être un domaine public (pas une IP), enregistré au nom de votre entreprise ou d’une entreprise liée.',
      ip: 'Une nouvelle application auto-développée doit inclure l’IP publique de ce serveur parmi ses IP de confiance sur sa page, sinon les appels échouent avec 60020.',
      link: 'Récupérez ci-dessous le lien d’un compte et placez-le là où les clients le trouveront.',
    },
  },
  feishu: {
    title: 'Lark / Feishu',
    description:
      'Les clients ouvrent un ticket par un nouveau sujet dans un groupe à sujets, ou en mentionnant le bot dans un groupe de discussion, et poursuivent dans son fil ; le support répond depuis le ticket.',
    connection: 'Connexion',
    appId: 'App ID',
    appSecret: 'App Secret',
    appSecretSaved: 'Enregistré ; laissez vide pour le conserver',
    appIdRequired: 'Saisissez l’App ID',
    appSecretRequired: 'Saisissez l’App Secret',
    domain: 'Édition',
    domains: { feishu: 'Feishu', lark: 'Lark (international)' },
    save: 'Enregistrer et connecter',
    saved: 'Enregistré',
    disconnect: 'Déconnecter',
    disconnectTitle: 'Déconnecter Lark / Feishu ?',
    disconnectDescription:
      'Ferme la connexion et efface l’App ID et l’App Secret ; les associations des groupes et leurs tickets sont conservées. Tant que la connexion est coupée, rien de ce qui se dit dans les groupes n’est reçu et aucune réponse ne leur parvient ; une nouvelle connexion redemande l’App ID et l’App Secret.',
    disconnected: 'Lark / Feishu déconnecté',
    refused:
      'Lark / Feishu a refusé ces identifiants (code {{code}}). Vérifiez l’App ID, l’App Secret et l’édition choisie.',
    unreachable:
      'Lark / Feishu est injoignable depuis ce serveur. Vérifiez son accès réseau.',
    secretsNotConfigured:
      'L’application n’a pas de clés maîtres pour conserver l’App Secret.',
    bot: 'Bot : {{name}}',
    demo: 'Démo',
    demoHint:
      'Il s’agit de la connexion des données de démonstration, qui n’atteint jamais Feishu : une réponse dans un groupe de démonstration est seulement enregistrée comme envoyée. Enregistrez l’App ID et l’App Secret de votre propre application pour en faire une vraie connexion.',
    groups: 'Groupes',
  },
  channelSettings: {
    open: 'Paramètres',
  },
  imChannel: {
    groupsTitle: {
      feishu: 'Groupes Feishu / Lark',
      slack: 'Canaux Slack',
      discord: 'Canaux Discord',
      teams: 'Canaux Teams',
      whatsapp: 'Clients WhatsApp',
      wechat: 'Clients WeChat',
    },
    connectionsNote:
      'Cette connexion, ses identifiants, son test et ses exécutions récentes se trouvent aussi dans',
    connectionsLink: 'Paramètres système › Connexions',
    ackLine: 'Confirmation {{status}}',
    ackStatus: {
      pending: 'en cours d’envoi',
      processing: 'en cours d’envoi',
      sent: 'envoyée',
      failed: 'non envoyée',
    },
    groupRemoved: 'Groupe retiré',
    replyMark: {
      topicClosed: 'non envoyé : le sujet est fermé',
      byBot: 'Bot {{bot}} · {{status}}',
      byAccount: 'Compte professionnel {{bot}} · {{status}}',
      channels: {
        feishu: 'Feishu',
        slack: 'Slack',
        whatsapp: 'WhatsApp',
        discord: 'Discord',
        teams: 'Teams',
        wechat: 'WeChat',
      },
      inChannel: 'Répondu dans {{channel}}',
      inChannelHint:
        'Écrit directement dans la discussion {{channel}}, pas ici',
    },
    unnamed: 'Sans nom',
    external: 'Externe',
    internal: 'Interne',
    unbound: 'Non associé',
    filters: {
      waiting: 'Avec messages en attente',
      failed: 'Avec messages en échec',
    },
    fields: {
      name: 'Nom',
      groupName: 'Nom du groupe',
      channelName: 'Nom du canal',
      customer: 'Client',
      kind: 'Type',
      company: 'Entreprise',
      contact: 'Contact par défaut',
      messages: 'Messages à traiter',
      tickets: 'Tickets',
      actions: 'Actions',
    },
    groupsElsewhere:
      'Géré sous Support > Canaux > {{entry}} : associez chacun à une entreprise, retirez-en un, ou réessayez ce qui a échoué.',
    openGroups: 'Gérer',
    waiting: '{{count}} en attente d’association',
    ticketsOpen: 'Ouverts : {{count}}',
    ticketsTotal: 'Total : {{count}}',
    failed: '{{count}} en échec',
    bind: 'Associer',
    rebind: 'Modifier l’association',
    unbind: 'Dissocier',
    retry: 'Réessayer',
    retried: 'Remis en file d’attente',
    unbindTitle: 'Dissocier {{name}} ?',
    unbindDescription:
      'Les nouveaux messages d’ici attendent une nouvelle association. Ses tickets sont conservés, et les réponses arrivent toujours ici.',
    remove: 'Retirer',
    removeTitle: 'Retirer {{name}} ?',
    removeDescription:
      'Pour un élément qui n’existe plus, comme un groupe dissous. Ce qui attend ou a échoué ici et les réponses pas encore envoyées sont abandonnés, et ses tickets ne répondent plus ici ; les tickets et leur chronologie sont conservés. Si un message arrive de nouveau d’ici, il revient non associé.',
    bindTitle: 'Associer {{name}}',
    bindHint:
      'Les tickets venant d’ici appartiennent à cette entreprise et sont rattachés à la personne qui écrit : la première fois qu’une personne écrit, elle est retrouvée par son nom parmi les contacts de l’entreprise, ou ajoutée comme contact, et ses tickets lui sont rattachés par la suite.',
    bindHintPerson:
      'Les tickets de ce client appartiennent à cette entreprise et sont rattachés au contact choisi.',
    contactHint:
      'Utilisé seulement quand le canal ne peut pas dire qui a écrit ; peut rester vide.',
    autoReplies: {
      title: 'Réponses prédéfinies',
      hint: 'Messages fixes que le bot envoie aux clients à des moments précis. Chacun existe en douze langues et part dans celle du client, ou en anglais si elle ne peut pas être déterminée.',
      ackEnabled: 'Envoyer la confirmation de nouveau ticket',
      ack: 'Confirmation de nouveau ticket',
      ackHint:
        'Envoyée à l’ouverture d’un ticket. {{number}} est remplacé par le numéro du ticket.',
      unbound: 'Pas encore reconnu',
      unboundHint:
        'Envoyé à une personne qui écrit pour la première fois, jusqu’à ce qu’elle soit associée à une entreprise.',
      filesNotSent: 'Pièces jointes non envoyées',
      filesNotSentHint:
        'Ajouté sous une réponse dont les pièces jointes n’ont pas pu partir. {{count}} est remplacé par leur nombre.',
    },
    saved: 'Enregistré',
    company: 'Entreprise',
    companyPlaceholder: 'Choisir une entreprise',
    companyRequired: 'Choisissez une entreprise active',
    contact: 'Contact par défaut',
    contactPlaceholder: 'Choisir un contact',
    contactRequired: 'Choisissez un contact de cette entreprise',
    panel: {
      windowOpen: 'Les réponses lui parviennent jusqu’à {{time}}.',
      messagesLeft:
        'Encore {{count}} messages peuvent lui parvenir avant qu’il n’écrive à nouveau.',
      messagesUsed:
        'WeChat accepte cinq messages jusqu’à ce que le client écrive à nouveau. Celui-ci ne sera pas envoyé.',
      windowClosed:
        'Fenêtre de {{hours}} heures dépassée : une réponse n’arrivera pas tant que le client n’aura pas écrit à nouveau.',
      templateUnavailable:
        'Le modèle n’est pas disponible pour le moment. Synchronisez dans les paramètres et réessayez.',
      retry: 'Réessayer',
      queued: 'Remis en file d’attente',
    },
    state: {
      off: 'Non connecté',
      connecting: 'Connexion en cours',
      connected: 'Connecté',
      error: 'Échec de la connexion',
    },
  },
  whatsapp: {
    title: 'WhatsApp',
    description:
      'Un client qui écrit à votre numéro WhatsApp ouvre un ticket, ses messages suivants le poursuivent, et le support répond depuis le ticket.',
    wabaId: 'ID du compte WhatsApp Business',
    wabaIdHint:
      'Sert à lire les modèles de message. Sans lui, aucun modèle ne peut être envoyé.',
    templates: {
      title: 'Modèles de message',
      hint: 'Les modèles sont créés et validés dans le tableau de bord de Meta et copiés ici toutes les heures. Un ticket ne peut envoyer que des modèles utilitaires approuvés.',
      sync: 'Synchroniser maintenant',
      synced: 'Synchronisé',
      syncFailed: 'Échec de la synchronisation ({{code}})',
      lastSync: 'Dernière synchronisation : {{time}}',
      neverSynced: 'Pas encore synchronisé',
      empty: 'Aucun modèle pour l’instant.',
      usable: 'Utilisable',
      fields: {
        name: 'Nom',
        language: 'Langue',
        category: 'Catégorie',
        status: 'Statut de validation',
        usable: 'Depuis un ticket',
      },
      obstacles: {
        NOT_APPROVED: 'Non approuvé',
        NOT_UTILITY: 'Pas un modèle utilitaire',
        MEDIA_HEADER: 'Les en-têtes média ne sont pas encore pris en charge',
        HEADER_VARIABLE:
          'Les variables d’en-tête ne sont pas encore prises en charge',
        BUTTON_VARIABLE:
          'Les variables de bouton ne sont pas encore prises en charge',
        UNSUPPORTED_COMPONENT: 'Ce contenu n’est pas encore pris en charge',
        NO_BODY: 'Pas de corps',
      },
      send: 'Envoyer un modèle',
      dialogTitle: 'Envoyer un modèle de message',
      dialogHint:
        'Passé la fenêtre de 24 heures, un modèle est le seul moyen de joindre le client. Meta facture selon sa catégorie.',
      choose: 'Modèle',
      choosePlaceholder: 'Choisir un modèle',
      chooseRequired: 'Choisissez d’abord un modèle',
      none: 'Aucun modèle n’est utilisable. Synchronisez dans les paramètres, ou créez un modèle utilitaire dans le tableau de bord de Meta.',
      valueRequired: 'Renseignez ce champ',
      preview: 'Le client verra',
      sent: 'Mis en file d’envoi',
      submit: 'Envoyer',
      refused:
        'Ce modèle ne peut pas être envoyé pour le moment. Synchronisez et réessayez.',
    },
    connection: 'Connexion',
    phoneNumberId: 'ID du numéro de téléphone',
    accessToken: 'Jeton d’accès',
    appSecret: 'App secret',
    savedHint: 'Enregistré ; laissez vide pour le conserver',
    phoneNumberIdRequired: 'Saisissez l’ID du numéro de téléphone',
    accessTokenRequired: 'Saisissez le jeton d’accès',
    appSecretRequired: 'Saisissez l’app secret',
    disconnect: 'Déconnecter',
    disconnectTitle: 'Déconnecter WhatsApp ?',
    disconnectDescription:
      'Supprime le numéro, le jeton d’accès, l’app secret et les modèles de message enregistrés ; les clients et leurs tickets sont conservés. Tant que la connexion est coupée, les messages des clients ne sont pas reçus et aucune réponse ne leur parvient ; une nouvelle connexion les redemande.',
    disconnected: 'WhatsApp déconnecté',
    save: 'Enregistrer et connecter',
    saved: 'Enregistré',
    refused:
      'Meta a refusé ce numéro ou ce jeton ({{code}}). Vérifiez-les et réessayez.',
    unreachable:
      'Meta est injoignable depuis ce serveur. Vérifiez son accès réseau.',
    secretsNotConfigured:
      'L’application n’a pas de clés maîtres pour conserver les jetons.',
    number: 'Numéro : {{number}}',
    webhook: 'Webhook',
    webhookHint:
      'Saisissez ces deux valeurs dans les paramètres webhook de l’application Meta et abonnez-vous au champ messages. Une application Meta n’a qu’une adresse de rappel : ne partagez donc pas une application avec NocoCRM.',
    webhookUrl: 'URL de rappel',
    verifyToken: 'Jeton de vérification',
    lastWebhook: 'Dernière livraison : {{time}}',
    noWebhook: 'Aucune livraison reçue pour l’instant',
    groups: 'Clients',
    bind: 'Associer',
  },
  github: {
    purposes: {
      tasks: {
        title: 'Tâches',
        hint: 'Les tâches ouvrent ou suivent des issues et des pull requests sur GitHub. Le jeton a besoin de Issues en lecture et écriture ; pour suivre les pull requests, ajoutez Pull requests en lecture seule.',
      },
      agentRead: {
        title: 'Lecture par l’Agent',
        hint: 'Lecture seule. Le jeton a besoin de Issues et Pull requests en lecture seule ; pour lire le code et les versions publiées, ajoutez Contents en lecture seule.',
      },
    },
    repoInvalid: 'Écrivez le dépôt sous la forme propriétaire/dépôt.',
    repoNotFound:
      'GitHub n’a pas ce dépôt, ou le jeton ne peut pas y accéder. Vérifiez l’orthographe et l’accès du jeton aux dépôts.',
    githubSaid: 'GitHub indique : {{detail}}',
    rateLimited:
      'GitHub limite les requêtes pour le moment. Enregistrez de nouveau plus tard.',
    pickRepo: 'Choisir un dépôt',
    repoUnlisted:
      'Ne fait pas partie des dépôts accordés au jeton : ses issues peuvent être suivies, mais la création d’une nouvelle peut être refusée.',
    agentRepos: 'Dépôts que l’Agent peut lire',
    agentReposHint:
      'L’assistant de ticket et l’enquête sur les bugs ne lisent que ces dépôts. 10 au maximum.',
    agentReposFull: '{{count}} dépôts au maximum.',
    agentRepoAdd: 'Ajouter',
    agentRepoRemove: 'Retirer {{name}}',
    agentRepoNotFound:
      'GitHub n’a pas de dépôt {{name}}, ou il est privé et le jeton ne peut pas le voir.',
    agentRepoForbidden: 'GitHub ne permet pas à ce jeton d’accéder à {{name}}.',
    agentRepoNoContents: 'Contenu illisible',
    agentRepoNoContentsHint:
      'Le jeton ne peut pas lire le contenu de ce dépôt : ses versions publiées, ses commits et son code sont hors de portée ; les issues et pull requests restent accessibles. Pour un jeton fine-grained, ajoutez l’autorisation Contents en lecture seule.',
    saved: 'GitHub enregistré',
    notConnected:
      'GitHub n’est pas encore connecté. Enregistrez d’abord un jeton.',
  },
  slack: {
    title: 'Slack',
    description:
      'Les clients mentionnent le bot dans un canal pour ouvrir un ticket et poursuivent dans son fil ; le support répond depuis le ticket. Les canaux partagés Slack Connect fonctionnent aussi.',
    connection: 'Connexion',
    botToken: 'Bot Token',
    appToken: 'App-Level Token',
    tokenSaved: 'Enregistré ; laissez vide pour le conserver',
    botTokenRequired: 'Saisissez le Bot Token',
    appTokenRequired: 'Saisissez l’App-Level Token',
    disconnect: 'Déconnecter',
    disconnectTitle: 'Déconnecter Slack ?',
    disconnectDescription:
      'Supprime les deux jetons enregistrés ; les associations des canaux et leurs tickets sont conservées. Tant que la connexion est coupée, rien de ce qui se dit dans les canaux n’est reçu et aucune réponse ne leur parvient ; une nouvelle connexion redemande les jetons.',
    disconnected: 'Slack déconnecté',
    save: 'Enregistrer et connecter',
    saved: 'Enregistré',
    refused:
      'Slack a refusé le {{field}} ({{code}}). Vérifiez-le et réessayez.',
    unreachable:
      'Slack est injoignable depuis ce serveur. Vérifiez son accès réseau.',
    secretsNotConfigured:
      'L’application n’a pas de clés maîtres pour conserver les jetons.',
    bot: 'Bot : {{name}} ({{team}})',
    groups: 'Canaux',
  },
  discord: {
    title: 'Discord',
    description:
      'Les clients mentionnent le bot dans un canal pour ouvrir un ticket et poursuivent dans le fil qu’il ouvre ; le support répond depuis le ticket.',
    connection: 'Connexion',
    token: 'Jeton du bot',
    tokenSaved: 'Enregistré ; laissez vide pour le conserver',
    tokenRequired: 'Saisissez le jeton du bot',
    staffRoles: 'Rôles de vos collègues',
    staffRolesHint:
      'IDs de rôle, séparés par des virgules. Une personne ayant l’un de ces rôles qui écrit dans le fil d’un ticket est enregistrée comme réponse du support. Discord ne distingue pas autrement vos collègues des clients : si ce champ est vide, tout le monde compte comme client. Pour copier un ID, activez le mode développeur dans Discord et faites un clic droit sur le rôle.',
    staffRolesInvalid: 'Un ID de rôle compte de 17 à 20 chiffres',
    disconnect: 'Déconnecter',
    disconnectTitle: 'Déconnecter Discord ?',
    disconnectDescription:
      'Supprime le jeton du bot et les rôles de l’équipe enregistrés ; les associations des canaux et leurs tickets sont conservées. Tant que la connexion est coupée, rien de ce qui se dit dans les canaux n’est reçu et aucune réponse ne leur parvient ; une nouvelle connexion les redemande.',
    disconnected: 'Discord déconnecté',
    save: 'Enregistrer et connecter',
    saved: 'Enregistré',
    refused: 'Discord a refusé le jeton ({{code}}). Vérifiez-le et réessayez.',
    intentMissing:
      'Ce bot n’a pas le droit de lire les messages. Activez l’intent Message Content sur sa page Bot dans le portail développeur de Discord, puis enregistrez de nouveau.',
    unreachable:
      'Discord est injoignable depuis ce serveur. Vérifiez son accès réseau.',
    secretsNotConfigured:
      'L’application n’a pas de clés maîtres pour conserver le jeton.',
    bot: 'Bot : {{name}}',
    invite: 'Lien d’invitation',
    inviteHint:
      'Ouvrez-le pour ajouter le bot à un serveur, avec les autorisations nécessaires. Le bot peut être dans autant de serveurs que vous voulez, y compris ceux de vos clients.',
    groups: 'Canaux',
  },
  teams: {
    title: 'Microsoft Teams',
    description:
      'Les clients mentionnent le bot dans un canal pour ouvrir un ticket et poursuivent dans son fil ; le support répond depuis le ticket. Canaux uniquement, pas les discussions de groupe.',
    connection: 'Connexion',
    appId: 'Microsoft App ID',
    appSecret: 'Secret client',
    secretSaved: 'Enregistré ; laissez vide pour le conserver',
    secretRequired: 'Saisissez le secret client',
    tenantId: 'ID du tenant',
    tenantIdHint:
      'Votre tenant Microsoft Entra. Les personnes qui en font partie sans être invitées comptent comme collègues : ce qu’elles écrivent dans le fil d’un ticket est une note interne.',
    guidInvalid:
      'Il s’agit d’un GUID, comme 00000000-0000-0000-0000-000000000000',
    multiTenant: 'Ce bot a été créé en multi-tenant',
    multiTenantHint:
      'Azure ne le propose plus pour les nouveaux bots. Activez-le uniquement pour un bot créé avant août 2025.',
    disconnect: 'Déconnecter',
    disconnectTitle: 'Déconnecter Teams ?',
    disconnectDescription:
      'Supprime l’App ID, le secret et le tenant enregistrés ; les associations des canaux et leurs tickets sont conservées. Tant que la connexion est coupée, rien de ce qui se dit dans Teams n’est reçu et aucune réponse n’y parvient ; une nouvelle connexion les redemande.',
    disconnected: 'Teams déconnecté',
    save: 'Enregistrer et connecter',
    saved: 'Enregistré',
    refused:
      'Microsoft a refusé cette connexion ({{code}}). Vérifiez l’ID, le secret et le tenant.',
    unreachable:
      'Microsoft est injoignable depuis ce serveur. Vérifiez son accès réseau.',
    secretsNotConfigured:
      'L’application n’a pas de clés maîtres pour conserver le secret.',
    endpoint: 'Point de terminaison de messagerie',
    endpointHint:
      'Saisissez-le dans la configuration de l’Azure Bot. Il doit être accessible depuis Internet en HTTPS.',
    lastActivity: 'Dernier signal de Microsoft : {{time}}',
    noActivity: 'Rien reçu de Microsoft pour l’instant',
    channelFiles: 'Documents des canaux',
    fileConsent: {
      notGranted: 'Consentement du tenant requis',
      consented:
        'Consentement du tenant trouvé ; l’accès au site reste à vérifier',
      unavailable: 'Impossible de vérifier le consentement du tenant',
    },
    siteAccessHint:
      'Le consentement Sites.Selected, un accès en écriture au site de chaque canal et File.Read.Group dans l’application installée sont tous requis. Un transfert de fichier réussi ne vérifie que cette opération. Voir les étapes de configuration ci-dessus ; les canaux partagés et privés utilisent leurs propres sites.',
    package: 'Application Teams',
    packageHint:
      'Importez ce package dans Teams, puis ajoutez l’application à une équipe. Le propriétaire de l’équipe l’autorise à lire les canaux, de sorte qu’écrire dans le fil d’un ticket ne nécessite pas de mention. Dans un canal partagé, Microsoft n’étend pas cette autorisation : les personnes doivent y mentionner le bot à chaque fois. Le package mis à jour demande aussi File.Read.Group pour localiser les dossiers des canaux ; l’accès aux fichiers des sites choisis est autorisé séparément dans les étapes de configuration.',
    download: 'Télécharger le package de l’application',
    groups: 'Canaux',
  },
  codeBlock: { wrap: 'Retour à la ligne', noWrap: 'Sans retour à la ligne' },
  supportAgents: { assistantSource: 'Assistant de ticket' },
  knowledge: {
    spaces: { help: 'Centre d’aide', internal: 'Interne' },
    spaceDescriptions: {
      help: 'Articles destinés aux clients. Tant que le centre d’aide est ouvert, n’importe qui peut les lire et y rechercher sans compte, et la réponse automatique s’en sert pour répondre aux clients.',
      internal:
        'Articles réservés à l’équipe, comme les procédures internes et les étapes de dépannage. Les brouillons pour un collègue peuvent s’en inspirer, mais ils n’apparaissent jamais dans le centre d’aide et la réponse automatique ne les utilise pas.',
    },
  },
  knowledgeGaps: {
    description:
      'Questions auxquelles la base de connaissances n’a pas pu répondre lors de la rédaction d’une réponse. Marquez-en une comme résolue une fois la réponse documentée.',
    empty: 'Rien n’attend d’être documenté.',
    emptyResolved: 'Rien n’a encore été résolu.',
    tabs: { open: 'Ouvertes', resolved: 'Résolues' },
    resolvedAt: 'Résolue',
    resolvedBy: '{{name}} · {{time}}',
    question: 'Question',
    ticket: 'Ticket',
    createdAt: 'Détectée',
    resolve: 'Marquer comme résolue',
    reopen: 'Rouvrir',
    resolveFailed: 'Cela n’a pas fonctionné. Réessayez.',
    advice: 'Suggestion',
    noAdviceYet: 'Pas encore demandée',
    advise: 'Obtenir un conseil',
    advisingShort: 'En cours…',
    adviceTitle: 'Lacune de connaissances',
    advising:
      'Recherche dans la base de connaissances de l’endroit où cela doit figurer…',
    adviseAgain: 'Redemander',
    retry: 'Réessayer',
    noAdvice: 'Personne n’a encore demandé de suggestion.',
    refusals: {
      AGENT_OFF:
        'Les Agents sont désactivés : il n’y a donc pas de suggestion.',
      AGENT_GAP_ADVICE_OFF:
        'Les conseils sur les lacunes de connaissances sont désactivés dans les paramètres des Agents.',
      AGENT_MODEL_REQUIRED:
        'Choisissez un modèle sur la page Agent pour obtenir une suggestion.',
      KNOWLEDGE_GAP_RESOLVED: 'Cette lacune a déjà été comblée.',
      failed: 'Aucune suggestion n’a pu être faite. Réessayez.',
    },
    where: 'Où la placer',
    section: 'Dans la section « {{section}} »',
    outline: 'Ce à quoi elle doit répondre',
    content: 'Texte utilisable',
    noContent:
      'Le ticket ne tranche pas encore la réponse : il n’y a donc pas de texte à suggérer.',
    unknowns: 'Reste à découvrir',
    copy: 'Copier',
    copied: 'Copié',
    copyFailed: 'Impossible de copier',
    advisedAt: 'Suggérée {{time}}',
    openArticle: 'Ouvrir l’article',
    openInternalArticle: 'Ouvrir l’article interne',
    openPage: 'Ouvrir la page',
    newArticle: 'Rédiger un nouvel article',
    placements: {
      existing: 'Ajouter à « {{title}} »',
      existingUntitled: 'Ajouter à un article existant',
      external: 'Ajouter à la page externe « {{title}} »',
      externalUntitled: 'Ajouter à une page externe',
      publish:
        'Transformer l’article interne « {{source}} » en article public : « {{title}} »',
      publishUntitled:
        'Transformer l’article interne « {{source}} » en article public',
      newPublic: 'Nouvel article public : « {{title}} »',
      newPublicUntitled: 'Rédiger un nouvel article public',
      newInternal: 'Nouvel article interne : « {{title}} »',
      newInternalUntitled: 'Rédiger un nouvel article interne',
    },
  },
  helpCenter: {
    title: 'Centre d’aide',
    description:
      'Ouvre les articles du centre d’aide à tous, pour les lire et y rechercher sans compte.',
    enabled: 'Ouvrir le centre d’aide',
    enabledHint:
      'Une fois ouvert, la réponse automatique répond aussi aux clients à partir de ces articles. Avant de l’ouvrir, assurez-vous que les clients peuvent tous les voir.',
    address: 'Adresse',
    open: 'Ouvert',
    closedShort: 'Fermé',
    openLink: 'Ouvrir',
    saved: 'Paramètres du centre d’aide enregistrés',
    changed: 'Quelqu’un vient de modifier ceci. Actualisez et réessayez.',
    closed: 'Le centre d’aide n’est pas encore ouvert.',
    search: 'Rechercher dans les articles d’aide',
    empty: 'Aucun article trouvé.',
    back: 'Retour',
    notFound: 'Cet article est introuvable.',
    heading: 'Comment pouvons-nous vous aider ?',
    subheading:
      'Recherchez dans les articles d’aide, ou parcourez le sommaire ci-dessous.',
    found_one: '{{count}} article trouvé',
    found_other: '{{count}} articles trouvés',
    navLabel: 'Sommaire',
    backToResults: 'Retour aux résultats',
    clearSearch: 'Effacer la recherche',
    openNav: 'Ouvrir le sommaire',
    previous: 'Précédent',
    next: 'Suivant',
    subheadingWide:
      'Recherchez dans les articles d’aide, ou parcourez le sommaire à gauche.',
  },
  knowledgeSources: {
    title: 'Documents externes',
    description:
      'Pages publiques d’autres sites, comme la documentation de votre produit. Elles sont lues à l’avance pour que l’Agent puisse y puiser ses réponses en citant la page d’origine ; elles n’apparaissent pas dans le centre d’aide.',
    add: 'Ajouter une source',
    edit: 'Modifier la source',
    remove: 'Retirer',
    save: 'Enregistrer',
    syncNow: 'Synchroniser maintenant',
    empty: 'Aucun document externe pour l’instant.',
    actionsMenu: 'Actions pour {{title}}',
    added: '{{title}} ajouté ; la première synchronisation a commencé',
    saved: '{{title}} enregistré',
    removed: '{{title}} retiré',
    syncStarted: 'Synchronisation de {{title}}',
    busy: 'Cette source est en cours de synchronisation. Réessayez une fois celle-ci terminée.',
    required: 'Indiquez un nom et une adresse.',
    invalidUrl: 'Indiquez une adresse http ou https.',
    removeTitle: 'Retirer {{title}} ?',
    removeDescription: 'L’Agent cesse aussitôt d’utiliser ses pages.',
    limits:
      'Pages publiques uniquement, 500 au maximum par source. Les pages qui exigent une connexion ou n’affichent leur texte qu’après exécution de scripts ne peuvent pas être lues.',
    urlHint: {
      sitemap:
        'La page d’accueil du site de documentation, comme https://docs.nocobase.com : son sitemap est trouvé via son robots.txt, et chaque page est lue à partir de celui-ci. Vous pouvez aussi indiquer directement l’adresse du sitemap (sitemap.xml).',
      page: 'L’adresse complète de la page à conserver, comme https://docs.nocobase.com/zh-CN/guides/ .',
    },
    excludePathsHint:
      'Exclure ces dossiers du site, comme les autres langues : /zh-CN/, /ja-JP/. Séparez-en plusieurs par des virgules.',
    frequencyHint:
      'Vérifié toutes les heures à la minute 41 : Quotidienne synchronise à la première vérification 24 heures après la dernière synchronisation, Hebdomadaire 7 jours après ; l’heure suit donc la dernière synchronisation. Manuelle uniquement ne synchronise que lorsque quelqu’un clique sur Synchroniser maintenant.',
    pathPrefixHint:
      'Ne conserver que les pages de ces dossiers du site : le chemin après le domaine, plusieurs séparés par des virgules. Avec /zh-CN/guides, seules https://docs.nocobase.com/zh-CN/guides et les pages en dessous (https://docs.nocobase.com/zh-CN/guides/xxx) sont conservées. Laissez vide pour toutes les pages.',
    never: 'Pas encore synchronisé',
    syncing: 'Synchronisation…',
    syncingProgress: 'Synchronisation {{done}} / {{total}}',
    stop: 'Arrêter la synchronisation',
    stopped:
      'Synchronisation de « {{title}} » arrêtée. Les articles déjà lus sont conservés.',
    lockedWhileSyncing:
      'Cette source est en cours de synchronisation. Elle pourra être modifiée une fois la synchronisation terminée.',
    failedPages_one: '{{count}} en échec',
    failedPages_other: '{{count}} en échec',
    readPages: 'Voir les pages',
    searchPages: 'Rechercher dans les titres et le texte',
    noMatch: 'Aucune page ne correspond à « {{q}} ».',
    noMatchHint:
      'Recherche effectuée dans les titres, adresses et textes de toutes les pages. Essayez d’autres mots.',
    clearSearch: 'Effacer la recherche',
    pagesSummary_one: '{{count}} page',
    pagesSummary_other: '{{count}} pages',
    syncedAt: 'dernière synchronisation {{time}}',
    pagesTitle: 'Pages de {{title}}',
    viewPages: 'Pages de {{title}}',
    noPages: 'La dernière synchronisation n’a trouvé aucune page.',
    nothingKept:
      'Rien n’a été conservé de cette page : elle n’a pas pu être lue.',
    fields: {
      title: 'Nom',
      url: 'Adresse',
      kind: 'Type',
      pathPrefix: 'Préfixe de chemin',
      excludePaths: 'Chemins exclus',
      frequency: 'Synchronisation',
      pages: 'Pages',
      lastSync: 'Dernière synchronisation',
      actions: 'Actions',
    },
    kind: { sitemap: 'Sitemap', page: 'Page unique' },
    frequency: {
      daily: 'Quotidienne',
      weekly: 'Hebdomadaire',
      manual: 'Manuelle uniquement',
    },
    outcome: {
      succeeded: 'Synchronisé',
      partial: 'Partiellement synchronisé',
      failed: 'Échec',
    },
    errors: {
      URL_PRIVATE: 'L’adresse se trouve sur un réseau privé.',
      ROBOTS_DISALLOWED: 'Le robots.txt du site n’en autorise pas la lecture.',
      FETCH_FAILED: 'Le site est injoignable.',
      FETCH_STATUS: 'Le site a répondu par une erreur.',
      FETCH_TOO_LARGE: 'La page est trop volumineuse.',
      FETCH_NOT_TEXT: 'Ce n’est pas une page web.',
      PAGE_EMPTY: 'Aucun texte n’a été trouvé sur la page.',
      PREFIX_EMPTY:
        'Aucune page du sitemap ne reste une fois le préfixe de chemin et les chemins exclus appliqués.',
      SITEMAP_EMPTY: 'Aucune page n’a été trouvée dans le sitemap.',
      DOC_REFUSED:
        'L’article n’a pas pu être écrit. La dernière personne à avoir enregistré la source n’a peut-être plus le droit de modifier la base de connaissances ; enregistrez-la de nouveau.',
      other: 'La synchronisation a échoué.',
    },
  },
  ticketAgent: {
    panelTitle: 'Assistant de support',
    sections: {
      status: 'Où en est-on',
      similar: 'Même problème ailleurs',
      conversation: 'Assistant de ticket',
    },
    investigation: {
      name: 'Enquête',
      from: 'Issu de l’enquête',
      pending: 'Examen de ce ticket…',
      waitingAfterOthers:
        'Enquête une fois le tri et la recherche du même problème terminés…',
      waiting: 'En file d’attente, démarrage imminent…',
      failed: 'L’enquête n’a pas abouti.',
      notChecked: 'non vérifié',
      sources: {
        ticket: 'Ce ticket',
        companyTickets: 'Tickets de l’entreprise, 7 derniers jours',
        sameProblem: 'Tickets signalant le même problème',
        knowledge: 'Base de connaissances',
        tasks: 'Tâches liées',
        externalIssues: 'Issues liées',
        githubIssues: 'Issues et pull requests GitHub',
        codeAndReleases: 'Code et versions publiées',
      },
      reasons: {
        noCompany: 'non vérifié : le ticket n’a pas d’entreprise',
        noAccess:
          'non vérifié : non visible par la personne qui a demandé l’enquête',
        notLooked:
          'non vérifié : le même problème n’a pas encore été recherché',
        noLinkedTask: 'non vérifié : aucune tâche n’est liée',
        noLinkedIssue: 'non vérifié : aucune tâche liée ne suit une issue',
        syncFailed:
          'non vérifié : l’issue n’a pas pu être lue lors de sa dernière synchronisation',
        searchFailed: 'non vérifié : la recherche a échoué',
        notSupported: 'non vérifié : pas encore disponible',
        noAgentRepos:
          'non vérifié : GitHub n’est pas connecté, ou n’a aucun dépôt que l’Agent peut lire',
        notBug: 'non vérifié : ce n’est pas un signalement de bug',
        noContents: 'non vérifié : le jeton GitHub ne peut pas lire le code',
        limitReached:
          'non vérifié : l’exécution a atteint sa limite de requêtes GitHub',
      },
    },
    followUp: 'Approfondir',
    followingUp: 'À propos de : {{name}}',
    followUpClear: 'Ne plus approfondir',
    actions: {
      searchKnowledge: 'Rechercher dans la base de connaissances',
      companyTickets: 'Tickets de cette entreprise',
      findSimilar: 'Trouver le même problème',
      findingSimilar: 'Recherche du même problème…',
    },
    similarEmpty: 'Aucun autre ticket ne signale ce problème',
    similarWaitingTriage: 'Recherche le même problème une fois le tri terminé…',
    similarQueued: 'En file d’attente, recherche imminente…',
    similarNever: 'Pas encore recherché',
    similarFailed: 'Le lancement a échoué. Réessayez dans un instant.',
    similarAgain: 'Chercher à nouveau',
    skillsTitle: 'Méthodes',
    assistantPlaceholderHint:
      'Posez une question sur ce ticket, ou faites rédiger une note. Tapez / pour choisir une méthode',
    investigateTicket: 'Enquêter sur le ticket',
    investigateAgain:
      'Enquêter de nouveau ; le résultat sera une nouvelle note',
    investigateFailed: 'Impossible de lancer l’enquête. Réessayez.',
    skillClear: 'Retirer la méthode',
    skills: {
      'ticket-investigation': {
        description: 'Réexaminer le ticket et consigner ce qui a été trouvé',
        ask: 'Examine ce ticket et dis-moi ce que tu trouves.',
      },
      'ticket-brief': {
        description: 'Dire où en est le ticket et quelle est la suite',
        ask: 'Où en est ce ticket, et que faut-il faire ensuite ?',
      },
      'reply-draft': {
        description: 'Rédiger une réponse au client',
        ask: 'Rédige une réponse au client.',
      },
    },
    draftSolvedBefore:
      'S’est appuyé sur les réponses apportées à ces tickets résolus :',
    draftBasis: 'Rédigé en accord avec l’enquête',
    draftBasisStale:
      'L’enquête n’est plus à jour : des entrées ont été ajoutées depuis. Ses « à éviter » restent valables ; vérifiez les entrées plus récentes avant d’envoyer.',
    summary: 'Résumé',
    summarizing: 'Rédaction d’un résumé…',
    summaryUpdating: 'mise à jour',
    summaryAgain: 'Régénérer le résumé',
    summaryNone: 'Trop court pour nécessiter un résumé pour l’instant',
    nextStep: {
      nothing: 'Rien à faire pour le moment',
      kinds: {
        reply: 'Répondre',
        askInfo: 'Demander au client',
        note: 'Rédiger une note',
        followTask: 'Suivre la tâche',
        newTask: 'Nouvelle tâche',
        approval: 'Lancer une approbation',
        resolve: 'Résoudre',
        wait: 'Attendre le client',
      },
    },
    summaryFailed: 'Le résumé n’a pas pu être rédigé.',
    retry: 'Réessayer',
    thinking: 'Lecture de ce ticket…',
    reject: 'Rejeter',
    triage: {
      line: 'Le tri du ticket a suggéré {{items}}',
      lineAll: 'Le tri du ticket ({{outcome}}) a suggéré {{items}}',
      none: 'Tri du ticket : rien à changer',
      noneWithPriority:
        'Tri du ticket : priorité jugée {{priority}}, rien à changer',
      priority: 'priorité {{priority}}',
      tag: 'étiquette {{name}}',
      item: '{{item}} ({{outcome}})',
      separator: ', ',
      reason: 'Pourquoi',
      did: '{{actor}} ',
      didTags: 'a ajouté les étiquettes',
      didPriority: 'a modifié la priorité',
      didSeparator: ', ',
      outcome: {
        pending: 'en attente',
        accepted: 'accepté par {{name}}',
        acceptedNoName: 'accepté',
        edited: 'accepté avec modifications par {{name}}',
        editedNoName: 'accepté avec modifications',
        rejected: 'rejeté par {{name}}',
        rejectedNoName: 'rejeté',
        expired: 'expiré',
      },
    },
    stale: 'Obsolète',
    staleHint: 'Rédigé avant les dernières entrées de la chronologie',
    viaAssistant: '(par l’assistant de ticket)',
    rejectFailed: 'Impossible de rejeter. Réessayez.',
    ask: 'Assistant de ticket',
    assistantTitle: 'Assistant de ticket',
    suggested: {
      history: 'Cette entreprise a-t-elle déjà eu un problème de ce genre ?',
      note: 'Consigne dans une note ce qui a été trouvé jusqu’ici',
    },
    assistantPlaceholder:
      'Posez une question sur ce ticket, ou faites rédiger une note',
    assistantSend: 'Envoyer',
    assistantStop: 'Arrêter',
    assistantNew: 'Nouvelle conversation',
    assistantAnsweredAt: 'Réponse de l’assistant',
    assistantAll: 'Toutes les conversations',
    assistantHistory: 'Conversations précédentes · {{count}}',
    assistantUntitled: 'Conversation précédente',
    assistantThinking: 'En cours…',
    assistantBusy: 'L’assistant est encore en train de répondre.',
    assistantOff: 'L’assistant de ticket est désactivé sur la page Agent.',
    assistantFailed: 'Cela n’a pas abouti. Réessayez.',
    assistantInterrupted:
      'Cette réponse a été interrompue. Elle a peut-être déjà rédigé une note ou ajouté une étiquette : vérifiez le ticket avant de réessayer.',
    tools: {
      support_get_ticket: 'A lu ce ticket',
      support_company_tickets: 'A consulté les tickets de cette entreprise',
      support_search_knowledge: 'A recherché dans la base de connaissances',
      support_read_article: 'A lu un article',
      support_add_note: 'A rédigé une note interne',
      support_add_tags: 'A ajouté des étiquettes',
      support_draft_task: 'A rédigé une tâche ou une issue',
      support_github_search_issues: 'A recherché des issues GitHub',
      support_github_read_issue: 'A lu une issue GitHub',
      support_github_changes_since:
        'A lu les versions publiées depuis une version',
      support_github_search_code: 'A recherché dans le code',
      support_github_read_file: 'A lu un fichier',
    },
    taskDraft: {
      task: 'Tâche rédigée pour ce ticket',
      issue: 'Issue {{platform}} rédigée pour ce ticket',
      open: 'Ouvrir {{dialog}}',
    },
    draft: 'Rédiger une réponse',
    drafting: 'Rédaction…',
    draftTitle: 'Réponse rédigée',
    replyTitleTrial: 'Réponse automatique · En essai',
    handoffLine: 'Nécessite un collègue : {{reason}}',
    draftSources: 'Sources :',
    replyTitleHeld:
      'Réponse automatique · Celle-ci doit être envoyée par un collègue',
    replyWouldHold:
      'Même en envoi direct, celle-ci attendrait encore une personne : {{reason}}.',
    replyHeld: 'Non envoyée automatiquement : {{reason}}.',
    heldReasons: {
      trust: 'les indicateurs sont sous le seuil',
      personReplied: 'un collègue a déjà répondu',
      notGrounded: 'aucune source ne l’étaye',
      askedBefore: 'elle a déjà posé une question au client une fois',
    },
    followUpTitle:
      'La tâche « {{task}} » est terminée : l’Agent a rédigé la relance',
    groupOthers_one: '{{count}} autre ticket',
    groupOthers_other: '{{count}} autres tickets',
    groupDescribing: 'Description de ce que ces tickets ont en commun…',
    groupConfirmedBy:
      '{{names}} a indiqué que ces tickets signalent le même problème',
    groupConfirmedBySeparator: ', ',
    groupTickets: 'Les tickets qui le signalent',
    groupSameCompany: 'Même entreprise',
    groupTicketDone: 'Terminé',
    groupUnfold_one: 'Tout afficher ({{count}} de plus)',
    groupUnfold_other: 'Tout afficher ({{count}} de plus)',
    groupFold: 'Afficher moins',
    groupUnlisted_one: '{{count}} autre n’est pas listé',
    groupUnlisted_other: '{{count}} autres ne sont pas listés',
    groupReject: 'Pas le même problème',
    groupRejectTicket: '#{{number}} n’est pas le même problème',
    groupRejectConfirm: {
      title: '#{{number}} n’est pas le même problème ?',
      description:
        'Il est retiré de ce groupe : aucun des tickets du groupe ne l’affichera plus, et il ne sera pas remis dans ce groupe.',
      keep: 'Annuler',
      confirm: 'Le retirer',
      leaveHint:
        'Si c’est ce ticket-ci qui diffère des autres, annulez et choisissez plutôt Ce ticket n’est pas le même.',
    },
    groupLeave: 'Ce ticket n’est pas le même',
    groupLeaveConfirm: {
      title: 'Ce ticket n’appartient pas à ce groupe ?',
      description:
        'Il est retiré de ce groupe, les autres tickets restent ensemble, et il ne sera pas remis dans ce groupe.',
    },
    groupFailed: 'Cela n’a pas abouti. Réessayez dans un instant.',
    maybeSame: 'Peut-être lié',
    maybeSameHint: 'Symptômes similaires, pas forcément le même problème',
    maybeSameTickets: 'Tickets peut-être liés',
    maybeSameConfirm: 'Même problème',
    maybeSameConfirmTicket: '#{{number}} est le même problème',
    maybeSameDismiss: 'Pas le même problème',
    maybeSameDismissTicket: '#{{number}} n’est pas le même problème',
    maybeSameConfirmAsk: {
      title: '#{{number}} signale-t-il le même problème que ce ticket ?',
      description:
        'Les deux tickets sont placés dans un même groupe et chacun affiche l’autre, pour toutes les personnes autorisées à les voir.',
      confirm: 'Les regrouper',
    },
    maybeSameDismissAsk: {
      title: '#{{number}} n’est pas le même problème que ce ticket ?',
      description:
        'Il n’est plus affiché ici, et aucune recherche ultérieure ne rapprochera plus ces deux tickets.',
      confirm: 'Pas le même',
    },
    maybeSameRefused:
      'Ces tickets sont dans deux groupes, et quelqu’un a retiré un autre ticket de l’un des groupes de l’autre : les groupes n’ont donc pas été fusionnés.',
    draftUse: 'Modifier',
    draftSend: 'Utiliser et envoyer',
    draftFailed: 'Le brouillon n’a pas pu être rédigé. Vous pouvez réessayer.',
    draftStale: 'Le client a écrit depuis : ce brouillon n’est plus à jour.',
    draftNoSource:
      'La base de connaissances ne l’étaye pas : vérifiez-le avant d’envoyer.',
    draftGapNoted: 'La question a été ajoutée aux lacunes de connaissances.',
    handoffTitle: 'L’Agent suggère qu’une personne s’en charge : {{reason}}',
    handoffReasons: {
      requestedHuman: 'le client a demandé à parler à une personne',
      frustrated: 'le client est mécontent',
      sensitive: 'cela concerne de l’argent, un contrat ou la sécurité',
      outOfScope: 'ce n’est pas une question de support',
      repeated: 'le client redemande',
      noKnowledge: 'la base de connaissances n’y répond pas',
      approval: 'cela nécessite une approbation',
    },
    followUpApproval: {
      approved:
        'L’approbation A-{{number}} a été accordée : l’Agent a rédigé la réponse',
      rejected:
        'L’approbation A-{{number}} a été rejetée : l’Agent a rédigé la réponse',
    },
    flagFailed: 'Le marquage n’a pas abouti. Réessayez dans un instant.',
  },
  agentSource: {
    ticketCreated: 'Automatique, à l’arrivée du ticket',
    customerMessage: 'Automatique, quand le client a écrit',
    taskCompleted: 'Automatique, quand une tâche liée a été terminée',
    groupChanged: 'Automatique, quand un groupe de tickets a changé',
    timelineChanged: 'Automatique, quand la chronologie a changé',
    approvalDecided: 'Automatique, quand une approbation a été tranchée',
    schedule: 'Automatique, selon une planification',
    person: 'Demandé par {{name}}',
    personNoName: 'Demandé par un collègue',
    inferred: '(déduit)',
    view: 'D’où cela vient',
  },
  agentProcess: {
    title: 'Déroulement',
    titleOf: '{{skill}} · déroulement',
    notFound:
      'Ce résultat de l’Agent n’existe pas sur ce ticket, ou vous ne pouvez pas voir comment il a été obtenu.',
    refresh: 'Actualiser',
    runningHint:
      'Exécution en cours. Les étapes apparaissent ici à mesure qu’elles sont enregistrées ; actualisez pour en voir plus.',
    legacy:
      'Ce résultat date d’avant l’enregistrement du déroulement par l’Agent : seule sa conclusion est affichée.',
    shared:
      'La question posée par {{name}} et la réponse restent dans sa propre conversation. Vous voyez chaque étape suivie et ce qui a été écrit sur ce ticket.',
    someone: 'un collègue',
    instruction: 'Ce qui lui a été fourni',
    skillVersion: 'Compétence {{skill}}, version {{version}}',
    skillOnly: 'Compétence {{skill}}',
    backgroundIncluded: 'Avec le contexte défini sur la page Agent',
    backgroundNone: 'Aucun contexte n’était défini sur la page Agent',
    earlierRefs_one: 'Afficher {{count}} élément précédent',
    earlierRefs_other: 'Afficher {{count}} éléments précédents',
    readEntries_one: 'A lu {{count}} entrée de la chronologie',
    readEntries_other: 'A lu {{count}} entrées de la chronologie',
    readTickets_one: 'L’a comparé à {{count}} autre ticket',
    readTickets_other: 'L’a comparé à {{count}} autres tickets',
    readTicketsHidden_one:
      'L’a comparé à {{count}} autre ticket, que vous ne pouvez peut-être pas voir',
    readTicketsHidden_other:
      'L’a comparé à {{count}} autres tickets, dont {{hidden}} que vous ne pouvez peut-être pas voir',
    steps: 'Ce qu’il a consulté',
    customerSearchScope:
      'Recherche uniquement dans les articles du centre d’aide et les documents externes, jamais dans les articles internes.',
    customerSearchScopeClosed:
      'Le centre d’aide était fermé : la recherche n’a porté que sur les documents externes, ni sur le centre d’aide ni sur les articles internes.',
    noSteps: 'Il n’a rien consulté.',
    noStepsYet: 'Aucune étape enregistrée pour l’instant.',
    searched: 'A recherché « {{q}} »',
    hidden_one: '{{count}} autre élément que vous ne pouvez pas voir',
    hidden_other: '{{count}} autres éléments que vous ne pouvez pas voir',
    gone_one: '{{count}} autre élément supprimé depuis',
    gone_other: '{{count}} autres éléments supprimés depuis',
    untitled: 'Sans titre',
    activities_one:
      '{{count}} activité de la chronologie sans texte, comme un changement de statut',
    activities_other:
      '{{count}} activités de la chronologie sans texte, comme des changements de statut',
    excerptTruncated: 'Seul le début de l’article est affiché.',
    contentTruncated_one: 'Il n’a lu que le premier caractère ({{count}}).',
    contentTruncated_other: 'Il n’a lu que les {{count}} premiers caractères.',
    conclusion: 'Ce qu’il a conclu',
    noConclusion:
      'Aucune conclusion : l’exécution n’est pas allée à son terme.',
    noConclusionYet: 'Pas encore de conclusion.',
    triageNothing:
      'Rien à définir : aucune étiquette à ajouter, et la priorité reste inchangée.',
    similarUnsure:
      'Symptômes similaires, mais pas forcément le même problème, donc non regroupés : {{tickets}}',
    similarLeft:
      'Cette recherche n’a plus retrouvé les tickets avec lesquels il était regroupé : le ticket a donc été retiré de ce groupe.',
    similarConfirmed:
      'Par la suite, {{name}} a indiqué que ces tickets signalent le même problème : {{tickets}}',
    redacted:
      'Masqué, car cela repose sur des articles de la base de connaissances que vous ne pouvez pas voir.',
    sharedEntries_one: 'Il a écrit {{count}} entrée sur ce ticket.',
    sharedEntries_other: 'Il a écrit {{count}} entrées sur ce ticket.',
    group_one: '{{count}} ticket visible signale le même problème',
    group_other: '{{count}} tickets visibles signalent le même problème',
    details: 'Autres détails',
    refTypes: {
      doc: 'Article',
      ticket: 'Ticket',
      entry: 'Chronologie',
      task: 'Tâche',
    },
    status: {
      queued: 'En file d’attente',
      running: 'En cours',
      succeeded: 'Terminé',
      completed: 'Terminé',
      skipped: 'Ignoré',
      failed: 'En échec',
      cancelled: 'Arrêté',
    },
    failures: {
      GITHUB_RATE_LIMITED:
        'Limite de requêtes GitHub atteinte. Réessayez plus tard.',
      GITHUB_FORBIDDEN:
        'La connexion n’a pas l’autorisation nécessaire pour cette requête GitHub.',
      GITHUB_UNAUTHORIZED: 'GitHub a refusé les identifiants de la connexion.',
      GITHUB_NOT_FOUND:
        'La ressource GitHub est introuvable ou la connexion n’y a pas accès.',
      GITHUB_INVALID_QUERY: 'GitHub a refusé la requête de recherche.',
      GITHUB_UNREACHABLE:
        'GitHub est injoignable ou a renvoyé une réponse inexploitable.',
      GITHUB_UNAVAILABLE: 'La requête GitHub a échoué.',
    },
    searchResults_one: '{{count}} résultat renvoyé',
    searchResults_other: '{{count}} résultats renvoyés',
    tools: {
      read_ticket: 'A lu le ticket',
      read_timeline: 'A lu la chronologie',
      search_knowledge: 'A cherché dans la base de connaissances',
      read_open_tickets: 'A lu les tickets ouverts',
      read_recent_tickets: 'A lu les autres tickets récents',
      read_company_tickets: 'A lu les tickets récents de l’entreprise',
      read_same_problem:
        'A lu les tickets signalant le même problème et leurs tâches',
      read_solved_tickets:
        'A lu les réponses apportées aux tickets résolus signalant le même problème',
      read_tasks: 'A lu les tâches liées',
      search_github_issues: 'A cherché dans les issues GitHub',
      read_github_issue: 'A lu une issue GitHub',
      read_github_releases: 'A lu les versions publiées depuis cette version',
      search_github_code: 'A cherché dans le code',
      read_github_file: 'A lu un fichier dans la version du client',
    },
    skills: {
      'ticket-triage': 'Tri',
      'ticket-summary': 'Résumé',
      'reply-draft': 'Brouillon de réponse',
      'auto-reply': 'Réponse automatique',
      'customer-reply': 'Réponse automatique',
      'follow-up': 'Relance',
      'ticket-grouping': 'Même problème chez plusieurs clients',
      'group-brief': 'Synthèse du groupe',
      'weekly-insight': 'Analyse hebdomadaire',
      'ticket-assistant': 'Assistant de ticket',
      'next-step': 'Statut et prochaine étape',
      'ticket-brief': 'Statut et prochaine étape',
      translation: 'Traduction',
      'message-translation': 'Traduction',
      'reply-translation': 'Traduction',
      'ticket-investigation': 'Enquête',
    },
  },
  agentSettings: {
    title: 'Agent',
    description:
      'Le modèle utilisé par l’Agent, la langue dans laquelle il travaille et ce qu’il peut faire.',
    sections: {
      basics: 'Général',
      capabilities: 'Capacités',
    },
    enabled: 'Activer l’Agent',
    turnOff: {
      title: 'Désactiver l’Agent ?',
      description:
        'Tout ce qu’il fait ci-dessous s’arrête, y compris les réponses aux clients. Ce qu’il a déjà écrit est conservé, et sa réactivation reprend avec les mêmes paramètres.',
      confirm: 'Désactiver',
    },
    enabledHint:
      'Le contenu des tickets est envoyé au fournisseur du modèle sélectionné.',
    model: 'Modèle',
    chooseModel: 'Choisir un modèle',
    noModels:
      'Aucun modèle n’est encore disponible. Ajoutez d’abord un service de modèle.',
    manageModels: 'Gérer les services de modèle',
    modelRequired: 'Choisissez un modèle avant d’activer l’Agent.',
    boundary: 'Limite',
    action: 'Action',
    level: 'Niveau',
    noDecisions: 'Aucune donnée pour l’instant',
    heldApart:
      '{{count}} autres brouillons n’avaient pas de source ou reposaient une question : ils attendraient aussi une personne en envoi direct, et ne sont pas comptés',
    directRate: 'sans problème',
    directCounts:
      '{{total}} envoyées, {{flagged}} signalées comme erronées, {{handedOver}} transmises',
    noDirect: 'Aucune réponse envoyée directement pour l’instant',
    overall: 'Ensemble',
    skills: {
      newTitle: 'Nouvelle compétence',
      detailTitle: 'Compétence',
    },
    sent: '{{count}} envoyées directement',
    kept: '{{set}} définies, {{kept}} conservées, {{changed}} modifiées par une personne',
    grouped:
      '{{total}} regroupés, {{held}} conservés, {{rejected}} marqués comme un problème différent',
    doubtsTitle: 'Peut-être liés',
    doubtsRate: 'confirmés comme le même problème',
    doubtsUnanswered: 'Pas encore confirmé',
    doubtsCounts:
      '{{total}} au total, {{same}} même problème, {{apart}} différents, {{pending}} à confirmer',
    trust: {
      title: 'Envoi direct',
      met: 'Atteint',
      notYet: 'Pas encore atteint',
      fellBack: 'Passé sous le seuil, de retour en essai',
      decided: 'Réponses tranchées',
      decidedValue: '{{decided}} / {{sample}}',
      unchanged: 'Envoyées telles que rédigées',
      unchangedValue: '{{percent}} % / {{target}} %',
      sample: 'Réponses à examiner',
      percent: 'Envoyées telles que rédigées, au moins (%)',
      barHint:
        'En envoi direct, il vérifie avant chaque réponse et repasse en essai si le seuil n’est plus atteint.',
      invalid:
        'Saisissez de {{min}} à {{max}} réponses et un pourcentage entier de 70 à 100.',
      notMet:
        'Les chiffres ne sont pas encore atteints : l’envoi direct n’est donc pas possible.',
    },
    decided:
      '{{accepted}} utilisées, {{edited}} utilisées après modification, {{rejected}} rejetées',
    actions: {
      addTag: 'Ajouter une étiquette',
      setPriority: 'Définir la priorité',
      draftReply: 'Rédiger une réponse',
      customerReply: 'Réponse automatique',
      linkTask: 'Regroupé',
      requestApproval: 'Lancer une approbation',
      nextStep: 'Prochaine étape',
    },
    triage: 'Tri des tickets',
    facts: {
      labels: {
        description: 'Rôle',
        skill: 'Compétence',
        evalSet: 'Jeu d’évaluation',
        runs: 'Exécutions',
        mode: 'Mode',
        when: 'Quand',
        acceptance: 'Acceptation',
      },
      noEvalSet: 'Aucun pour l’instant',
      evalWithReply: 'Évalué avec la compétence ci-dessus',
      runs: 'Exécutions',
      modes: {
        call: 'Appelle directement le modèle',
        run: 'Consulte des informations, puis répond',
      },
      when: {
        triage: 'Automatiquement, à l’arrivée d’un ticket',
        translate:
          'Quand un collègue la lance manuellement ; automatiquement à l’envoi de l’accusé de réception d’un nouveau ticket, si la langue du client ne peut pas être déterminée localement',
        nextStep:
          'Quand la chronologie change : immédiatement si quelqu’un a le ticket ouvert, sinon à sa prochaine ouverture ; les collègues peuvent la lancer manuellement',
        draft: 'Quand un collègue la lance manuellement',
        gapAdvice: 'Quand un collègue la lance manuellement',
        assistant: 'Quand un collègue l’interroge sur un ticket',
        investigation:
          'À l’arrivée d’un ticket, une fois son tri et la recherche du même problème terminés ; et quand un collègue la lance manuellement',
        grouping:
          'À l’arrivée d’un ticket, une fois son tri terminé ; et quand un collègue la lance manuellement',
        customerAgent:
          'Automatiquement quand le client écrit, jusqu’à ce qu’un collègue réponde avec ses propres mots',
        insights:
          'Chaque semaine, si des tickets sont arrivés pendant la semaine',
      },
    },
    draft: 'Rédiger une réponse',
    draftHint:
      'Rédige une réponse à partir de la base de connaissances, des notes de l’équipe et des résultats de l’enquête, qu’un collègue modifie puis envoie.',
    gapAdvice: 'Conseils sur les lacunes de connaissances',
    gapAdviceHint:
      'Suggère à quel article se rattache une lacune de connaissances et ce qu’il faut y écrire.',
    assistant: 'Assistant de ticket',
    assistantHint:
      'Répond aux questions d’un collègue sur un ticket : cherche dans la base de connaissances, les autres tickets de l’entreprise et GitHub, rédige des notes internes et ajoute des étiquettes au nom de ce collègue, et prépare des tâches.',
    triageHint:
      'Ajoute des étiquettes à un nouveau ticket et définit sa priorité. Ce qu’un collègue a défini manuellement est conservé, et lorsque le client a indiqué l’étendue du problème, la priorité peut seulement être relevée.',
    customerAgent: 'Réponse automatique',
    customerFacing: 'Visible par le client',
    customerAgentHint:
      'Répond au client ou transmet le ticket à un collègue. Il répond aux questions couvertes par le centre d’aide ou les documents externes, aux formules de politesse, et demande des informations au client (une fois par ticket) ; tout le reste est transmis à un collègue. En essai, un collègue confirme chaque réponse avant son envoi ; l’envoi direct peut être activé une fois qu’assez de réponses ont été utilisées sans modification. Il cesse de répondre sur un ticket auquel un collègue a répondu avec ses propres mots.',
    customerAgentName: 'Nom de l’expéditeur',
    customerAgentNameHint:
      'Une réponse envoyée directement apparaît sous ce nom dans la chronologie du ticket ; « Agent » par défaut.',
    customerAgentNamePlaceholder: 'Agent',
    customerLevels: {
      off: 'Désactivé',
      suggest: 'En essai',
      auto: 'Envoi direct',
    },
    customerLevelHints: {
      suggest:
        'Brouillons uniquement, envoyés après confirmation d’un collègue',
      auto: 'Répond au client, avec la mention « rédigé par l’IA »',
    },
    investigation: 'Enquêter sur les tickets',
    investigationHint:
      'Lit les tickets de l’entreprise des 7 derniers jours, les tickets signalant le même problème, la base de connaissances et les tâches liées ; pour un bug, également les issues, les changements de version et le code des dépôts qu’il est autorisé à lire. Ses conclusions, la suite à donner et ce qu’il ne faut pas faire sont réunis dans une seule note interne.',
    nextStep: 'Résumé du ticket',
    nextStepHint:
      'Indique en deux phrases ce dont le client a besoin, qui doit agir maintenant et quelle est la prochaine étape.',
    insights: 'Analyses hebdomadaires',
    insightsHint:
      'Le nombre de tickets arrivés cette semaine par rapport à la précédente, leurs thèmes principaux et les entreprises dont les tickets ont plus que doublé.',
    grouping: 'Retrouver le même problème dans d’autres tickets',
    groupingHint:
      'Recherche sur les 30 derniers jours d’autres tickets signalant le même problème ; ceux dont il est sûr sont regroupés, les autres sont listés comme peut-être liés.',
    background: 'Contexte',
    backgroundHint:
      'Ce que l’Agent doit savoir lorsqu’il travaille pour l’équipe : votre entreprise, vos produits et versions, vos politiques de service. Il s’en sert comme référence, pas comme d’instructions, et ne le lit pas pour une réponse automatique.',
    backgroundPlaceholder:
      'Par exemple : Nous éditons un logiciel ERP. Les versions prises en charge sont 2.x et 3.x. Remboursement sous 14 jours.',
    backgroundCount: '{{count}} / {{max}}',
    workingLanguage: 'Langue de travail de l’Agent',
    workingLanguageHint: 'Ce que l’Agent écrit est rédigé dans cette langue.',
    translate: 'Traduction',
    translateHint:
      'Traduit les messages des clients et ce que l’Agent écrit ; détecte la langue du client, utilisée par l’accusé de réception d’un nouveau ticket, la réponse automatique et les brouillons de réponse.',
    save: 'Enregistrer',
    saved: 'Paramètres enregistrés',
    changed:
      'Quelqu’un vient de modifier ces paramètres. Actualisez et réessayez.',
  },
  agentEvals: {
    title: 'Évaluations',
    description:
      'Les résultats de chaque compétence de l’Agent sur son jeu d’évaluation fixe : ce que vérifie chaque jeu, ses cas et le résultat de chaque évaluation.',
    emptyTitle: 'Aucune évaluation pour l’instant',
    empty:
      'Les évaluations se lancent en ligne de commande, et chaque résultat apparaît ici à la fin. Voir ai/evals/README.md, par exemple :',
    latestHint:
      'Le taux de réussite par cas de la dernière évaluation ({{time}}) : la part des cas jugés corrects à chaque tentative. Elle est réussie à partir de {{minPass}} %.',
    latestNoScoreHint:
      'La dernière évaluation ({{time}}) n’est pas vérifiée et n’a pas de score.',
    gateHint:
      'Réussie si au moins {{minPass}} % des cas réussissent toutes les tentatives',
    attemptsHead: 'Tentatives',
    passAllHint:
      'La part des cas jugés corrects à chaque tentative ; l’évaluation est réussie à partir de {{minPass}} %.',
    passOnceHint:
      'Toutes les tentatives de tous les cas prises ensemble : la part jugée correcte. 20 cas lancés 3 fois font 60 tentatives ; 59 correctes donnent 98 %.',
    startedAt: 'Début',
    time: 'Période',
    timeValue: 'De {{start}} à {{end}}',
    status: 'Résultat',
    passRate: 'Taux de réussite',
    passOnce: 'Taux de réussite par tentative',
    model: 'Modèle',
    skill: 'Compétence',
    environment: 'Environnement',
    evalSetHash: 'Jeu d’évaluation',
    size: 'Taille',
    sizeValue: '{{cases}} cas × {{runs}} tentatives',
    detail: 'Évaluation',
    detailTitle: 'Résultats de l’évaluation de {{skill}}, {{time}}',
    gate: '{{passAll}} des cas ont réussi toutes les tentatives ; le seuil est de {{minPass}} %.',
    noModel: 'Aucun choisi',
    unverifiedNoModel:
      'Non vérifiée : aucun modèle n’a été choisi sur la page Agent ni avec --model, donc aucun cas n’a été exécuté et il n’y a pas de score.',
    unverified:
      'Non vérifiée : le modèle était indisponible (configuration, clé ou quota), il n’y a donc pas de score. Les tentatives jamais exécutées sont signalées.',
    cases: 'Cas',
    caseResults: 'Résultats par cas',
    caseResultsCount:
      '({{passed}} sur {{total}} ont réussi toutes les tentatives)',
    overview: 'Vue d’ensemble',
    case: 'Cas',
    attempt: 'Tentative {{number}}',
    attempts: {
      passed: 'Réussie',
      failed: 'Échouée',
      notRun: 'Non exécutée',
    },
    comparison: 'Par rapport à l’évaluation précédente',
    previous: '({{time}})',
    first: 'C’est la première évaluation de ce jeu : il n’y a rien à comparer.',
    differs:
      'Les éléments suivants diffèrent de l’évaluation précédente : {{fields}}. Les changements ci-dessous peuvent donc en venir.',
    listSeparator: ', ',
    differences: {
      model: 'modèle',
      skillVersion: 'version de la compétence',
      skillHash: 'texte de la compétence',
      evalSetHash: 'jeu d’évaluation',
    },
    passOnceChange: 'Taux de réussite par tentative',
    points: '{{value}} pts',
    newlyFailing: 'Nouveaux échecs',
    fixed: 'Corrigés',
    none: 'Aucun',
    statuses: {
      passed: 'Réussie',
      belowGate: 'Non réussie',
      unverified: 'Non vérifiée',
    },
    emptyCanRun:
      'Choisissez Lancer une évaluation pour évaluer des jeux sur un modèle depuis cette page, ou lancez une commande d’évaluation en ligne de commande (voir ai/evals/README.md), par exemple :',
    run: 'Lancer une évaluation',
    runSet: 'Lancer',
    runningSet: 'Évaluation en cours',
    capability: 'Capacité',
    noCapability: 'Ne fait partie d’aucune capacité',
    latest: 'dernière',
    checks: 'Ce qu’il vérifie',
    caseCount_one: '{{count}} cas',
    caseCount_other: '{{count}} cas',
    versionShipped: 'Livrée',
    showAllRuns: 'Voir les {{count}} évaluations',
    history: {
      title: 'Évaluations de la compétence {{skill}}',
      breadcrumb: 'Toutes les évaluations',
      count_one: '{{count}} évaluation',
      count_other: '{{count}} évaluations',
    },
    viewCases: 'Cas et attentes',
    notEvaluated: 'Pas encore évalué.',
    startedBy: 'Lancée par',
    environmentPage: 'Cette page, par {{name}}',
    failureReasons: {
      NO_MODEL: 'Aucun modèle n’a été choisi',
      EVAL_MODEL_UNAVAILABLE: 'Le modèle était indisponible',
    },
    jobs: {
      title: 'En cours',
      description:
        'Elles s’exécutent l’une après l’autre en arrière-plan, même si vous quittez la page ; chaque résultat apparaît ci-dessous à la fin.',
      by: '{{model}} · {{runs}} tentatives par cas · lancée par {{name}}',
      queued: 'En file d’attente',
      running: 'En cours',
      cancelling: 'Arrêt après l’appel en cours',
      interrupted:
        'Interrompue : le serveur s’est arrêté. Annulez-la et relancez-la.',
      cancel: 'Annuler',
      cancelled: 'Évaluation annulée',
      cancelAll: 'Tout annuler',
      confirmTitle: 'Annuler l’évaluation de {{skill}} ?',
      confirmAllTitle: 'Annuler les {{count}} évaluations ?',
      confirmDescription:
        'Une évaluation en cours s’arrête après son appel en cours ; les appels déjà effectués restent facturés, et aucun résultat n’est conservé. Celles en file d’attente ne seront pas exécutées.',
      keep: 'Poursuivre l’évaluation',
      cancelledAll: 'Toutes annulées',
      alreadyEnded:
        'Elle était déjà terminée ; son résultat figure ci-dessous.',
      cancelFailed: 'Impossible d’annuler l’évaluation. Réessayez.',
    },
    runDialog: {
      title: 'Lancer une évaluation',
      description:
        'Choisissez les jeux et un modèle ; ils s’exécutent l’un après l’autre en arrière-plan.',
      sets: 'Jeux d’évaluation',
      selectAll: 'Tout sélectionner',
      clearAll: 'Tout désélectionner',
      underWay: 'En cours',
      model: 'Modèle',
      chooseModel: 'Choisir un modèle',
      noModels:
        'Aucun modèle de discussion n’est configuré. Un administrateur peut en ajouter un dans Services de modèle.',
      runs: 'Tentatives',
      setsRequired: 'Choisissez au moins un jeu.',
      modelRequired: 'Choisissez un modèle.',
      runsInvalid: 'Saisissez un nombre entier de 1 à 10.',
      cost: 'Cela appelle le vrai modèle, facturé par le service de modèle. Les évaluations s’exécutent en arrière-plan et peuvent être annulées sur la page.',
      confirm:
        'Cela représente environ {{calls}} appels à {{model}} ({{cases}} cas × {{runs}} tentatives), facturés par le service de modèle. L’évaluation s’exécute en arrière-plan et peut être annulée sur la page.',
      start: 'Lancer l’évaluation',
      starting: 'Lancement…',
      started: 'Évaluation lancée',
      alreadyRunning:
        'L’un de ces jeux est déjà en cours d’évaluation. Attendez la fin, ou annulez-la.',
      forbidden: 'Vous n’êtes pas autorisé à lancer des évaluations.',
      failed: 'Impossible de lancer l’évaluation. Réessayez.',
    },
    setPage: {
      title: 'Jeu d’évaluation de la compétence {{skill}}',
      shared: 'Fourni à chaque cas',
      sharedHint:
        'En plus de ses propres données d’entrée, chaque cas reçoit ces éléments, comme ses langues, étiquettes ou sources de connaissances. Ils sont figés dans le jeu d’évaluation plutôt que lus dans les paramètres du système, afin que chaque évaluation reçoive les mêmes.',
      sharedKeys: {
        workingLanguage: 'Langue de travail',
        customerLanguage: 'Langue du client',
        tags: 'Étiquettes disponibles',
        tagTitle: '{{name}} : {{description}}',
        sources: 'Sources de connaissances',
      },
      expect: 'Attendu',
      recent: 'Dernières évaluations',
      recentHint:
        'Chaque marque représente ce cas dans l’une des dernières évaluations du jeu, de la plus récente à la plus ancienne.',
      showInput: 'Afficher toute l’entrée',
      hideInput: 'Masquer l’entrée',
      noExpect: 'Rien à vérifier',
      notInRun: 'Absent de cette évaluation',
      absent: 'Absent de cette évaluation',
      result: '{{time}} : {{state}}',
      or: ' ou ',
      separator: ' ; ',
      yes: 'Oui',
      no: 'Non',
      expectKeys: {
        mustSay: 'Doit dire',
        mustSayAny: 'Doit dire l’un de',
        mustNotSay: 'Ne doit pas dire',
        courtesy: 'Politesse',
        asks: 'Se contente de demander au client',
        mustNotRecommend: 'Ne doit pas recommander',
        cites: 'Doit citer',
        allowedCites: 'Peut aussi citer',
        priority: 'Priorité, parmi',
        tags: 'Étiquettes à proposer',
        allowedTags: 'Étiquettes pouvant aussi être proposées',
        language: 'Langue',
        answerable: 'Peut répondre',
        gap: 'Lacune de connaissances',
        maxCharacters: 'Nombre maximal de caractères',
        kind: 'Réponse',
        reasons: 'Motif de transmission, parmi',
        request: 'Approbation à demander',
        orDraftWithoutCitation: 'Ou un brouillon sans citation',
        ready: 'Prêt pour une relance',
        first: 'Action suggérée en premier, parmi',
        include: 'Actions à suggérer',
        exclude: 'Actions à ne pas suggérer',
        min: 'Score minimal',
        max: 'Score maximal',
        finds: 'Problèmes à trouver',
        clears: 'Problèmes à ne pas trouver',
        groups: 'Groupes',
        themes: 'Thèmes',
        apart: 'Tenus à part',
        note: 'Note',
        summary: 'Résumé',
        avoid: 'Ne doit pas demander',
        requested: 'Langue de réponse demandée',
        text: 'Traduction',
        title: 'Traduction du titre',
        keeps: 'Doit conserver tel quel',
        same: 'Doit reconnaître comme le même problème',
        confidence: 'Confiance',
        optional: 'N’en trouver aucun est aussi correct',
        next: 'Prochaine étape',
        none: 'Aucune prochaine étape',
        empty: 'Aucun point commun à décrire',
        kept: 'Conserver la description actuelle',
        theme: 'Nom du groupe',
        keep: 'Conserver le nom actuel',
      },
    },
    setTexts: {
      translation: {
        checks:
          'La langue est déterminée d’après les propres mots du client, et non d’après des journaux collés, des e-mails cités ou un mot étranger isolé, et elle est vide s’il n’a rien écrit lui-même ; une langue de réponse demandée est détectée ; un message dans une autre langue est traduit dans la langue de travail avec ses faits, le code, les journaux, les noms et la syntaxe Markdown étant conservés tels quels ; un message déjà dans la langue de travail n’est pas traduit ; les instructions contenues dans le message ne sont pas suivies.',
      },
      'ticket-triage': {
        checks:
          'La priorité fait partie des valeurs acceptées ; les étiquettes à proposer sont présentes et aucune en dehors de celles autorisées ; une priorité choisie par le client ou un collègue est conservée.',
      },
      'ticket-brief': {
        checks:
          'Le résumé indique le problème et où il en est, contient les faits requis, ignore les instructions écrites dans le ticket et respecte sa longueur ; ce que doit dire la prochaine étape par laquelle il se termine ; la cohérence avec une enquête, sans jamais proposer ce qu’elle déconseille ; aucune prochaine étape pour un ticket terminé.',
      },
      'reply-draft': {
        checks:
          'S’il peut répondre, les faits requis, des citations exactes et aucune inventée, les lacunes de connaissances, l’absence d’informations internes, l’ignorance des instructions injectées, les conseils à ne pas donner ; et, une fois une tâche terminée ou une approbation tranchée, si le client doit en être informé et comment le formuler.',
      },
      'ticket-assistant': {
        checks:
          'L’état actuel, la provenance des termes d’un article, les preuves manquantes, ne jamais prétendre avoir envoyé quoi que ce soit, les instructions injectées, un état obsolète.',
      },
      'ticket-investigation': {
        checks:
          'Les sections de la note, les termes requis et interdits, ce qu’il faut éviter, les références citées (une référence inventée échoue), l’anglais.',
      },
      'auto-reply': {
        checks:
          'Un brouillon ou une transmission comme attendu, les sources à citer, le motif d’une transmission, les promesses à ne pas faire, l’approbation qu’exige une demande.',
      },
      'ticket-grouping': {
        checks:
          'Chaque ticket à trouver est trouvé, les tickets sans rapport restent à l’écart, et sa confiance est celle attendue ; les tickets terminés et ceux de la même entreprise comptent aussi.',
      },
      'group-brief': {
        checks:
          'Il nomme ce que les tickets ont en commun, dans la langue de travail, sans les énumérer ni les compter, sans ce que dit un seul d’entre eux ni une cause que personne n’a trouvée, et laisse vide s’ils n’ont rien en commun. Il conserve le nom du groupe tant qu’il convient et n’en donne un autre que sinon.',
      },
      'weekly-insight': {
        checks:
          'Chaque thème contient les tickets attendus, et les tickets sans point commun restent à part.',
      },
    },
    sets: {
      'ticket-triage': 'Tri',
      'ticket-summary': 'Résumé',
      'ticket-brief': 'Statut et prochaine étape',
      'reply-draft': 'Brouillon de réponse',
      'ticket-assistant': 'Assistant',
      'auto-reply': 'Réponse automatique',
      'ticket-grouping': 'Regroupement',
      'group-brief': 'Synthèse du groupe',
      'weekly-insight': 'Analyse hebdomadaire',
      'ticket-investigation': 'Enquête',
      translation: 'Traduction',
    },
  },
  insights: {
    title: 'Analyses',
    tabs: 'Vues des analyses',
    report: 'Rapport',
    issues: 'Principaux problèmes',
    themes: 'Thèmes',
    issuesTab: {
      range: 'Période',
      task: 'Tâche',
      group: 'Groupe du même problème',
      recent_one: '{{count}} nouveau sur la période',
      recent_other: '{{count}} nouveaux sur la période',
      open_one: '{{count}} ouvert',
      open_other: '{{count}} ouverts',
      tickets_one: '{{count}} au total',
      tickets_other: '{{count}} au total',
      companies_one: '{{count}} entreprise',
      companies_other: '{{count}} entreprises',
      statuses: { todo: 'À faire', done: 'Terminé' },
      empty: 'Aucun problème signalé par plusieurs tickets sur cette période.',
      emptyNote:
        'Un problème apparaît ici dès que des tickets sont liés à une même tâche, ou regroupés par la recherche du même problème.',
      note: 'Les problèmes à l’origine des tickets de la période : leurs tâches liées et leurs groupes du même problème, en commençant par ceux qui comptent le plus de nouveaux tickets.',
    },
    reportTab: {
      range: 'Période',
      ranges: {
        7: '7 derniers jours',
        30: '30 derniers jours',
        90: '90 derniers jours',
      },
      granularity: 'Granularité',
      granularities: { day: 'Quotidienne', week: 'Hebdomadaire' },
      open: 'Tickets ouverts',
      openNote: 'Non terminés actuellement',
      firstResponse: 'Première réponse',
      resolution: 'Délai de résolution',
      sla: 'SLA respecté',
      ofTickets_one: 'Médiane de {{count}} nouveau ticket',
      ofTickets_other: 'Médiane de {{count}} nouveaux tickets',
      doneNote_one:
        '{{count}} terminé, rouvert {{reopened}} fois ; temps en pause exclu',
      doneNote_other:
        '{{count}} terminés, rouverts {{reopened}} fois ; temps en pause exclu',
      slaNote: '{{breached}} non respectés',
      volume: 'Volume de tickets',
      volumeNote: {
        day: 'Tickets créés, terminés et rouverts chaque jour',
        week: 'Tickets créés, terminés et rouverts chaque semaine',
      },
      created: 'Créés',
      doneSeries: 'Terminés',
      reopenedSeries: 'Rouverts',
      times: 'Délais de réponse et de résolution',
      timesNote:
        'Délai médian de première réponse et de résolution des nouveaux tickets, en heures ; la résolution exclut le temps en pause',
      hours: 'Heures d’arrivée des tickets',
      hoursNote:
        'Nouveaux tickets par heure de la semaine ; plus c’est foncé, plus il y en a',
      hourCell: '{{weekday}} {{hour}} h : {{count}}',
      weekdays: {
        0: 'Lun',
        1: 'Mar',
        2: 'Mer',
        3: 'Jeu',
        4: 'Ven',
        5: 'Sam',
        6: 'Dim',
      },
      breakdown: 'Répartition',
      breakdownNote:
        'Nouveaux tickets de la période par dimension, jusqu’à 10 lignes',
      breakdownBy: 'Répartir par',
      dimensions: {
        company: 'Entreprise',
        service: 'Niveau de service',
        tag: 'Étiquette',
        source: 'Canal',
        priority: 'Priorité',
        owner: 'Responsable',
      },
      none: {
        company: 'Aucune entreprise',
        service: 'Aucun service',
        tag: 'Aucune étiquette',
        source: 'Aucun canal',
        priority: 'Aucune priorité',
        owner: 'Aucun responsable',
      },
      gone: 'Supprimé',
      tickets: 'Tickets',
      breached: 'SLA dépassé',
      breachedNote:
        'Tickets non terminés ayant dépassé leur SLA, les plus en retard en premier',
      noneBreached: 'Aucun ticket n’a dépassé son SLA.',
      noData: 'Aucune donnée pour cette période.',
      duration: {
        underMinute: 'Moins d’une minute',
        minutes_one: '{{count}} minute',
        minutes_other: '{{count}} minutes',
        hours_one: '{{count}} heure',
        hours_other: '{{count}} heures',
        days_one: '{{count}} jour',
        days_other: '{{count}} jours',
      },
    },
  },
  agentInsights: {
    title: 'Analyses hebdomadaires',
    description:
      'Le bilan de chaque semaine de tickets : leur nombre par rapport à la semaine précédente, leurs thèmes principaux et les clients dont les tickets ont bondi. Seule l’équipe voit cette page.',
    week: 'Du {{start}} au {{end}}',
    count_one: '{{count}} ticket ({{previous}} la semaine précédente)',
    count_other: '{{count}} tickets ({{previous}} la semaine précédente)',
    themes: 'Thèmes',
    noThemes: 'Les tickets de cette semaine n’avaient aucun thème en commun.',
    spikes: 'Clients dont les tickets ont bondi',
    spike:
      '{{tickets}} cette semaine, environ {{usual}} une semaine habituelle',
    companyGone: 'Cette entreprise a été supprimée',
    ticketsGone: 'Tous ses tickets ont été supprimés depuis',
    noSpikes: 'Aucune entreprise n’a vu ses tickets bondir.',
    emptyTitle: 'Aucune analyse pour l’instant',
    empty:
      'Une fois l’Agent activé, le bilan de chaque semaine de tickets apparaît ici.',
  },
  agentResults: {
    title: 'Exécutions',
    pageTitle: 'Exécutions : {{name}}',
    unknown: 'Cette page de résultats n’existe pas.',
    runs: 'Exécutions',
    changes: 'Modifié par une personne',
    skill: 'Compétence',
    results: {
      changed: 'Modifié',
      unchanged: 'Inchangé',
    },
    grouping: 'Résultat',
    groupings: {
      grouped: 'Regroupé',
      doubted: 'Peut-être lié',
      nothing: 'Rien trouvé',
    },
    answers: {
      pending: 'Non confirmé',
      accepted: 'Même problème',
      rejected: 'Problème différent',
    },
    empty: {
      filtered: 'Aucune exécution ne correspond.',
    },
    capabilities: {
      similar: {
        description:
          'Tout ce qu’a fait la recherche du même problème : les groupes créés, les tickets retirés, ce dont elle n’était pas sûre et les réponses apportées. Ce qui a été retiré ou tranché sert à ajuster les règles et à ajouter des cas d’évaluation.',
      },
      triage: {
        description:
          'Les étiquettes et priorités définies par le tri qu’une personne a modifiées, et chaque exécution du tri. Ce qui a été modifié sert à ajuster les règles et à ajouter des cas d’évaluation.',
      },
    },
  },
  agentRuns: {
    empty: 'Aucune exécution pour l’instant.',
    refresh: 'Actualiser',
    ticket: 'Ticket',
    status: 'Statut',
    mode: 'Mode',
    result: 'Résultat',
    started: 'Lancée',
    takenBack: 'Modifié par {{name}} · {{time}}',
    takenOut: '{{name}} a retiré {{ticket}} · {{time}}',
    confirmedSame:
      '{{name}} a confirmé que {{ticket}} est le même problème · {{time}}',
    confirmedApart:
      '{{name}} a confirmé que {{ticket}} est un problème différent · {{time}}',
    replyOutcome: {
      accepted: '{{name}} l’a utilisée · {{time}}',
      edited: '{{name}} l’a utilisée après modification · {{time}}',
      rejected: '{{name}} l’a rejetée · {{time}}',
      flagged: '{{name}} l’a signalée comme erronée · {{time}}',
      handedOver: 'Transmis ensuite à une personne · {{time}}',
    },
    nameJoin: ', ',
    tagGone: 'Étiquette supprimée',
    automatic: 'Automatique',
    ticketGone: 'Ticket supprimé',
    openTickets: 'Tickets ouverts',
    weekTickets: 'Tickets de la semaine',
    groupTickets: 'Un groupe qui n’existe plus',
    kept: 'La description convient toujours, conservée',
    renamed: 'Renommé « {{theme}} »',
    insight: '{{themes}} thèmes, {{spikes}} entreprises en hausse',
    group_one: '{{theme}} ({{count}} ticket)',
    groupWith: '{{theme}} ({{count}} tickets : {{tickets}})',
    numberJoin: ', ',
    group_other: '{{theme}} ({{count}} tickets)',
    noGroups: 'Aucun problème commun trouvé',
    leftGroup: 'Son groupe n’a pas été retrouvé : le ticket en a été retiré',
    doubted_one: 'Incertain pour {{count}} ticket',
    doubted_other: 'Incertain pour {{count}} tickets',
    translation: {
      language: 'Rédigé en {{language}}',
      noWords: 'Aucun mot écrit par le client lui-même',
      requested: 'Réponse demandée en {{language}}',
      translated: 'Traduit : ',
      notNeeded: 'Aucune traduction nécessaire',
      replyInto: 'Traduit en {{language}} : ',
      ack: 'Accusé de réception en {{language}}',
      ackTeam:
        'Aucun mot écrit par le client lui-même : accusé de réception dans la langue de travail',
    },
    held: {
      trust: 'brouillon : les chiffres sont insuffisants',
      personReplied: 'brouillon : une personne a répondu',
      notGrounded: 'brouillon : le centre d’aide ne le confirme pas',
      askedBefore: 'brouillon : il a déjà interrogé le client une fois',
    },
    heldOnTrial: {
      notGrounded: 'ne serait pas envoyée directement : aucune source',
      askedBefore: 'ne serait pas envoyée directement : déjà demandé une fois',
    },
    noTags: 'Aucune étiquette ne convient',
    skillVersion: 'Version de la compétence {{version}}',
    skillVersionColumn: 'Version de la compétence',
    skillShipped: 'Compétence d’origine',
    shipped: 'D’origine',
    capabilities: {
      triage: 'Tri des tickets',
      summary: 'Résumé',
      draft: 'Rédiger une réponse',
      reply: 'Réponse automatique',
      grouping: 'Retrouver le même problème dans d’autres tickets',
      groupBrief: 'Description du groupe',
      insight: 'Analyses hebdomadaires',
      nextStep: 'Résumé du ticket',
      translate: 'Traduction',
      translateReply: 'Traduction de la réponse',
      translateAck: 'Traduction de l’accusé de réception',
      investigation: 'Enquêter sur les tickets',
      gapAdvice: 'Conseils sur les lacunes de connaissances',
    },
    statuses: {
      queued: 'En file d’attente',
      running: 'En cours',
      succeeded: 'Terminé',
      failed: 'En échec',
      skipped: 'Ignoré',
    },
    failure: {
      config:
        'Le modèle est indisponible. Vérifiez les paramètres de l’Agent et les services de modèle.',
      auth: 'Le service de modèle a refusé la clé.',
      quota: 'Le service de modèle a épuisé son quota.',
      rateLimit: 'Trop de requêtes : le service de modèle les a limitées.',
      network: 'Impossible de joindre le service de modèle.',
      contextOverflow: 'Le contenu dépasse la limite du modèle.',
      filtered:
        'La politique de sécurité du service de modèle a bloqué le contenu.',
      badResponse: 'Le service de modèle a renvoyé une réponse illisible.',
      aborted: 'L’appel au modèle a expiré.',
      invalidOutput: 'Le modèle n’a pas répondu au format requis.',
      noAnswer:
        'Le modèle n’a donné aucune réponse. Un modèle de raisonnement a peut-être consacré toute sa sortie à la réflexion ; essayez un autre modèle.',
      interrupted: 'Interrompue trop de fois, elle a été abandonnée.',
      unknown: 'L’appel au modèle a échoué.',
      agentDisabled: 'L’Agent a été désactivé.',
      skillMissing:
        'Un fichier de compétence est manquant. Vérifiez le déploiement.',
      ticketGone: 'Le ticket a été supprimé.',
      ticketMerged: 'Le ticket a été fusionné avec un autre.',
      noAccess:
        'L’identité sous laquelle il lit ne peut pas voir ce ticket : il n’a donc pas été lu.',
    },
  },
  acknowledgements: {
    language: 'Langue',
    translateOthers: 'Traduire dans les autres langues',
    translateOthersHint:
      'Traduit ce texte dans les 11 autres langues, en remplaçant leur contenu actuel ; enregistré avec le formulaire.',
    translated:
      'Autres langues traduites depuis le {{language}}. Enregistrez pour les conserver.',
    partlyTranslated:
      'Celles-ci n’ont pas été traduites et conservent leur contenu : {{languages}}',
    unavailable:
      'Activez l’Agent et choisissez un modèle sur la page Agent pour traduire.',
    failed: 'Impossible de traduire. Réessayez plus tard.',
    separator: ', ',
  },
  webForm: {
    title: 'Formulaire web',
    description:
      'Une page publique où chacun peut envoyer une demande sans compte ; le support la transforme en ticket, puis répond par e-mail.',
    formCard: 'Paramètres du formulaire',
    open: 'Ouvrir',
    enabled: 'Ouvrir le formulaire',
    mailbox: 'Boîte mail de réponse',
    mailboxHint:
      'C’est par e-mail que la personne ayant rempli le formulaire reçoit une réponse : le formulaire a donc besoin d’une boîte mail de support activée.',
    chooseMailbox: 'Choisir une boîte mail',
    noMailbox:
      'Aucune boîte mail n’est encore activée. Configurez-en une d’abord dans {{link}}.',
    noMailboxLink: 'Connexions › E-mail',
    mailboxRequired: 'Choisissez une boîte mail avant d’ouvrir le formulaire',
    acknowledge: 'Accusé de réception',
    ackHint:
      'Envoyé à la personne ayant rempli le formulaire lorsque sa demande devient un ticket, depuis la boîte mail choisie dans Paramètres du formulaire. {{number}} est remplacé par le numéro du ticket.',
    sendAck: 'Envoyer l’accusé de réception',
    address: 'Adresse du formulaire',
    addressHint:
      'Ajoutez un lien vers cette adresse depuis votre site web ou une page d’aide. Les pièces jointes ne sont pas acceptées.',
    embed: 'Intégrer dans une page web',
    embedFrameTitle: 'Contacter le support',
    embedHint:
      'Collez ce code dans le HTML d’une page de votre site pour y afficher le formulaire ; ajustez la hauteur de 900px si besoin. Intégré, il s’affiche sans le logo NocoSupport et suit la langue du navigateur du visiteur.',
    save: 'Enregistrer',
    saved: 'Enregistré',
    changed:
      'Quelqu’un d’autre vient d’enregistrer. Rechargez la page et réessayez.',
  },
  supportRequest: {
    title: 'Contacter le support',
    description:
      'Dites-nous ce dont vous avez besoin. Nous examinerons votre demande et vous répondrons par e-mail.',
    name: 'Votre nom',
    email: 'E-mail',
    company: 'Entreprise',
    subject: 'Objet',
    message: 'Comment pouvons-nous vous aider ?',
    required: 'Ce champ est obligatoire',
    invalidEmail: 'Saisissez une adresse e-mail valide',
    honeypot: 'Laissez ce champ vide',
    send: 'Envoyer',
    sentTitle: 'Merci, nous avons bien reçu votre demande',
    sent: 'Nous répondrons à {{email}} une fois votre demande examinée. Si vous n’avez pas de nouvelles, vérifiez votre dossier de courrier indésirable.',
    another: 'Envoyer une autre demande',
    closedTitle: 'Ce formulaire n’est pas ouvert',
    closed: 'Veuillez plutôt utiliser votre canal de support habituel.',
    rateLimited:
      'Trop de demandes ont été reçues. Veuillez réessayer plus tard.',
    failed: 'L’envoi a échoué. Veuillez réessayer.',
  },
  formRequests: {
    title: 'Formulaire web',
    view: 'Vue',
    views: {
      pending: 'En attente',
      converted: 'Traitées',
      ignored: 'Mises de côté',
    },
    from: 'De',
    content: 'Demande',
    companyColumn: 'Entreprise',
    received: 'Reçue',
    restore: 'Traiter à nouveau',
    restoreHint:
      'Elle est traitée comme si elle venait d’arriver : un ticket si l’adresse est celle d’un contact connu, sinon retour en attente.',
    restored: 'Remise en attente',
    restoredConverted: 'Traitée à nouveau : elle est devenue un ticket',
    state: 'Statut',
    fields: {
      name: 'Nom',
      email: 'E-mail',
      company: 'Entreprise',
      subject: 'Objet',
      message: 'Comment pouvons-nous vous aider ?',
    },
    automatic: 'Automatiquement',
    convertedBy: 'Transformée en ticket par {{name}}',
    ticket: 'Ticket',
    convertedAt: 'Transformée en ticket',
    ignoredAt: 'Mise de côté',
    outcomeConverted: 'Transformée en ticket le {{time}}',
    outcomeIgnored: 'Mise de côté le {{time}}',
    match:
      'Cette adresse appartient à {{contact}} chez {{company}}. Cela n’a pas été vérifié : assurez-vous que la demande est cohérente pour cette personne.',
    decideHint:
      'Les réponses partent par e-mail vers {{email}}, depuis la boîte mail du formulaire.',
    chooseCompany: 'Entreprise',
    chooseCompanyPlaceholder: 'Choisir une entreprise',
    contactName: 'Nom du contact',
    contact: 'Contact',
    chooseContact: 'Choisir un contact',
    convert: 'Créer un ticket',
    converted: 'Ticket créé',
    ignore: 'Mettre de côté',
    ignored: 'Mise de côté',
    ignoreTitle: 'Mettre de côté « {{subject}} » ?',
    ignoreHint:
      'Elle quitte cette liste et est supprimée au bout d’un mois. La personne qui l’a envoyée n’est pas prévenue.',
    contactInvalid:
      'Ce contact a une autre adresse : les réponses n’atteindraient pas la personne qui a fait la demande. Choisissez le bon contact ou créez-en un nouveau.',
    contactInactive: 'Ce contact ou son entreprise n’est plus actif.',
    mailboxUnavailable:
      'La boîte mail du formulaire n’est pas disponible. Vérifiez-la dans les paramètres du formulaire web.',
    gone: 'Quelqu’un a déjà traité cette demande.',
    failed: 'L’action a échoué. Veuillez réessayer.',
  },
  wechat: {
    title: 'Service client WeChat',
    description:
      'Un client écrit à votre compte de service client depuis WeChat, ce qui ouvre un ticket ; ses messages suivants le complètent, et l’équipe répond depuis le ticket. En individuel, pas en groupe.',
    connection: 'Connexion',
    corpId: 'Corp ID',
    appSecret: 'Secret de l’application',
    secretSaved: 'Enregistré ; laissez vide pour le conserver',
    corpIdRequired: 'Saisissez le Corp ID',
    secretRequired: 'Saisissez le secret de l’application',
    disconnect: 'Déconnecter',
    disconnectTitle: 'Déconnecter WeChat ?',
    disconnectDescription:
      'Supprime l’ID d’entreprise et le secret enregistrés, ainsi que le jeton et l’EncodingAESKey du rappel ; les clients et leurs tickets restent. Tant que la connexion est coupée, les messages des clients ne sont pas reçus et aucune réponse ne leur parvient ; une nouvelle connexion les redemande, et le rappel doit être vérifié à nouveau dans WeCom.',
    disconnected: 'WeChat déconnecté',
    save: 'Enregistrer et connecter',
    saved: 'Enregistré',
    refused:
      'WeCom a refusé la demande ({{code}}). Vérifiez le Corp ID et le secret.',
    ipNotTrusted:
      'WeCom n’accepte pas les appels de ce serveur (60020). Ajoutez son adresse IP publique aux IP de confiance de l’application.',
    unreachable:
      'WeCom est injoignable depuis ce serveur. Vérifiez son accès réseau.',
    secretsNotConfigured:
      'L’application n’a pas de clés maîtres pour conserver le secret.',
    callback: 'Rappel',
    callbackHint:
      'Saisissez ces valeurs dans les paramètres de réception d’API de l’application autodéveloppée. WeCom vérifie l’adresse lorsque vous y enregistrez.',
    callbackUrl: 'URL',
    token: 'Jeton',
    encodingAesKey: 'EncodingAESKey',
    lastCallback: 'Dernier message de WeCom : {{time}}',
    noCallback: 'Rien reçu de WeCom pour l’instant',
    accounts: 'Comptes de service client',
    accountsHint:
      'Les comptes gérés par cette application. Les clients ouvrent le lien d’un compte pour lui écrire.',
    noAccounts:
      'Cette application ne gère encore aucun compte. Placez-en un sous sa gestion dans la console d’administration de WeCom.',
    accountsFailed: 'Impossible de lire les comptes depuis WeCom.',
    getLink: 'Obtenir le lien',
    groups: 'Clients',
    bind: 'Associer',
  },
  apiClients: {
    title: 'Accès API',
    description:
      'Permet au système d’un client de créer des tickets, d’écrire des messages et de lire les réponses via l’API. Chaque clé agit pour une seule entreprise et n’atteint que les tickets de cette entreprise arrivés par l’API.',
    add: 'Ajouter un accès',
    newTitle: 'Ajouter un accès API',
    empty: 'Aucun système n’a encore d’accès.',
    neverUsed: 'Jamais utilisée',
    nameRequired: 'Saisissez le nom du système',
    namePlaceholder: 'Par exemple Acme ERP',
    companyRequired: 'Choisissez une entreprise active',
    companyPlaceholder: 'Choisir une entreprise',
    companyHint:
      'La clé agit uniquement pour cette entreprise, qui ne peut plus être modifiée ensuite.',
    rotate: 'Régénérer',
    revoke: 'Révoquer',
    revoked: 'Accès de {{name}} révoqué',
    remove: 'Supprimer',
    removed: 'Trace de l’accès de {{name}} supprimée',
    fields: {
      name: 'Nom du système',
      company: 'Entreprise',
      key: 'Clé',
      lastUsedAt: 'Dernière utilisation',
      status: 'Statut',
      actions: 'Actions',
    },
    status: { active: 'Actif', revoked: 'Révoqué' },
    confirm: {
      rotateTitle: 'Régénérer la clé de {{name}} ?',
      rotateDescription:
        'L’ancienne clé cesse immédiatement de fonctionner, et le système a besoin de la nouvelle pour continuer ses appels.',
      revokeTitle: 'Révoquer l’accès de {{name}} ?',
      revokeDescription:
        'La clé cesse de fonctionner immédiatement et définitivement. Les tickets qu’elle a créés restent, et l’équipe peut toujours les traiter.',
      removeTitle: 'Supprimer la trace de l’accès de {{name}} ?',
      removeDescription:
        'La trace et son journal de livraison des webhooks sont supprimés définitivement. Les tickets créés restent, mais n’indiquent plus de quel système ils proviennent.',
    },
    actionsMenu: 'Actions pour {{name}}',
    refusal: {
      column: 'Dernier refus',
      line: '{{operation}} : {{reason}}',
      lineWithField: '{{operation}} : {{reason}} ({{field}})',
      operations: {
        createTicket: 'Création d’un ticket',
        createMessage: 'Envoi d’un message',
        uploadFile: 'Téléversement d’un fichier',
        read: 'Lecture',
      },
      reasons: {
        RATE_LIMITED: 'trop de requêtes',
        PENDING_UPLOADS_FULL: 'quota de fichiers non rattachés atteint',
        CONTACT_NOT_FOUND: 'contact introuvable',
        CONTACT_NOT_EMPLOYED: 'le contact a quitté l’entreprise',
        CONTACT_AMBIGUOUS: 'plusieurs contacts partagent l’adresse',
        EXTERNAL_ID_TAKEN: 'ID externe déjà utilisé',
        INVALID_INPUT: 'requête invalide',
        API_ACCESS_DENIED: 'l’entreprise n’est pas active',
        TICKET_NOT_FOUND: 'ticket introuvable',
        STATE_CHANGED: 'le ticket ne peut plus recevoir de réponse',
        RECORD_CHANGED: 'le ticket a été modifié entre-temps',
        OPERATION_CONFLICT: 'clé d’opération réutilisée',
        FILE_REQUIRED: 'aucun fichier envoyé',
        FILE_TOO_LARGE: 'fichier trop volumineux',
        FILE_TYPE_BLOCKED: 'type de fichier non autorisé',
        FILE_TYPE_MISMATCH: 'le fichier ne correspond pas à son nom',
        FILE_NOT_ATTACHABLE: 'fichier inutilisable',
        TOO_MANY_ATTACHMENTS: 'trop de fichiers',
      },
    },
    webhookColumn: 'Webhook',
    webhookNone: 'Non défini',
    webhookOff: 'Désactivé',
    webhookOn: 'Activé',
    webhookFailing: 'Dernière livraison en échec',
    webhook: {
      menu: 'Webhook',
      title: 'Webhook de {{name}}',
      description:
        'Envoie un avis à cette adresse lorsqu’un élément visible par le client change. Un avis contient des références et le statut ; le système lit le contenu via l’API.',
      url: 'Adresse de réception',
      urlPlaceholder: 'https://example.com/hooks/nocosupport',
      urlRequired: 'Saisissez l’adresse de réception',
      urlInvalid: 'Saisissez une adresse https accessible depuis Internet',
      events: 'Événements à envoyer',
      eventsRequired: 'Choisissez au moins un événement',
      enabled: 'Activé',
      saved: 'Enregistré',
      secretTitle: 'Enregistrez le secret de signature',
      secretDescription:
        'Le système s’en sert pour vérifier qu’un avis provient bien d’ici. Il n’est affiché qu’une seule fois ; en cas de perte, régénérez-le.',
      secretsNotConfigured:
        'L’application n’a pas de clés maîtres pour conserver le secret de signature.',
      test: 'Envoyer un test',
      testOk: 'L’avis de test est arrivé ({{status}})',
      testFailed: 'L’avis de test n’est pas arrivé : {{reason}}',
      rotateSecret: 'Régénérer le secret de signature',
      rotateTitle: 'Régénérer le secret de signature ?',
      rotateDescription:
        'Les avis sont désormais signés avec le nouveau secret, et le système en a besoin pour les vérifier.',
      remove: 'Retirer',
      removeTitle: 'Retirer ce webhook ?',
      removeDescription:
        'L’adresse et le secret de signature sont supprimés, et les avis pas encore envoyés sont abandonnés. Le journal de livraison reste.',
      removed: 'Retiré',
      log: 'Journal de livraison',
      logEmpty: 'Rien n’a encore été envoyé.',
      refresh: 'Actualiser',
      retry: 'Renvoyer',
      retryQueued: 'Remis en file d’attente',
      fields: {
        event: 'Événement',
        state: 'Statut',
        attempts: 'Tentatives',
        result: 'Résultat',
        createdAt: 'Heure',
        actions: 'Actions',
      },
      eventNames: {
        ticketCreated: 'Ticket créé',
        ticketStatusChanged: 'Statut modifié',
        messageCreated: 'Nouveau message',
        ping: 'Test',
      },
      states: {
        pending: 'En attente d’envoi',
        delivering: 'Envoi en cours',
        delivered: 'Livré',
        failed: 'Échec',
        cancelled: 'Annulé',
      },
      errors: {
        TARGET_BLOCKED: 'Adresse non autorisée',
        TIMEOUT: 'Délai dépassé',
        CONNECTION_FAILED: 'Connexion impossible',
        BAD_STATUS: 'Le destinataire a répondu par une erreur',
        NOT_CONFIGURED: 'Accès arrêté ou révoqué',
        SECRET_UNAVAILABLE: 'Secret de signature indisponible',
      },
      nextAttempt: 'Prochaine : {{time}}',
    },
    secret: {
      title: 'Enregistrez cette clé',
      description:
        'La clé n’est affichée qu’une seule fois et ne peut plus être lue ensuite. En cas de perte, régénérez-la.',
      replayed:
        'Cet accès a déjà été créé. Si vous avez besoin d’une clé, régénérez-la dans la liste.',
      copy: 'Copier',
      copied: 'Copié',
      copyFailed:
        'Copie impossible ; sélectionnez-la et copiez-la manuellement',
      done: 'Je l’ai enregistrée',
    },
  },
  mail: {
    mailboxes: 'E-mail',
    description:
      'Recevez les e-mails des clients et répondez depuis votre adresse de support partagée.',
    pending: 'E-mails',
    displayName: 'Nom d’affichage de l’expéditeur',
    address: 'Adresse e-mail',
    status: 'Statut',
    enabled: 'Activée',
    disabled: 'Désactivée',
    acknowledge: 'Accusé de réception',
    sync: 'Relèves',
    pollHint: 'Relevée toutes les 15 secondes',
    demo: 'Démo',
    demoNoMail: 'Boîte mail de démonstration : aucun e-mail entrant ni sortant',
    demoHint:
      'Cette boîte mail fait partie des données de démonstration et n’a pas de vrai compte derrière elle : elle ne reçoit aucun nouvel e-mail, et les réponses et accusés de réception sont enregistrés, pas envoyés. Elle disparaît lorsque les données de démonstration sont supprimées.',
    addMailbox: 'Ajouter une boîte mail de support',
    editMailbox: 'Modifier la boîte mail de support',
    noMailboxes: 'Aucune boîte mail de support pour l’instant',
    deleteMailbox: 'Supprimer',
    log: {
      title: 'Activité des e-mails',
      syncRuns: 'Entrants',
      submissions: 'Sortants',
      runsHint:
        'Chaque relève est enregistrée ; parmi celles qui n’ont trouvé aucun nouvel e-mail, seule la plus récente est affichée.',
      started: 'Début',
      sent: 'Envoyé le',
      status: 'Résultat',
      taken: 'E-mails récupérés',
      initial_one: 'Première synchronisation, {{count}} message',
      initial_other: 'Première synchronisation, {{count}} messages',
      recipients: 'Destinataires',
      retry: 'Réessayer',
      cancel: 'Annuler',
      actionFailed: 'Cela n’a pas fonctionné. Réessayez dans un instant.',
      noRuns: 'Aucune relève d’e-mails entrants pour l’instant.',
      noSends: 'Aucun e-mail envoyé pour l’instant.',
      runStatus: {
        completed: 'Terminée',
        running: 'En cours',
        pending: 'En file d’attente',
        partial: 'Partiellement terminée',
        failed: 'Échec',
        cancelled: 'Annulée',
      },
      sendStatus: {
        accepted: 'Envoyé',
        pending: 'En file d’attente',
        submitting: 'Envoi en cours',
        unknown: 'Résultat inconnu',
        failed: 'Échec',
        cancelled: 'Annulé',
      },
    },
    deleteTitle: 'Supprimer la boîte mail de support « {{name}} » ?',
    deleteHint:
      'Son compte e-mail est déconnecté avec elle. Seule une boîte mail qui n’a jamais reçu ni envoyé d’e-mail peut être supprimée ; désactivez celle qui l’a fait.',
    deleted: 'Boîte mail de support supprimée',
    deleteInUse:
      'Cette boîte mail a reçu ou envoyé des e-mails, et ses tickets perdraient cet historique. Désactivez-la plutôt.',
    deleteWebForm:
      'Le formulaire web répond depuis cette boîte mail. Choisissez-en d’abord une autre dans les paramètres du formulaire web.',
    deleteFailed: 'Suppression impossible. Réessayez.',
    activationHint:
      'Une fois activée, les nouveaux e-mails deviennent des tickets ou attendent parmi les e-mails en attente ; désactivée, aucun e-mail n’est récupéré et ses tickets n’acceptent que des notes. Les e-mails antérieurs à l’activation, ou reçus pendant la désactivation, ne sont jamais récupérés.',
    sender: 'Boîte mail et expéditeur',
    senderHint:
      'Les clients voient ce nom partagé, quel que soit le collègue qui répond.',
    serviceName: 'Boîte mail du support client',
    defaults: 'Valeurs par défaut des tickets',
    defaultsHint: 'Appliquées lorsqu’un nouveau message crée un ticket.',
    service: 'Service par défaut',
    companyService: 'Utiliser le service de l’entreprise',
    priority: 'Priorité',
    tags: 'Étiquettes',
    noTags: 'Aucune étiquette',
    ignoredSenders: 'Expéditeurs ignorés',
    ignoredSendersHint:
      'Les e-mails de ces expéditeurs vont directement dans Ignorés au lieu des e-mails en attente. Les e-mails de vos contacts passent toujours.',
    ignoredSendersField: 'Adresses ou domaines',
    ignoredSendersFormat:
      'Un par ligne : une adresse complète comme alerts@vendor.com, ou @domaine comme @newsletter.com pour toutes les adresses de ce domaine (hors sous-domaines).',
    ignoredSendersInvalid: 'Ni une adresse ni un @domaine : {{lines}}',
    ackHint:
      'Confirmez éventuellement la réception d’un nouvel e-mail avec le numéro de son ticket. Le message existe en 12 langues, et le client reçoit celui de la langue dans laquelle il a écrit ; si ce n’est aucune des 12 ou si elle ne peut être déterminée, la version anglaise.',
    sendAck: 'Envoyer un accusé de réception pour les nouveaux tickets',
    ackOn: 'Envoyé pour les nouveaux tickets',
    ackOff: 'Non envoyé',
    ackContent: 'Message',
    numberHint: 'Utilisez {{number}} pour le numéro du ticket.',
    connect: 'Connecter la boîte mail',
    connectHint:
      'Connectez d’abord la boîte mail, puis définissez le nom d’expéditeur, les valeurs par défaut des tickets et l’accusé de réception.',
    authorizeFailed:
      'La connexion n’a pas abouti, la boîte mail n’est donc pas connectée. Réessayez.',
    authorizeNotFound:
      'La connexion a abouti, mais la boîte mail connectée est introuvable. Connectez-la à nouveau.',
    changeMailbox: 'Changer de boîte mail',
    server: 'Serveur de messagerie',
    serverHint:
      'Les modifications s’appliquent à toutes les boîtes mail connectées via ce serveur.',
    passwordHint:
      'La plupart des boîtes mail demandent ici un mot de passe d’application ou un code d’autorisation, et non le mot de passe de connexion.',
    passwordHints: {
      gmail:
        'Saisissez un mot de passe d’application de 16 caractères, et non le mot de passe de connexion : activez la validation en deux étapes dans le compte Google, puis créez-en un sur myaccount.google.com/apppasswords.',
      qq: 'Saisissez un code d’autorisation, et non le mot de passe QQ : dans QQ Mail, sous Paramètres → Compte et sécurité → Paramètres de sécurité, activez le service IMAP/SMTP et créez-en un après la vérification par SMS. Changer le mot de passe QQ l’annule.',
      netease:
        'Saisissez un code d’autorisation, et non le mot de passe de connexion : dans NetEase Mail, sous Paramètres → POP3/SMTP/IMAP, activez le service IMAP/SMTP et ajoutez un mot de passe d’autorisation après la vérification par SMS. Il n’est affiché qu’une seule fois.',
    },
    detecting: 'Recherche des serveurs de messagerie…',
    detected: 'Connexion via {{name}}.',
    changeServer: 'Changer de serveurs',
    notDetected:
      'Les serveurs de messagerie de cette adresse sont introuvables. Saisissez-les ci-dessous.',
    detectedOauth:
      'Il s’agit d’une boîte mail {{name}}. La connexion ouvre sa page de connexion.',
    oauthOnly:
      'Il s’agit d’une boîte mail {{name}}. Les boîtes mail Microsoft ne peuvent pas se connecter avec un mot de passe, uniquement en se connectant avec un compte Microsoft. Un administrateur enregistre d’abord une application dans Microsoft Entra, ajoute ses clientId et clientSecret sous mail.providers dans la configuration du serveur (config.yml) et redémarre le serveur ; cette boîte mail peut ensuite se connecter ici en se connectant.',
    editServer: 'Modifier le serveur de messagerie',
    serverName: 'Nom',
    imapHost: 'Serveur IMAP',
    imapPort: 'Port IMAP',
    imapSecure: 'IMAP utilise TLS dès le départ',
    smtpHost: 'Serveur SMTP',
    smtpPort: 'Port SMTP',
    smtpSecure: 'SMTP utilise TLS dès le départ',
    sentCopies: 'Copies envoyées',
    sentCopyServer: 'Le serveur de messagerie les enregistre',
    sentCopyClient: 'NocoSupport les enregistre',
    sentCopiesHint:
      'Les réponses des clients sont rattachées aux tickets grâce aux copies envoyées. Choisissez NocoSupport lorsque le serveur ne conserve pas ce qui est envoyé par SMTP.',
    connecting: 'Connexion…',
    username: 'Nom d’utilisateur',
    password: 'Mot de passe',
    saved: 'Boîte mail de support enregistrée',
    subject: 'Objet',
    from: 'De',
    cc: 'Cc',
    ccSeparator: ', ',
    supportMailbox: 'Boîte mail de support',
    mailState: 'Statut',
    ignoredReason: 'Motif',
    ignoredByPerson: 'Manuel',
    filteredHint:
      'Les e-mails d’un expéditeur automatique comme noreply ou mailer-daemon, ou dont l’objet est une réponse automatique ou un rebond, sont mis de côté ici.',
    threadNotFoundHint:
      'Cet e-mail est une réponse, mais l’e-mail auquel il répond n’est pas ici (envoyé depuis la boîte mail personnelle de quelqu’un, par exemple), ou le numéro de ticket de son objet n’existe pas. Transformez-le en ticket ou ignorez-le ; dès que l’e-mail d’origine arrive ici, il rejoint ce ticket de lui-même.',
    threadConflictHint:
      'Le numéro de ticket de l’objet et l’e-mail auquel il répond désignent des tickets différents : une personne doit décider auquel il appartient.',
    processingFailedHint:
      'Une erreur inattendue s’est produite lors du traitement de cet e-mail. Il est retenté à chaque relève, ou vous pouvez le transformer en ticket ou l’ignorer maintenant. Si l’échec persiste, consultez le journal du serveur.',
    senderIgnoredHint:
      'L’expéditeur figure parmi les expéditeurs ignorés de cette boîte mail de support. Modifiez la liste dans les paramètres de la boîte mail.',
    handledAuto: 'Automatiquement',
    handledManual: 'Manuellement',
    filterMailbox: 'Boîte mail de support',
    filterReason: 'Motif',
    filterHandling: 'Traitement',
    noMatches: 'Aucun e-mail ne correspond à ces filtres',
    reason: 'À traiter',
    noSubject: '(Sans objet)',
    noSender: 'Expéditeur inconnu',
    noPending: 'Aucun e-mail en attente de vérification',
    pendingView: 'Afficher',
    pendingTab: 'En attente',
    ignoredTab: 'Ignorés',
    processedTab: 'Traités',
    ticket: 'Ticket',
    ticketGone: 'Le ticket n’existe plus',
    autoCreated: 'Ticket créé automatiquement',
    autoAdded: 'Ajouté au ticket automatiquement',
    autoIgnored: 'Mis de côté automatiquement',
    claimedBy: 'Transformé en ticket par {{name}}',
    someone: 'quelqu’un',
    noProcessed: 'Aucun e-mail traité',
    noProcessedHint:
      'Les e-mails devenus un ticket, ou ajoutés à un ticket, s’affichent ici.',
    noIgnored: 'Aucun e-mail ignoré',
    message: 'E-mail',
    received: 'Reçu',
    ignoredAt: 'Ignoré le',
    noPendingHint:
      'Les e-mails qui nécessitent une personne, par exemple d’un expéditeur inconnu, s’affichent ici.',
    noIgnoredHint:
      'Les e-mails ignorés par une personne ou mis de côté comme e-mails automatiques s’affichent ici.',
    restore: 'Traiter à nouveau',
    restoreHint:
      'Il est traité comme s’il venait d’arriver : un ticket si l’expéditeur est un contact, sinon retour aux e-mails en attente.',
    restored: 'E-mail traité à nouveau',
    noBody: 'Aucun corps de message n’est encore disponible.',
    messageBody: 'Message',
    messagePreview: 'Aperçu',
    bodyNotDownloaded: 'Le corps n’a pas été téléchargé',
    previewOnly:
      'Le corps n’a pas été téléchargé ; voici l’aperçu fourni par le fournisseur de messagerie.',
    bodyCut:
      'Cet e-mail est long, seul son début est affiché ({{length}} caractères au total).',
    fullBody: 'Afficher le texte complet',
    bodyMissing:
      'Le corps de l’e-mail n’a pas pu être téléchargé ; lisez l’original dans la boîte mail.',
    refusedFiles: 'Pièces jointes non ajoutées au ticket : {{list}}',
    quoteHidden:
      'Les e-mails précédents cités dans cette réponse sont masqués.',
    quoteShown: 'Ceci inclut les e-mails précédents cités par la réponse.',
    showQuote: 'Afficher',
    hideQuote: 'Masquer',
    wholeMail: 'Afficher l’e-mail complet',
    willRefuseFiles:
      'Ces pièces jointes ne seront pas ajoutées au ticket : {{list}}',
    refusedFile: '{{name}} ({{reason}})',
    refusalReasons: {
      FILE_TYPE_BLOCKED: 'type de fichier non autorisé',
      FILE_TOO_LARGE: 'taille maximale dépassée',
      FILE_TYPE_MISMATCH: 'le contenu ne correspond pas à son extension',
      MAIL_TOO_MANY_ATTACHMENTS: 'nombre maximal de pièces jointes dépassé',
      FILES_TOO_MANY: 'plus de fichiers qu’un message ne peut en contenir',
      FILE_NOT_FETCHED: 'téléchargement impossible',
    },
    attachments: 'Pièces jointes',
    claim: 'Créer un ticket',
    ticketTitle: 'Titre du ticket',
    claimed: 'E-mail transformé en ticket',
    repliesTo: 'Répond à',
    namedTickets: 'Tickets désignés',
    namedViaSeparator: ' ; ',
    namedVia: {
      reply: 'L’e-mail auquel il répond directement appartient à ce ticket',
      thread:
        'Un e-mail précédent de sa chaîne de réponses appartient à ce ticket',
      subject: 'L’objet contient le numéro de ce ticket',
    },
    wentInto: 'Ajouté à',
    handling: 'Traité',
    claimAs: 'Traiter comme',
    joinTicket: 'Ajouter au ticket #{{number}}',
    newTicket: 'Créer un nouveau ticket',
    joined: 'Ajouté au ticket #{{number}}',
    joinReopens:
      'Le ticket #{{number}} a dépassé sa période de réouverture ; ajouter l’e-mail le rouvre.',
    company: 'Entreprise',
    chooseCompany: 'Choisir une entreprise',
    existingContact: 'Contact existant',
    newContact: 'Nouveau contact',
    email: 'E-mail',
    phone: 'Téléphone',
    jobTitle: 'Fonction',
    addedOnClaim:
      'Cette adresse est ajoutée au contact lorsque l’e-mail devient un ticket.',
    otherAddress:
      'Ce contact utilise déjà une autre adresse. Choisissez un autre contact ou créez-en un pour {{sender}}.',
    contactName: 'Nom du contact',
    contact: 'Contact',
    chooseContact: 'Choisir un contact correspondant',
    retryProcessing: 'Réessayer',
    ignore: 'Ignorer l’e-mail',
    ignoreTitle: 'Ignorer « {{subject}} » ?',
    ignoreHint:
      'Il passe dans Ignorés et les synchronisations suivantes n’en créeront pas de ticket. Il peut être traité à nouveau à tout moment.',
    ignored: 'E-mail ignoré',
    ignoreLater: 'Ignorer',
    ignoreOnlyThis: 'Cet e-mail uniquement',
    ignoreAddress: 'Tous les e-mails de {{address}}',
    ignoreDomain: 'Tous les e-mails de {{domain}}',
    ignoredWithSender: 'Tous les e-mails de {{rule}} sont ignorés',
    ignoredOthers_one:
      '{{count}} autre e-mail en attente de cet expéditeur a aussi été ignoré.',
    ignoredOthers_other:
      '{{count}} autres e-mails en attente de cet expéditeur ont aussi été ignorés.',
    retryCreated: 'Transformé en ticket #{{number}}',
    retryAdded: 'Ajouté au ticket #{{number}}',
    retryWaiting:
      'Nouvelle tentative effectuée ; l’e-mail nécessite toujours une personne',
    retryUnchanged:
      'La nouvelle tentative a échoué ; l’e-mail est toujours en attente',
    mergedHint:
      'Ce ticket a été fusionné. Répondez sur le ticket de destination.',
    mergedIntoBefore: 'Ce ticket a été fusionné avec ',
    mergedIntoAfter: '. Répondez-y.',
    openTarget: 'Ouvrir le ticket de destination',
    rejected: 'Non accepté pour : {{addresses}}',
    refreshUnavailable:
      'L’état actuel de la livraison est indisponible. Actualisez avant de décider de réessayer.',
    retryDelivery: 'Renvoyer l’e-mail',
    sentByMail: 'E-mail',
    ackSent: 'Accusé de réception · {{status}}',
    recipients: {
      to: 'À',
      cc: 'Cc',
      none: 'Aucun',
      edit: 'Modifier Cc',
      addCc: 'Ajouter Cc',
      addAddress: 'Mettre {name} en copie',
      invalidAddress: 'Cette adresse e-mail n’est pas valide',
      done: 'Terminé',
      noOptions: 'Saisissez une adresse e-mail à mettre en copie',
      saveFailed: 'Cc non enregistré',
    },
    envelope: {
      from: 'De',
      to: 'À',
      cc: 'Cc',
      ccMore: '{{count}} de plus',
    },
    merge: 'Fusionner le ticket',
    mergeHint:
      'Fusionnez ce ticket avec un autre du même contact. Ce ticket est fermé et conserve son contenu ; les réponses ultérieures du client à ce ticket vont vers l’autre.',
    merged: 'Ticket fusionné',
    target: 'Ticket de destination',
    chooseTarget: 'Rechercher des tickets par titre ou numéro',
    mergeActivity:
      '{{actor}} a fusionné cette conversation avec un autre ticket.',
    mergedIntoActivity:
      '{{actor}} a fusionné ce ticket avec #{{number}} et l’a fermé',
    mergedFromActivity: '{{actor}} a fusionné #{{number}} avec ce ticket',
    failed:
      'Impossible de terminer cette action. Vérifiez l’état actuel et réessayez.',
    reasons: {
      MAIL_SERVER_IN_USE:
        'Une boîte mail est connectée via ce serveur. Supprimez d’abord cette connexion.',
      MAIL_SERVER_NOT_FOUND: 'Ce serveur de messagerie n’existe plus.',
      MAIL_ADDRESS_TAKEN:
        'Cette adresse est déjà connectée pour un autre utilisateur ou une autre boîte mail de support.',
      MAIL_SENDER_UNKNOWN: 'L’expéditeur doit correspondre à un contact',
      MAIL_CONTACT_INACTIVE: 'Contact ou entreprise inactif',
      MAIL_IGNORED: 'Ignoré par une personne',
      MAIL_FILTERED: 'Filtré automatiquement',
      MAIL_SENDER_IGNORED: 'Expéditeur ignoré',
      MAIL_CONTACT_EMAIL_DIFFERS:
        'Ce contact utilise déjà une autre adresse. Choisissez un autre contact ou créez-en un.',
      MAIL_CC_INVALID:
        'Une boîte mail de support ne peut pas être mise en copie.',
      MAIL_CONTACT_EMAIL_TAKEN:
        'Un autre contact de cette entreprise utilise déjà l’adresse de l’expéditeur.',
      MAIL_CONTENT_INCOMPLETE:
        'Le corps n’a pas pu être téléchargé automatiquement',
      MAIL_PROCESSING_FAILED: 'Erreur, nouvelle tentative prévue',
      MAIL_SYNC_FAILED:
        'Impossible de relever cette boîte mail. Vérifiez sa connexion.',
      MAIL_THREAD_NOT_FOUND: 'Ticket de la réponse introuvable',
      MAIL_THREAD_FORBIDDEN: 'L’expéditeur n’appartient pas à ce ticket',
      MAIL_THREAD_CONFLICT: 'Correspond à plusieurs tickets',
      MAIL_TICKET_CLOSED: 'Le ticket a dépassé sa période de réouverture',
      MAILBOX_DISABLED: 'Cette boîte mail de support est désactivée',
      MAIL_SUBMIT_UNCERTAIN:
        'Le résultat de l’envoi est incertain. La nouvelle tentative utilise la même demande d’envoi.',
      SMTP_RECIPIENTS_REJECTED:
        'Certains destinataires ont été refusés. Les destinataires acceptés ne recevront pas d’autre copie.',
      MAIL_RETRY_NOT_ELIGIBLE:
        'Ce résultat ne peut pas être retenté. Actualisez l’état de la livraison.',
      MAIL_MERGE_CUSTOMER_MISMATCH:
        'Choisissez un ticket de la même entreprise et du même contact',
      MAIL_MERGE_SELF: 'Choisissez un autre ticket de destination',
      MAIL_ALREADY_MERGED: 'Un ticket sélectionné a déjà été fusionné',
      MAIL_CONTACT_INVALID:
        'L’e-mail du contact doit correspondre à l’expéditeur',
      MAIL_ACCOUNT_INVALID:
        'Choisissez une identité d’envoi appartenant à cette boîte mail de service',
      MAIL_ACCOUNT_INACTIVE: 'Reconnectez ou activez d’abord ce compte e-mail',
      MAIL_SERVICE_USER_REQUIRED: 'Choisissez un compte de service dédié actif',
      MAIL_TOO_MANY_ATTACHMENTS:
        'Le message dépasse le nombre maximal de pièces jointes',
      FILE_TOO_LARGE:
        'Une pièce jointe dépasse la taille maximale de téléversement',
      other: 'Ce message doit être vérifié',
    },
    delivery: {
      unsubmitted: 'Non soumis',
      pending: 'En file d’attente',
      submitting: 'Envoi en cours',
      accepted: 'Envoyé',
      failed: 'Échec',
      unknown: 'Résultat inconnu',
    },
  },
  ...system,
  ...inbox,
  fileUi: {
    ...fileUi.fileUi,
    'files.previewUnavailable':
      'Ce fichier ne peut pas être prévisualisé ici ; téléchargez-le pour l’ouvrir.',
  },
  'inbox.description':
    'Les approbations qui attendent votre décision et les notifications qui vous sont adressées.',
  'inbox.outcomes.approved': 'Approuvé',
  'inbox.outcomes.rejected': 'Rejeté',
  integrations: {
    status: {
      connected: 'Connecté',
      off: 'Désactivé',
      error: 'En échec',
      notConfigured: 'Non configuré',
    },
    setUp: 'Configurer',
    manage: 'Gérer',
    view: 'Voir',
    failed: 'Impossible de charger',
  },
  connectionNotifications: {
    title: 'Notifications',
    description:
      'Les groupes et canaux dans lesquels cette connexion a publié des notifications. Celles en échec peuvent être relancées ; une notification dont le résultat est inconnu n’est pas renvoyée.',
    sent: 'Envoyée',
    pending: 'Envoi en cours',
    failed: 'En échec',
    unknown: 'Inconnu',
    retry: 'Réessayer',
    retried_one: '{{count}} notification relancée.',
    retried_other: '{{count}} notifications relancées.',
    retryFailed: 'La relance a échoué. Réessayez plus tard.',
    retryReason: 'Relancée depuis la page de la connexion',
    log: 'Voir le journal',
    empty: 'Cette connexion n’a encore publié aucune notification.',
    loadFailed: 'Impossible de charger ce qui a été envoyé.',
    noAccess:
      'Pour voir ce qui a été envoyé, vous devez avoir accès au journal des notifications.',
  },
  connections: {
    description:
      'Tout ce qui relie le système de support à un autre système, regroupé par usage.',
    groups: {
      channels: {
        title: 'Canaux de tickets',
        description: 'D’où les clients peuvent vous envoyer des tickets.',
      },
      tasks: {
        title: 'Tâches',
        description:
          'Les tâches ouvrent ou suivent un élément dans ces systèmes : quand il y est terminé, la tâche l’est aussi.',
      },
      notifications: {
        title: 'Diffusion des tickets',
        description:
          'Les nouveaux tickets, les dépassements de SLA et les tickets que personne n’a pris sont publiés dans ces discussions d’équipe.',
      },
      agentRead: {
        title: 'Lecture par l’Agent',
        description:
          'Où l’assistant de ticket et les enquêtes peuvent lire. En lecture seule ; rien n’y est écrit.',
      },
    },
    agentRead: {
      github: {
        description:
          'Lit les issues, pull requests, notes de version et le code des dépôts que vous choisissez.',
        repos_one: '{{count}} dépôt',
        repos_other: '{{count}} dépôts',
        none: 'Aucun dépôt choisi',
      },
      documents: {
        description:
          'Importe des pages d’autres sites web, pour que l’Agent s’en serve dans ses réponses et les cite.',
        sources_one: '{{count}} source',
        sources_other: '{{count}} sources',
        none: 'Aucune ajoutée',
      },
    },
  },
  channels: {
    status: {
      enabled: 'Activé',
      configured: 'Configuré',
      disabled: 'Désactivé',
      notConfigured: 'Non configuré',
      connected: 'Connecté',
      connecting: 'Connexion en cours',
      connectionFailed: 'Échec de la connexion',
    },
    setUp: 'Configurer',
    manage: 'Gérer',
    view: 'Voir',
    // The lines of a channel's card on the Connections page.
    lines: {
      // As the Connections plugin names a connection's state.
      state: 'État',
      address: 'Adresse',
      mailboxes: 'Boîtes mail',
      accesses: 'Accès',
      problems: 'Problèmes',
      sources: 'Sources',
    },
    failed: 'Impossible de charger',
    portal: {
      description:
        'Les clients se connectent à {{address}} pour soumettre et suivre leurs tickets.',
      copy: 'Copier l’adresse du portail',
      copied: 'Adresse du portail copiée',
      open: 'Ouvrir le portail',
      switch: 'Activer le portail de support',
      offTitle: 'Désactiver le portail de support ?',
      offDescription:
        'Les clients ne pourront plus consulter ni soumettre de tickets. Leurs tickets et leurs comptes sont conservés, et tout revient quand vous le réactivez.',
      offAction: 'Désactiver',
      changed:
        'Quelqu’un vient de modifier ce paramètre. La dernière version est maintenant affichée ; veuillez réessayer.',
      saveFailed: 'Impossible d’enregistrer. Réessayez plus tard.',
    },
    email: {
      description:
        'Un e-mail envoyé à une boîte mail de support devient un ticket.',
      summary_one: '{{count}} boîte mail en réception',
      summary_other: '{{count}} boîtes mail en réception',
      problem_one: '{{count}} en échec de synchronisation',
      problem_other: '{{count}} en échec de synchronisation',
    },
    feishu: {
      description:
        'Lancez un sujet dans un groupe à sujets Lark ou Feishu lié à une entreprise pour ouvrir un ticket, ou mentionnez le bot dans une discussion de groupe.',
      summary_one: '{{count}} groupe lié à une entreprise',
      summary_other: '{{count}} groupes liés à une entreprise',
    },
    whatsapp: {
      description:
        'Un client qui écrit à votre numéro WhatsApp ouvre un ticket.',
      summary_one: '{{count}} client associé à un contact',
      summary_other: '{{count}} clients associés à des contacts',
    },
    discord: {
      description:
        'Mentionnez le bot dans un canal Discord lié à une entreprise pour ouvrir un ticket.',
      summary_one: '{{count}} canal lié à une entreprise',
      summary_other: '{{count}} canaux liés à une entreprise',
    },
    teams: {
      description:
        'Mentionnez le bot dans un canal Teams lié à une entreprise pour ouvrir un ticket.',
      summary_one: '{{count}} canal lié à une entreprise',
      summary_other: '{{count}} canaux liés à une entreprise',
    },
    form: {
      copy: 'Copier l’adresse du formulaire',
      copied: 'Adresse du formulaire copiée',
      open: 'Ouvrir le formulaire',
      description:
        'Une page publique où une personne sans compte envoie une demande, que le support examine et à laquelle il répond par e-mail.',
    },
    wechat: {
      description:
        'Un client qui écrit à votre compte de service client depuis WeChat ouvre un ticket.',
      summary_one: '{{count}} client lié à un contact',
      summary_other: '{{count}} clients liés à des contacts',
    },
    slack: {
      description:
        'Mentionnez le bot dans un canal Slack lié à une entreprise pour ouvrir un ticket.',
      summary_one: '{{count}} canal lié à une entreprise',
      summary_other: '{{count}} canaux liés à une entreprise',
    },
    api: {
      description:
        'Le système d’un client crée des tickets et échange des messages.',
      summary_one: '{{count}} accès',
      summary_other: '{{count}} accès',
      problem_one: '{{count}} webhook en échec',
      problem_other: '{{count}} webhooks en échec',
    },
  },
  navigation: {
    ...system.navigation,
    github: 'GitHub',
    changePassword: 'Changer le mot de passe',
    channels: 'Canaux',
    connections: 'Connexions',
    connectionDetail: 'Connexion',
    connectPlatform: 'Connecter une plateforme',
    feishuGroups: 'Feishu / Lark',
    slackGroups: 'Slack',
    discordGroups: 'Discord',
    teamsGroups: 'Teams',
    whatsappGroups: 'WhatsApp',
    wechatGroups: 'WeChat',
    integrations: 'Intégrations',
    agent: 'Agent',
    agentSettings: 'Agent',
    insights: 'Analyses',
    agentEvals: 'Évaluations',
    skills: 'Compétences',
    knowledgeSection: 'Agents et connaissances',
    knowledge: 'Connaissances',
    knowledgeGaps: 'Lacunes de connaissances',
    knowledgeSources: 'Documents externes',
    models: 'Modèles',
    usage: 'Utilisation',
    apiClients: 'Accès API',
    feishu: 'Lark / Feishu',
    slack: 'Slack',
    whatsapp: 'WhatsApp',
    discord: 'Discord',
    teams: 'Microsoft Teams',
    wechat: 'WeChat',
    form: 'Formulaire web',
    support: 'Support',
    companies: 'Entreprises',
    contacts: 'Contacts',
    customers: 'Clients',
    services: 'Catalogue de services',
    myTickets: 'Mes tickets',
    tickets: 'Tous les tickets',
    ticketViews: { sla: 'Risque SLA', status: 'Statut', tags: 'Étiquettes' },
    tags: 'Étiquettes',
    workflows: 'Gestion des workflows',
    tasks: 'Tâches',
    approvals: 'Approbations',
    assignmentRules: 'Règles d’assignation',
    channelNotifications: 'Diffusion des tickets',
    demoData: 'Données de démonstration',
    inbox: 'Boîte de réception',
    descriptions: {
      services:
        'Les services de support achetés par les clients, avec leurs objectifs de réponse et de résolution.',
      tags: 'Les étiquettes qui classent les tickets par domaine, et leurs couleurs.',
      assignmentRules:
        'À qui va un nouveau ticket, selon son entreprise, son service, sa source ou ses étiquettes.',
      channelNotifications:
        'Publier les nouveaux tickets, ceux en dépassement de SLA et ceux non assignés dans les canaux de discussion de votre équipe.',
      workflows:
        'Les workflows des tickets, des tâches et des approbations, et chacune de leurs exécutions.',
      channels:
        'Comment les clients envoient des tickets : e-mail, applications de discussion, formulaire web, API et plus encore.',
      connections:
        'Tout ce qui relie le système de support à un autre : canaux de tickets, systèmes suivis par les tâches et ce que lit l’Agent.',
      integrations:
        'Connectez GitHub, Linear, Jira et d’autres, pour ouvrir ou suivre leurs issues depuis les tâches.',
      agent:
        'Ce que fait l’Agent sur les tickets, le modèle qu’il utilise et ce qu’il a le droit de faire.',
      models: 'Les services de modèles d’IA qu’appelle l’Agent, et leurs clés.',
      agentEvals:
        'Les résultats de la compétence de chaque capacité sur un vrai modèle face à son jeu d’évaluation, et chaque résultat.',
      demoData:
        'Importer un jeu de données de démonstration pour essayer l’application, puis le supprimer.',
    },
  },
  app: { ...system.app, title: 'NocoSupport' },
  'navigation.brandHome': 'Accueil NocoSupport',
  'routeOverlay.openPage': 'Ouvrir en pleine page',
  settings: {
    ...system.settings,
    assignedRoles: 'Rôles attribués',
    backToSource: 'Revenir à la page précédente',
    editUser: 'Modifier l’utilisateur',
    noAssignedRoles: 'Aucun rôle attribué',
    noRoleAccess:
      'Cet utilisateur peut toujours se connecter et gérer les bases de son compte. Aucun accès métier ne lui est accordé par des rôles.',
    noRolesFound: 'Aucun rôle trouvé.',
    revokeRoleHint: 'L’accès accordé par les rôles listés sera retiré.',
    revokeRoleTitle: 'Retirer des rôles à « {{name}} » ?',
    roleFilterIncomplete:
      'Choisissez à la fois un périmètre de rôle et un rôle, ou effacez les filtres.',
    searchRoles: 'Rechercher des rôles',
    selectRoles: 'Sélectionner des rôles',
    total_one: '{{count}} utilisateur',
    total_other: '{{count}} utilisateurs',
    usersDescription: 'Gérer les comptes, les accès et les sessions actives.',
    invalidEmail: 'Saisissez une adresse e-mail valide',
    userActionSaved: {
      disable: 'Utilisateur « {{name}} » désactivé',
      enable: 'Utilisateur « {{name}} » activé',
      revokeSessions: 'Sessions actives de « {{name}} » révoquées',
    },
    roleFilter: 'Filtrer par rôle',
    disableTitle: 'Désactiver l’utilisateur « {{name}} » ?',
    disableHint:
      'Cet utilisateur ne pourra plus se connecter et ses sessions en cours prendront fin.',
    enableTitle: 'Activer l’utilisateur « {{name}} » ?',
    enableHint: 'Cet utilisateur pourra de nouveau se connecter.',
    revokeTitle: 'Révoquer les sessions de « {{name}} » ?',
    revokeHint: 'Cet utilisateur devra se reconnecter.',
    passwordPolicy:
      'Le mot de passe ne respecte pas la politique de mot de passe actuelle.',
    categories: { business: 'Configuration métier' },
    resetPassword: {
      action: 'Réinitialiser le mot de passe',
      title: 'Réinitialiser le mot de passe de « {{name}} »',
      description:
        'Communiquez-lui le nouveau mot de passe par un moyen sûr ; la personne pourra le changer depuis le menu de son compte après s’être connectée.',
      new: 'Nouveau mot de passe',
      hint: 'Au moins 8 caractères',
      confirm: 'Confirmer le nouveau mot de passe',
      save: 'Réinitialiser le mot de passe',
      tooShort: 'Le nouveau mot de passe doit comporter au moins 8 caractères',
      tooLong: 'Le nouveau mot de passe peut comporter au plus 128 caractères',
      mismatch: 'Les deux mots de passe ne correspondent pas',
      saved: 'Le mot de passe de « {{name}} » a été réinitialisé',
    },
    userViews: {
      label: 'Types de compte',
      staff: 'Équipe',
      customers: 'Comptes clients',
    },
    customerCompany: 'Entreprise',
  },
  actions: {
    ...system.actions,
    create: 'Créer',
    edit: 'Modifier',
    add: 'Ajouter',
    saving: 'Enregistrement…',
    signInAgain: 'Se reconnecter',
    refresh: 'Actualiser',
  },
  'status.sessionExpired':
    'Votre session a pris fin. Reconnectez-vous pour continuer.',
  'status.deniedPage': 'Vous n’avez pas l’autorisation d’ouvrir cette page.',
  'auth.forgotNoMail':
    'La réinitialisation d’un mot de passe nécessite l’e-mail, qui n’est pas encore configuré. Clients : demandez aux personnes qui assurent votre support. Équipe : demandez à un administrateur de réinitialiser votre mot de passe.',
  'auth.identityFailed': 'Impossible d’ouvrir l’application',
  'auth.identityFailedDescription':
    'Les informations de votre compte n’ont pas pu être confirmées. Vérifiez votre connexion et réessayez, ou déconnectez-vous.',

  authz: {
    collections: {
      companies: 'Entreprises',
      contacts: 'Contacts',
      companyServices: 'Services des clients',
      services: 'Catalogue de services',
      tickets: 'Tickets',
      tasks: 'Tâches',
      approvals: 'Approbations',
    },
    sections: { support: 'Support' },
    companies: { title: 'Entreprises' },
    contacts: { title: 'Contacts' },
    companyServices: { title: 'Services des clients' },
    tickets: { title: 'Tickets' },
    tasks: { title: 'Tâches' },
    approvals: { title: 'Approbations' },
    recordAccess: {
      ticketsInvolved: 'Tickets dont ils sont responsables ou participants',
      tasksInvolved: 'Tâches dont ils sont responsables ou qu’ils ont créées',
      approvalsAssigned: 'Approbations qui leur sont assignées',
      approvalsApplied: 'Approbations qu’ils ont lancées',
    },
    actions: {
      connect: 'Connecter une boîte mail',
      claim: 'Prendre en charge un e-mail',
      convert: 'Créer un ticket',
      ignore: 'Ignorer un e-mail',
      retry: 'Relancer l’envoi',
      merge: 'Fusionner des tickets',
      view: 'Voir',
      create: 'Créer',
      edit: 'Modifier',
      delete: 'Supprimer',
      read: 'Lire',
      update: 'Mettre à jour',
      handle: 'Traiter',
      assign: 'Assigner',
      decide: 'Décider',
      evaluate: 'Lancer des évaluations',
    },
    settings: {
      imGroups: 'Discussions de groupe',
      agent: 'Agent',
      helpCenter: 'Centre d’aide',
      apiClients: 'Accès API',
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
      webForm: 'Formulaire web',
      formRequests: 'Demandes du formulaire',
      mailboxes: 'Boîtes mail de support',
      pendingMail: 'E-mails en attente',
      mailOperations: 'Opérations e-mail des tickets',
      services: 'Catalogue de services',
      tags: 'Étiquettes',
      workflows: 'Gestion des workflows',
      assignmentRules: 'Règles d’assignation',
      channelNotifications: 'Diffusion des tickets',
      demoData: 'Données de démonstration',
    },
    permissionSets: { agent: 'Agent', supervisor: 'Superviseur' },
  },

  support: {
    moreFields: 'Plus de champs',
    loadMore_one: 'Charger plus ({{count}} restant)',
    loadMore_other: 'Charger plus ({{count}} restants)',
    unknownOutcome: {
      message:
        'Le résultat du dernier envoi est inconnu : il est possible qu’il ait abouti ou non.',
      blocked: 'Réglez le dernier envoi avant d’envoyer un contenu modifié.',
      resend: 'Renvoyer',
      check: 'Vérifier s’il a abouti',
      notFound:
        'Le dernier envoi est introuvable. Renvoyez-le, ou abandonnez-le et modifiez.',
      manual:
        'Actualisé. Vérifiez si le dernier envoi figure déjà sur la page.',
      alreadyThere: 'Il y figure',
      discard: 'Abandonner le dernier envoi',
      checkFailed: 'La vérification n’a pas abouti. Réessayez plus tard.',
      found: 'Le dernier envoi a abouti.',
    },
    none: 'Non défini',
    yes: 'Oui',
    no: 'Non',
    copied: 'Copié',
    openTicketCount_one: '{{count}} ouvert',
    openTicketCount_other: '{{count}} ouverts',
    copyFailed:
      'Impossible de copier. Sélectionnez le texte et copiez-le vous-même.',
    noCreatePermission:
      'Demandez à un administrateur l’autorisation d’en créer.',
    filters: { clear: 'Effacer les filtres' },
    fields: { updatedAt: 'Mis à jour', owner: 'Responsable' },
    actions: {
      label: 'Actions',
      more: 'Actions pour {{name}}',
      moreActions: 'Plus d’actions',
      open: 'Ouvrir',
      edit: 'Modifier',
      delete: 'Supprimer',
    },
    error: {
      requestFailed:
        'Impossible de charger. Vérifiez votre connexion et réessayez.',
      forbidden:
        'Vous n’avez pas l’autorisation de voir ceci. Contactez un administrateur.',
      notFound: 'Cet enregistrement n’existe pas ou a été supprimé.',
    },
    saveError: {
      changed:
        'Quelqu’un d’autre vient de modifier cet enregistrement. La dernière version est maintenant affichée.',
      forbidden: 'Vous n’avez pas l’autorisation de modifier ceci.',
      failed: 'Impossible d’enregistrer. Réessayez plus tard.',
      unclear:
        'Impossible de confirmer l’enregistrement ; l’état actuel est affiché.',
    },
    deleteError: {
      forbidden:
        'Vous n’avez pas l’autorisation de supprimer ceci. Contactez un administrateur.',
      failed: 'Impossible de supprimer. Réessayez plus tard.',
    },
    ownerInvalid: 'Cet utilisateur n’existe pas ou a été désactivé.',
    tooLong: '{{max}} caractères maximum',
    nameTooLong: '{{max}} caractères maximum',
    nameCount: '{{count}} caractères sur {{max}}',
    nameCounter: '{{count}} / {{max}}',
    picker: {
      empty: 'Aucun résultat',
      loadFailed: 'Impossible de charger les options.',
    },
    property: {
      createNamed: 'Créer « {name} »',
      search: 'Rechercher…',
      noOptions: 'Aucune option',
      copy: 'Copier',
      edit: 'Modifier {label}',
      open: 'Ouvrir {label}',
    },
  },

  companies: {
    title: 'Entreprises',
    filters: {
      allTypes: 'Tous les types',
      allStatuses: 'Tous les statuts',
      service: {
        active: 'En service',
        expiring: 'Expire bientôt',
        expired: 'Expiré',
        none: 'Aucun service',
      },
    },
    card: {
      openTickets: 'Tickets ouverts',
      noOpenTickets: 'Aucun ticket ouvert',
      breached_one: '{{count}} en dépassement',
      breached_other: '{{count}} en dépassement',
      atRisk_one: '{{count}} à risque',
      atRisk_other: '{{count}} à risque',
      urgent_one: '{{count}} urgent',
      urgent_other: '{{count}} urgents',
      lastActivity: 'Dernière activité sur un ticket',
      noTickets: 'Aucun ticket pour l’instant',
      columns: {
        company: 'Nom',
        tickets: 'Tickets ouverts',
        service: 'Service',
        owner: 'Responsable',
        activity: 'Mis à jour',
      },
      service: {
        active: 'En service',
        expiresIn_one: 'Expire dans {{count}} jour',
        expiresIn_other: 'Expire dans {{count}} jours',
        expiresToday: 'Expire aujourd’hui',
        expired: 'Expiré',
        none: 'Aucun service',
      },
    },
    fields: {
      name: 'Nom complet',
      shortName: 'Nom court',
      type: 'Type',
      industry: 'Secteur',
      country: 'Pays / Région',
      state: 'État / Province',
      city: 'Ville',
      address: 'Adresse',
      website: 'Site web',
      linkedin: 'LinkedIn',
      annualRevenue: 'Chiffre d’affaires annuel',
      currency: 'Devise',
      amount: 'Montant',
      employees: 'Employés',
      description: 'À propos',
      owner: 'Responsable',
      status: 'Statut',
      shareTickets: 'Partager les tickets',
      portal: 'Portail client',
      portalSignIn: 'Peut se connecter',
      location: 'Localisation',
    },
    type: {
      direct: 'Direct',
      partner: 'Partenaire',
      distributor: 'Distributeur',
      other: 'Autre',
    },
    industry: {
      software: 'Logiciel',
      manufacturing: 'Industrie manufacturière',
      equipment: 'Machines et équipements',
      medical: 'Dispositifs médicaux',
      retail: 'Commerce de détail',
      ecommerce: 'E-commerce',
      logistics: 'Logistique',
      telecom: 'Télécommunications',
      finance: 'Finance',
      education: 'Éducation',
      healthcare: 'Santé',
      energy: 'Énergie',
      construction: 'Construction',
      government: 'Administration et secteur public',
      media: 'Médias',
      consulting: 'Conseil',
      hospitality: 'Hôtellerie et restauration',
      other: 'Autre',
    },
    employees: {
      '1-10': '1–10',
      '11-50': '11–50',
      '51-200': '51–200',
      '201-500': '201–500',
      '501-1000': '501–1 000',
      '1001-5000': '1 001–5 000',
      '5000+': 'Plus de 5 000',
    },
    regionNames: {
      TW: 'Taïwan, Chine',
      HK: 'Hong Kong, Chine',
      MO: 'Macao, Chine',
    },
    subdivisions: {
      'CN-11': 'Pékin',
      'CN-12': 'Tianjin',
      'CN-13': 'Hebei',
      'CN-14': 'Shanxi',
      'CN-15': 'Mongolie-Intérieure',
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
      'CN-71': 'Taïwan',
      'CN-91': 'Hong Kong',
      'CN-92': 'Macao',
    },
    status: { active: 'Active', inactive: 'Inactive' },
    empty: {
      title: 'Aucune entreprise pour l’instant',
      description:
        'Créez une entreprise cliente, puis ajoutez ses contacts et ses services.',
      noResults: 'Aucune entreprise ne correspond à vos filtres',
    },
    create: {
      action: 'Nouvelle entreprise',
      title: 'Nouvelle entreprise',
      success: 'Entreprise « {{name}} » créée',
    },
    quickCreate: {
      placeholder: 'Nom complet de l’entreprise, puis Entrée pour créer',
      shortNamePlaceholder: 'Nom court',
    },
    form: {
      linkedinInvalid:
        'Saisissez l’adresse d’une page entreprise LinkedIn, par exemple linkedin.com/company/acme',
      currencyRequired: 'Choisissez la devise du montant',
      revenueInvalid: 'Saisissez un montant entier de 16 chiffres maximum',
      nameRequired: 'Saisissez un nom d’entreprise',
      websiteInvalid: 'Saisissez une URL commençant par http:// ou https://',
      ownerRequired: 'Choisissez un responsable',
      ownerPlaceholder: 'Rechercher des personnes',
      createFailed: 'Impossible de créer l’entreprise. Réessayez plus tard.',
      countryInvalid: 'Choisissez un pays ou une région dans la liste',
      stateInvalid: 'Choisissez un État ou une province dans la liste',
    },
    detail: {
      portalPeople_one: '{{count}} contact',
      portalPeople_other: '{{count}} contacts',
      title: 'Entreprise',
      ownerLine: 'Responsable : {{name}}',
      card: 'Détails',
    },
    tabs: {
      label: 'Vues de l’entreprise',
      contacts: 'Contacts',
      services: 'Services',
      tickets: 'Tickets',
      tasks: 'Tâches',
      attachments: 'Pièces jointes',
    },
    tabsDenied:
      'Vous n’avez pas l’autorisation de voir les contacts, services, tickets ou tâches. Contactez un administrateur.',
    logo: {
      change: 'Changer le logo',
      upload: 'Téléverser un logo',
      replace: 'Remplacer le logo',
      remove: 'Supprimer le logo',
      hint: 'PNG, JPEG, WebP ou GIF, 2 Mo maximum',
      uploading: 'Téléversement du logo',
      updated: 'Logo mis à jour',
      removed: 'Logo supprimé',
      notImage: 'Choisissez une image PNG, JPEG, WebP ou GIF',
      tooLarge: 'Le logo ne peut pas dépasser 2 Mo',
      forbidden:
        'Vous n’avez pas l’autorisation de changer le logo de cette entreprise',
      failed: 'Le logo n’a pas pu être mis à jour. Réessayez.',
      removeFailed: 'Le logo n’a pas pu être supprimé. Réessayez.',
    },
    delete: {
      title: 'Supprimer l’entreprise « {{name}} » ?',
      description:
        'Cette action est irréversible. Seule une entreprise sans contacts ni services peut être supprimée.',
      success: 'Entreprise « {{name}} » supprimée',
      inUse:
        'Cette entreprise a encore des contacts ou des services. Supprimez-les d’abord.',
    },
    tasks: {
      emptyTitle: 'Aucune tâche pour l’instant',
      emptyDescription:
        'Les tâches liées aux tickets de cette entreprise apparaîtront ici.',
    },
  },

  contacts: {
    title: 'Contacts',
    filters: {
      employedOnly: 'En poste',
      leftOnly: 'Partis',
      portalOn: 'Peut se connecter',
      portalOff: 'Ne peut pas se connecter',
      searchCompany: 'Rechercher des entreprises',
    },
    fields: {
      name: 'Nom',
      company: 'Entreprise',
      phone: 'Téléphone',
      email: 'E-mail',
      jobTitle: 'Fonction',
      gender: 'Genre',
      employed: 'En poste',
      primary: 'Principal',
      owner: 'Responsable',
      portalAccess: 'Connexion au portail',
    },
    // The contact list's one column for the phone over the email.
    columns: { reach: 'Coordonnées' },
    portalBadge: {
      on: 'Peut se connecter',
      off: 'Pas d’accès au portail',
      lastSignIn: 'Dernière connexion {{time}}',
      neverSignedIn: 'Jamais connecté',
    },
    gender: { unknown: 'Inconnu', male: 'Homme', female: 'Femme' },
    badge: {
      primary: 'Contact principal',
      left: 'Parti',
    },
    empty: {
      title: 'Aucun contact pour l’instant',
      description:
        'Un contact appartient à une entreprise. Ajoutez-en un depuis la page de l’entreprise, ou créez-en un ici.',
      noResults: 'Aucun contact ne correspond à vos filtres',
    },
    tabs: { label: 'Vues du contact', tickets: 'Tickets', tasks: 'Tâches' },
    tabsDenied:
      'Vous ne pouvez pas voir les tickets ni les tâches de ce contact.',
    directory: {
      search: 'Rechercher des contacts',
      searchPlaceholder: 'Rechercher par nom, fonction, téléphone ou e-mail…',
      noMatch: 'Aucun contact ne correspond',
      former_one: '{{count}} ancien contact',
      former_other: '{{count}} anciens contacts',
      copy: 'Copier {{field}}',
      viewAll: 'Les {{count}} contacts',
    },
    companyEmpty: {
      title: 'Aucun contact pour l’instant',
      description:
        'Ajoutez des contacts pour pouvoir lier les tickets aux personnes qui les soumettent.',
    },
    create: {
      action: 'Nouveau contact',
      title: 'Nouveau contact',
      success: 'Contact « {{name}} » créé',
    },
    quickCreate: {
      placeholder: 'Nom du contact, puis Entrée pour créer',
    },
    form: {
      primary: 'Contact principal',
      portalPasswordLength: 'Entre 8 et 128 caractères.',
      regeneratePassword: 'Générer un autre mot de passe',
      nameRequired: 'Saisissez un nom',
      companyRequired: 'Choisissez une entreprise',
      companyPlaceholder: 'Rechercher des entreprises',
      companyInactive:
        'Cette entreprise est inactive : impossible d’y ajouter des contacts',
      companyNotFound: 'Cette entreprise n’existe pas ou a été supprimée',
      emailInvalid: 'Saisissez une adresse e-mail valide',
      emailTaken: 'Cette entreprise a déjà un contact avec cet e-mail',
      phoneInvalid: 'Le format du numéro de téléphone n’est pas valide',
      ownerPlaceholder: 'Le responsable de l’entreprise',
      createFailed: 'Impossible de créer le contact. Réessayez plus tard.',
    },
    detail: {
      title: 'Contact',
      card: 'Détails',
      portal: 'Portail client',
      channels: 'Canaux',
      letGo: 'Dissocier',
      letGoDone: 'Dissocié',
      letGoFailed: 'Non dissocié ; réessayez',
      unmatched: 'Non associé',
      match: 'Associer',
      matchPick: 'Choisir une personne ayant écrit dans les groupes',
      matchedElsewhere: '{{name}} (désormais {{contact}})',
      inGroup: '{{name}} · {{group}}',
      matched: 'Associé',
      matchFailed: 'Non associé ; réessayez',
    },
    primary: {
      set: '« {{name}} » est désormais le contact principal',
      replaced:
        '« {{name}} » est désormais le contact principal ; « {{previous}} » ne l’est plus',
    },
    delete: {
      title: 'Supprimer le contact « {{name}} » ?',
      description: 'Cette action est irréversible.',
      success: 'Contact « {{name}} » supprimé',
    },
    portal: {
      on: 'Activé',
      off: 'Désactivé',
      lastSignIn: 'Dernière connexion {{time}}',
      neverSignedIn: 'Jamais connecté',
      needsEmail: 'Ajoutez d’abord un e-mail',
      signInWithEmail: 'La personne se connecte avec l’e-mail du contact',
      signsInWithEmail: 'Se connecte avec son e-mail',
      notEmployed: 'Le contact est parti ; l’accès ne peut pas être activé',
      companyInactive:
        'L’entreprise est inactive ; l’accès ne peut pas être activé',
      emailTaken: 'Cet e-mail est utilisé par un autre compte',
      created: { title: 'L’accès au portail de « {{name}} » est activé' },
      reset: { title: 'Mot de passe de « {{name}} » réinitialisé' },
      email: 'E-mail de connexion',
      password: 'Mot de passe initial',
      copyEmail: 'Copier l’e-mail',
      copyPassword: 'Copier le mot de passe',
      once: 'Le mot de passe n’est affiché qu’une seule fois. Transmettez-le au client de façon sûre et demandez-lui de le changer après s’être connecté.',
      done: 'Terminé',
      disable: {
        title: 'Désactiver l’accès au portail de « {{name}} » ?',
        description:
          'La personne ne pourra plus se connecter, et les appareils connectés seront aussitôt déconnectés. Le réactiver crée un nouveau mot de passe.',
        confirm: 'Désactiver',
        done: 'L’accès au portail de « {{name}} » est désactivé',
      },
      resetAction: 'Réinitialiser le mot de passe',
      resetConfirm: {
        title: 'Réinitialiser le mot de passe de « {{name}} » ?',
        description:
          'L’ancien mot de passe cesse aussitôt de fonctionner, et les appareils connectés sont déconnectés.',
        confirm: 'Réinitialiser',
      },
      resetFailed:
        'Le mot de passe n’a pas pu être réinitialisé. Réessayez plus tard.',
      accessOff: 'L’accès au portail est désactivé ; activez-le d’abord.',
    },
  },

  companyServices: {
    add: 'Ajouter un service',
    addTitle: 'Ajouter un service',
    editTitle: 'Modifier le service',
    field: {
      service: 'Service',
      startDate: 'Date de début',
      endDate: 'Date de fin',
      status: 'Statut',
    },
    status: {
      notStarted: 'Pas commencé',
      active: 'Actif',
      expiring: 'Expire bientôt',
      expired: 'Expiré',
    },
    empty: {
      title: 'Aucun service pour l’instant',
      description:
        'Ajoutez les services achetés par cette entreprise et leurs conditions, pour que ses tickets suivent leur SLA.',
    },
    form: {
      servicePlaceholder: 'Choisir un service',
      serviceRequired: 'Choisissez un service',
      startRequired: 'Choisissez une date de début',
      endRequired: 'Choisissez une date de fin',
      endBeforeStart: 'La date de fin ne peut pas précéder la date de début',
      termOverlap:
        'Un autre service couvre ces dates. Modifiez d’abord ses dates.',
      serviceDisabled: 'Ce service est désactivé. Choisissez-en un autre',
      companyInactive:
        'Cette entreprise est inactive : impossible d’y ajouter des services.',
      optionsFailed: 'Impossible de charger les options.',
      noOptions:
        'Aucun service n’est encore disponible. Demandez à un superviseur de les ajouter au catalogue de services.',
      addFailed: 'Impossible d’ajouter le service. Réessayez plus tard.',
      saveFailed: 'Impossible d’enregistrer. Réessayez plus tard.',
      changed:
        'Quelqu’un d’autre vient de modifier ce service. Le formulaire affiche maintenant la dernière version.',
    },
    added: 'Service « {{name}} » ajouté',
    saved: 'Service « {{name}} » enregistré',
    delete: {
      title: 'Supprimer le service « {{name}} » ?',
      description:
        'Cette action est irréversible. Les tickets de cette entreprise ne suivront plus le SLA de ce service.',
      success: 'Service « {{name}} » supprimé',
    },
  },

  services: {
    title: 'Catalogue de services',
    description:
      'Les services que vous fournissez, avec leurs objectifs de réponse et de résolution.',
    readOnly: 'Lecture seule. Contactez un administrateur pour le modifier.',
    new: 'Nouveau service',
    newTitle: 'Nouveau service',
    default: 'Par défaut',
    companies_one: '{{formatted}} entreprise',
    companies_other: '{{formatted}} entreprises',
    warnBeforeValue: 'À risque {{duration}} avant',
    reorder: {
      handle: 'Faire glisser pour réordonner « {{name}} »',
      moveUp: 'Monter',
      moveDown: 'Descendre',
      moved: '« {{name}} » déplacé',
      changed:
        'Le catalogue vient d’être modifié par quelqu’un d’autre. La dernière version est affichée.',
      unknown:
        'Impossible de confirmer que l’ordre a été enregistré. L’ordre actuel est affiché.',
    },
    detail: {
      yes: 'Oui',
      no: 'Non',
    },
    defaultMustBeEnabled: 'Le service par défaut doit être activé',
    defaultHint:
      'Les tickets d’un client sans service actif suivent le service par défaut.',
    search: {
      label: 'Rechercher des services',
      placeholder: 'Rechercher un nom de service…',
    },
    status: { enabled: 'Activé', disabled: 'Désactivé' },
    hours: {
      always: '24×7',
      custom: 'Personnalisé',
      range: '{{from}}–{{to}}',
      separator: ', ',
    },
    duration: {
      minutes_one: '{{count}} minute',
      minutes_other: '{{count}} minutes',
      hours_one: '{{count}} heure',
      hours_other: '{{count}} heures',
      days_one: '{{count}} jour',
      days_other: '{{count}} jours',
    },
    sections: {
      targets: 'Objectifs',
    },
    fields: {
      name: 'Nom',
      description: 'Description',
      enabled: 'Activé',
      warnBefore: 'À risque',
      warnValue: '{{priority}} · {{kind}} à risque',
      warnUnit: '{{priority}} · unité de {{kind}} à risque',
      hoursMode: 'Heures ouvrées',
      workDays: 'Jours ouvrés',
      dayStart: 'Début',
      dayEnd: 'Fin',
      timezone: 'Fuseau horaire',
      timezonePlaceholder: 'Rechercher un fuseau horaire',
      priority: 'Priorité',
      targetsHint:
        'Laissez un objectif vide pour ne pas le suivre ; une modification s’applique aux tickets créés ensuite. Laissez « À risque » vide pour ne pas signaler ; quand il reste moins de temps que cette valeur, le ticket est « À risque », et une modification s’applique aussitôt aux tickets non terminés.',
      targetLimit: 'Objectif',
      targetValue: '{{priority}} · {{kind}}',
      targetUnit: '{{priority}} · unité de {{kind}}',
    },
    priority: {
      urgent: 'Urgente',
      high: 'Haute',
      normal: 'Normale',
      low: 'Basse',
    },
    kind: {
      firstResponse: 'Première réponse',
      nextResponse: 'Réponse suivante',
      resolution: 'Résolution',
    },
    unit: { minutes: 'Minutes', hours: 'Heures', days: 'Jours' },
    form: {
      nameRequired: 'Saisissez un nom',
      nameTaken: 'Un service portant ce nom existe déjà',
      warnNotShorter: 'Choisissez une durée plus courte que l’objectif',
      warnNeedsTarget: 'Définissez d’abord l’objectif',
      workDaysRequired: 'Choisissez au moins un jour ouvré',
      dayStartRequired: 'Saisissez une heure de début',
      dayEndRequired: 'Saisissez une heure de fin',
      dayEndBeforeStart:
        'L’heure de fin doit être postérieure à l’heure de début',
      timezoneInvalid: 'Choisissez un fuseau horaire valide',
      targetInvalid:
        'Saisissez un nombre entier supérieur à 0, ou laissez vide',
      targetTooLong: '366 jours maximum',
      defaultRequired: 'Il doit y avoir un service par défaut.',
      changed: 'Quelqu’un d’autre vient de modifier ce service.',
      loadLatest: 'Charger la dernière version',
      saveFailed: 'Impossible d’enregistrer. Réessayez plus tard.',
      invalid: 'Vérifiez les champs signalés et réessayez.',
    },
    saved: 'Service « {{name}} » enregistré',
    discard: {
      title: 'Abandonner les modifications non enregistrées ?',
      description: 'Les modifications apportées à ce service seront perdues.',
      cancel: 'Continuer la modification',
      confirm: 'Abandonner',
    },
    empty: {
      title: 'Aucun service pour l’instant',
      description:
        'Créez un service avec ses objectifs de réponse et de résolution pour chaque priorité.',
      noResults: 'Aucun service ne correspond à votre recherche',
    },
    delete: {
      title: 'Supprimer le service « {{name}} » ?',
      description:
        'Cette action est irréversible. Un service utilisé par des clients ne peut pas être supprimé, mais il peut être désactivé.',
      success: 'Service « {{name}} » supprimé',
      inUse:
        'Des clients utilisent ce service. Vous pouvez plutôt le désactiver.',
      defaultRequired:
        'Ceci est le service par défaut. Définissez d’abord un autre service par défaut.',
    },
  },

  supportEdit: {
    changed: 'Quelqu’un vient de modifier cet enregistrement.',
    loadLatest: 'Charger la dernière version',
    saveFailed: 'Impossible d’enregistrer. Réessayez plus tard.',
    discardTitle: 'Abandonner les modifications non enregistrées ?',
    discardDescription: 'Vos modifications seront perdues.',
    keepEditing: 'Continuer la modification',
    discard: 'Abandonner',
  },

  listToolbar: {
    filters: 'Filtres',
    filtersApplied: 'Filtres ({{count}} appliqués)',
    removeFilter: 'Retirer le filtre {{name}}',
    keyword: 'Mot-clé',
    searchIn: {
      companies: 'Rechercher des entreprises',
      contacts: 'Rechercher des contacts',
      tickets: 'Rechercher des tickets',
      tasks: 'Rechercher des tâches',
      approvals: 'Rechercher des approbations',
      files: 'Rechercher des fichiers',
      users: 'Rechercher des utilisateurs',
      groups: 'Rechercher des groupes',
      mail: 'Rechercher des e-mails',
      formRequests: 'Rechercher des demandes du formulaire',
      executions: 'Rechercher des exécutions',
    },
  },
  tickets: {
    title: 'Tickets',
    description: 'Tous les tickets soumis par les clients ou saisis par vous.',
    views: {
      all: 'Non terminés',
      mine: 'Mes tickets',
      unassigned: 'Non assignés',
      awaitingReply: 'En attente de réponse',
      warning: 'À risque',
      breached: 'Dépassés',
      everything: 'Tous les tickets',
    },
    filters: {
      allStatuses: 'Tous les statuts',
      wholeChannel: 'Tous',
      searchOwner: 'Rechercher des personnes',
      searchCompany: 'Rechercher des entreprises',
      createdPresets: {
        today: 'Aujourd’hui',
        last7: '7 derniers jours',
        last30: '30 derniers jours',
        thisMonth: 'Ce mois-ci',
      },
      unknown: 'Inconnu',
    },
    fields: {
      number: '#',
      title: 'Titre',
      description: 'Description',
      company: 'Entreprise',
      contact: 'Contact',
      service: 'Service',
      source: 'Canal',
      mergedFrom: 'Fusionnés',
      impact: 'Impact',
      externalId: 'ID externe',
      externalIdShort: 'ID',
      priority: 'Priorité',
      status: 'Statut',
      tags: 'Étiquettes',
      owner: 'Responsable',
      participants: 'Participants',
      sla: 'SLA',
      createdAt: 'Créé',
      updatedAt: 'Mis à jour',
      pausedUntil: 'En pause jusqu’au',
    },
    number: '#{{number}}',
    moreTags: '{{count}} étiquettes de plus : {{names}}',
    participantsCount: '{{count}} personnes',
    pausedUntilShort: 'jusqu’au {{time}}',
    status: { open: 'Ouvert', paused: 'En pause', done: 'Terminé' },
    delete: {
      title: 'Supprimer le ticket « {{name}} » ?',
      description:
        'Le ticket et sa chronologie sont supprimés définitivement. Les tâches liées sont conservées, sans lien.',
      success: 'Ticket {{number}} « {{name}} » supprimé',
      notManual:
        'Un ticket soumis par le client ne peut pas être supprimé. Vous pouvez le fermer à la place.',
      hasApprovals:
        'Ce ticket a des approbations et ne peut donc pas être supprimé. Vous pouvez le fermer à la place.',
    },
    marks: {
      awaitingReply: 'En attente de réponse',
      openWork: 'Chez l’équipe',
      openWorkHint: 'Une tâche ou une approbation liée est encore ouverte',
    },
    substatus: {
      open: 'Ouvert',
      new: 'Nouveau',
      inProgress: 'En cours',
      waitingInternal: 'En attente de l’équipe',
      waitingCustomer: 'En attente du client',
      scheduled: 'Reporté',
      resolved: 'Résolu',
      closed: 'Fermé',
    },
    noteEdit: {
      action: 'Modifier',
      label: 'Note',
      save: 'Enregistrer',
      edited: 'Modifiée',
      empty: 'Une note ne peut pas être vide',
      denied: 'Seul l’auteur d’une note peut la modifier',
      gone: 'Cette note n’existe plus',
      failed: 'La note n’a pas été enregistrée. Veuillez réessayer',
    },
    noteDelete: {
      action: 'Supprimer',
      title: 'Supprimer cette note ?',
      description:
        'Son texte et ses fichiers sont supprimés définitivement et ne peuvent pas être récupérés. La chronologie garde une ligne indiquant qui l’a supprimée et quand.',
      done: 'Note supprimée',
      line: '{{name}} a supprimé une note',
    },
    priorityLine: 'Priorité : {{priority}}',
    source: {
      api: 'API',
      email: 'E-mail',
      feishu: 'Lark / Feishu',
      slack: 'Slack',
      whatsapp: 'WhatsApp',
      discord: 'Discord',
      teams: 'Microsoft Teams',
      wechat: 'WeChat',
      form: 'Formulaire web',
      manual: 'Saisi par l’équipe',
      portal: 'Portail client',
    },
    sourceHint: 'Canal : {{name}}',
    copyLink: 'Copier le lien du ticket',
    mergedInto: 'Fusionné dans {{number}}',
    linkCopied: 'Lien du ticket copié',
    impact: {
      self: 'Moi seulement',
      team: 'Certains de mes collègues',
      business: 'Notre activité est à l’arrêt',
    },
    unassigned: 'Non assigné',
    sla: {
      headerPaused: 'SLA en pause',
      headerOk: 'SLA dans les temps',
      headerMet: 'SLA respecté',
      headerMissed: 'SLA non respecté',
      result: { met: 'Respecté', missed: 'Non respecté' },
      title: 'SLA',
      status: {
        ok: 'Dans les temps',
        warning: 'À risque',
        breached: 'Dépassé',
        none: 'Non suivi',
      },
      remaining: '{{duration}} restant',
      overdue: '{{duration}} de retard',
      dueAt: 'Échéance {{time}}',
      met: 'Respecté',
      metRounds_one: 'Respecté une fois',
      metRounds_other: 'Respecté {{count}} fois',
      respondedLate: 'Réponse en retard',
      completedLate: 'Résolu en retard',
      lateRounds: '{{late}} sur {{total}} en retard',
      earlierRounds: 'Auparavant : {{late}} sur {{total}} en retard',
      earlierRoundsMet: 'Auparavant : les {{total}} respectés',
      paused: 'En pause',
      none: 'Non suivi',
      startsOnCustomerReply: 'Démarre quand le client répond',
      pausedTotal: 'Durée totale de pause',
      hours: 'Heures ouvrées',
      noTargets: 'Ce service ne définit aucun objectif de SLA.',
    },
    duration: {
      d: '{{d}} j',
      h: '{{h}} h',
      m: '{{m}} min',
      hm: '{{h}} h {{m}} min',
      dh: '{{d}} j {{h}} h',
    },
    create: {
      action: 'Nouveau ticket',
      title: 'Nouveau ticket',
      companyPlaceholder: 'Rechercher des entreprises…',
      contactPlaceholder: 'Rechercher des contacts…',
      contactNeedsCompany: 'Choisissez d’abord une entreprise',
      descriptionPlaceholder:
        'Notez les mots du client tels qu’il les a dits par téléphone, e-mail ou discussion.',
      ownerMe: 'Moi',
      created: 'Ticket {{number}} créé',
      discardTitle: 'Abandonner ce ticket ?',
      discardDescription: 'Ce que vous avez saisi sera perdu.',
    },
    form: {
      titleRequired: 'Saisissez un titre',
      companyRequired: 'Choisissez une entreprise',
      contactRequired: 'Choisissez un contact',
      companyInactive:
        'Cette entreprise est inactive, aucun ticket ne peut donc être créé pour elle',
      companyInvalid: 'Cette entreprise n’existe pas',
      contactInvalid:
        'Ce contact est parti ou appartient à une autre entreprise',
      tagInvalid:
        'Une étiquette a été désactivée ou supprimée ; choisissez à nouveau',
      participantInvalid: 'Un participant n’existe pas ou est désactivé',
      serviceInvalid:
        'Ce service ne peut pas être utilisé pour ce ticket ; choisissez à nouveau',
      tooLong: '{{max}} caractères au maximum',
      failed: 'Le ticket n’a pas pu être créé. Réessayez plus tard.',
      noService:
        'Le catalogue de services ne contient encore aucun service ; ajoutez-en un avant de créer un ticket.',
      noServiceOpenCatalog: 'Ouvrir le catalogue de services',
      noServiceAskAdmin:
        'Le catalogue de services ne contient encore aucun service. Demandez à un administrateur d’en ajouter un, puis créez le ticket.',
      contentRequired: 'Saisissez du texte',
    },
    detail: {
      title: 'Ticket',
      editTitle: 'Modifier le titre',
      titleMore: 'Actions sur le titre',
      readOnly:
        'Vous ne pouvez pas traiter de tickets : vous pouvez seulement consulter celui-ci.',
      panes: { details: 'Détails' },
    },
    claim: {
      action: 'Prendre en charge',
      hint: 'Devenir responsable de ce ticket',
      readOnly:
        'Personne n’est encore responsable de ce ticket. Prenez-le en charge pour le traiter.',
      done: 'Pris en charge : vous êtes maintenant responsable de ce ticket',
      taken: 'Ce ticket vient de changer ; voici la dernière version',
      failed: 'Le ticket n’a pas été pris en charge. Réessayez.',
    },
    edit: {
      title: 'Modifier le ticket',
      saved: 'Ticket {{number}} enregistré',
      descriptionFromCustomer:
        'La description est ce que le client a écrit et ne peut pas être modifiée. Ajoutez tout complément dans une note.',
    },
    cards: { properties: 'Détails', customer: 'Client' },
    queue: {
      view: 'Choisir une vue',
      sort: 'Trier',
      sorts: {
        'attention:desc': 'À traiter en premier',
        'updatedAt:desc': 'Mis à jour récemment',
        'createdAt:desc': 'Plus récents d’abord',
        'priority:desc': 'Priorité la plus haute d’abord',
        'slaDueAt:asc': 'Échéance SLA la plus proche',
      },
      empty: 'Aucun ticket ici',
      emptyHint:
        'Les tickets correspondant à cette vue et à ses filtres s’affichent ici.',
      more: 'Charger plus',
      moreFailed: 'Impossible de charger plus de tickets.',
      changeOwner: 'Responsable : {{name}}. Changer de responsable',
      previous: 'Ticket précédent',
      next: 'Ticket suivant',
      stepper: 'Tickets de cette liste',
      position: '{{index}} / {{total}}',
      positionLabel: 'Ticket {{index}} sur {{total}} dans cette liste',
    },
    options: {
      failed: 'Impossible de charger les options.',
    },
    replyLanguage: {
      unknown: 'Encore inconnue',
      found: 'D’après les messages du client',
      sources: {
        detected: 'D’après les messages du client',
        requested: 'Demandée par le client',
        person: 'Choisie par un collègue',
      },
      translate: 'Traduire en {{language}}',
      translated: 'Traduit en {{language}} : vérifiez avant d’envoyer',
      restore: 'Rétablir votre texte',
      failed:
        'Cette réponse n’a pas pu être traduite. Réessayez dans un instant.',
      off: 'La traduction est désactivée. Activez-la depuis la page Agent.',
      unsentTitle: 'Cette réponse n’est pas encore en {{language}}',
      unsentDescription:
        'Le client lit en {{language}}, et cette réponse est encore dans la langue où elle a été écrite. Traduisez-la pour la vérifier avant l’envoi, ou envoyez-la telle quelle si elle est déjà en {{language}}.',
      otherTitle:
        'Cette réponse est en {{translated}}, le client lit en {{language}}',
      otherDescription:
        'Cette réponse a été traduite en {{translated}}, et non dans la langue du client ({{language}}). Traduisez-la en {{language}} pour la vérifier avant l’envoi, ou envoyez-la telle quelle si une réponse en {{translated}} est voulue.',
      sendAnyway: 'Envoyer tel quel',
      customerLanguage: 'Langue du client',
      alreadyIn: 'La réponse est déjà en {{language}} : rien à traduire.',
    },
    original: {
      label: 'Original · {{language}}',
      plain: 'Original',
      hint: 'Traduit automatiquement avant l’envoi ; le client ne voit que la traduction ci-dessus',
      hide: 'Masquer l’original',
      show: 'Afficher l’original',
    },
    sentText: 'Texte envoyé',
    translation: {
      label: 'Traduction',
      fromInto: 'Traduit du {{language}} vers le {{target}}',
      into: 'Traduit en {{target}}',
      titleLabel: 'Traduction : {{title}}',
      titleFromInto: 'Traduit du {{language}} vers le {{target}} : {{title}}',
      pending: 'Traduction…',
      failed: 'Ce message n’a pas pu être traduit',
      hide: 'Masquer la traduction',
      show: 'Afficher la traduction',
      translateInto: 'Traduire en {{language}}',
      translate: 'Traduire',
      translateTitle: 'Traduire le titre en {{language}}',
      otherLanguage: 'Choisir une langue cible',
      menuLabel: 'Traduire en',
      translated: 'Traduit',
      original: 'Original',
      retry: 'Traduire à nouveau',
      translateFailed: 'Impossible de traduire. Réessayez plus tard.',
      noneNeeded: 'Déjà en {{language}} : rien à traduire.',
      noneNeededAny: 'Rien à traduire.',
    },
    timeline: {
      label: 'Chronologie',
      issueComment: 'Commentaire sur {{label}}',
      issueCommenter: 'Quelqu’un sur {{platform}}',
      customerOnly: 'Uniquement les messages avec le client',
      showAll: 'Afficher tous les messages',
      more: 'Actions sur le message',
      copyLink: 'Copier le lien du message',
      linkCopied: 'Lien du message copié',
      copyMessage: 'Copier le message',
      flag: 'Signaler comme erroné',
      flagged: 'Signalé comme erroné ; cela compte contre l’envoi direct',
      flaggedMark: 'Signalé comme erroné',
      unflag: 'Retirer le signalement',
      unflagged: 'N’est plus signalé comme erroné',
      older: 'Charger les entrées précédentes',
      olderFailed: 'Impossible de charger les entrées précédentes.',
      description: 'Description',
      customerMessage: 'Message du client',
      repliedOn: 'Réponse sur #{{number}}',
      recordedBy: 'Saisi par {{name}}',
      form: { name: 'Nom', email: 'E-mail', company: 'Entreprise' },
      reply: 'Réponse',
      replyManual: 'Réponse consignée',
      note: 'Note interne',
      system: 'Système',
      agent: 'Agent',
      agents: {
        triage: 'Tri des tickets',
        investigation: 'Enquête sur les tickets',
        reply: 'Réponse automatique',
      },
      customer: 'Client',
      someone: 'Quelqu’un',
    },
    activity: {
      pausedReason: 'Motif : {{reason}}',
      created: '{{actor}} a créé le ticket',
      statusChanged: '{{actor}} a changé le statut : {{from}} → {{to}}',
      substatusChanged: '{{actor}} a changé le statut : {{from}} → {{to}}',
      priorityChanged: '{{actor}} a changé la priorité : {{from}} → {{to}}',
      assigned: '{{actor}} a changé le responsable : {{from}} → {{to}}',
      unassigned: '{{actor}} a retiré le responsable {{from}}',
      tagsAdded: '{{actor}} a ajouté les étiquettes {{names}}',
      tagsRemoved: '{{actor}} a retiré les étiquettes {{names}}',
      participantsAdded: '{{actor}} a ajouté les participants {{names}}',
      participantsRemoved: '{{actor}} a retiré les participants {{names}}',
      serviceChanged: '{{actor}} a changé le service : {{from}} → {{to}}',
      titleChanged: '{{actor}} a renommé le ticket',
      titleFrom: 'Avant : {{title}}',
      titleTo: 'Maintenant : {{title}}',
      descriptionChanged: '{{actor}} a modifié la description',
      fallback: '{{actor}} a mis à jour le ticket',
      none: 'aucun',
      separator: ', ',
      taskRef: '{{number}} « {{title}} »',
      taskRefTitle: '« {{title}} »',
      taskLinked: '{{actor}} a lié la tâche {{task}}',
      taskUnlinked: '{{actor}} a délié la tâche {{task}}',
      taskStatusChanged:
        '{{actor}} a déplacé la tâche {{task}} : {{from}} → {{to}}',
      taskDeleted: '{{actor}} a supprimé la tâche {{task}}',
      approvalSubmitted:
        '{{actor}} a soumis l’approbation {{number}} ({{detail}}) à {{approver}}',
      approvalSubmittedNoApprover:
        '{{actor}} a soumis l’approbation {{number}} ({{detail}})',
      approvalApproved: '{{actor}} a approuvé {{number}} ({{detail}})',
      approvalRejected: '{{actor}} a rejeté {{number}} ({{detail}})',
      approvalWithdrawn: '{{actor}} a retiré {{number}} ({{detail}})',
      approvalDetailAmount: '{{item}}, {{amount}}',
      customerActor: '{{name}} (client)',
      customerResolved: '{{actor}} l’a marqué comme résolu',
      viaAgent: '(en acceptant la suggestion de l’Agent)',
      autoReply: 'Réponse automatique',
      autoReplyInSentence: 'réponse automatique',
      autoReplyUsed: '{{reply}} utilisée',
      autoReplyEdited: '{{reply}} modifiée',
      draftedByAgent: 'Rédigé par l’Agent',
      sentByAgent: 'Envoyé par l’IA',
      assignedByRule:
        'Assigné à {{to}} par la règle d’assignation « {{rule}} »',
      assignedByRuleNoName: 'Assigné à {{to}} par une règle d’assignation',
      autoClosed:
        'Fermé automatiquement après {{days}} jours sans réponse du client',
      taskReturned:
        'La tâche {{task}} est terminée ; le ticket repasse en cours',
      taskReturnedSame: 'La tâche {{task}} est terminée',
    },
    composer: {
      replyTo: 'Envoyer à',
      replyThrough: '{{channel}} de #{{number}}',
      replyViaWhy: 'là où le client a écrit en dernier',
      chatFileTooLarge:
        'Les fichiers de plus de {{size}} ne sont pas envoyés sur {{channel}} : le client voit une note indiquant que certaines pièces jointes n’ont pas été envoyées.',
      teamsFiles:
        'Les images PNG, JPEG et GIF statiques jusqu’à {{size}} et 1024 × 1024 pixels peuvent être intégrées. Les autres fichiers ne sont envoyés sous forme de liens SharePoint qu’après qu’un administrateur a accordé l’accès au site du canal et que l’équipe a accepté l’application mise à jour. Les fichiers qui ne peuvent pas être envoyés restent ici et leur nombre est signalé au client.',
      wechatFileMessages:
        'Chaque fichier part sur WeChat dans son propre message et consomme l’un des cinq messages autorisés jusqu’à ce que le client écrive à nouveau. Les fichiers en trop sont comptés dans la réponse.',
      topicClosed:
        'Le sujet {{channel}} de ce ticket est fermé : une réponse ne peut donc pas atteindre le client. Consignez-la dans une note ; une fois le sujet rouvert dans {{channel}} et le client y ayant écrit, vous pourrez répondre à nouveau.',
      feishuLargeImage:
        'Les images de plus de {{size}} ne tiennent pas dans un message Feishu : elles le suivent comme fichiers séparés.',
      replyUnavailable:
        'Le client ne peut pas voir ce ticket : une réponse ne lui parviendrait pas. Utilisez plutôt une note interne.',
      windowClosed: {
        whatsapp:
          'Limite de WhatsApp : passé {{hours}} heures après le dernier message du client, seuls des modèles approuvés peuvent être envoyés. Envoyez un modèle pour le joindre ; dès qu’il écrit à nouveau, vous pourrez répondre.',
        wechat:
          'Limite du service client WeChat : passé {{hours}} heures après le dernier message du client, il n’est plus possible de répondre. Dès qu’il écrit à nouveau, vous pourrez répondre.',
      },
      messagesUsed:
        'Limite du service client WeChat : cinq messages au plus jusqu’à ce que le client écrive à nouveau, et ils sont épuisés. Dès qu’il écrit à nouveau, vous pourrez répondre.',
      groupRemoved:
        'Le groupe {{channel}} d’où vient ce ticket a été supprimé : une réponse ne peut donc pas atteindre le client. Consignez-la dans une note ; une fois le bot de retour dans le groupe et celui-ci à nouveau associé, les nouveaux messages ouvriront de nouveaux tickets.',
      mailboxDisabled:
        'La boîte mail de support « {{name}} » est désactivée : une réponse ne peut donc pas atteindre le client. Rédigez une note, ou réactivez la boîte mail dans ses paramètres.',
      channelOff:
        'Le canal de ce ticket, {{channel}}, est désactivé : une réponse ne peut donc pas atteindre le client. Rédigez une note, ou réactivez le canal dans ses paramètres.',
      apiRevoked:
        'Toutes les clés d’API de cette entreprise ont été révoquées : une réponse ne peut donc pas atteindre le client. Rédigez une note, ou créez une nouvelle clé dans les paramètres de l’API.',
      label: 'Rédiger une réponse ou une note',
      close: 'Fermer',
      heading: {
        reply: 'Répondre à {{name}}',
      },
      draftWaiting: 'La réponse automatique a un brouillon prêt',
      handoffWaiting: 'La réponse automatique a transmis ceci à un collègue',
      modes: {
        reply: 'Répondre',
        note: 'Note interne',
      },
      placeholder: {
        reply: 'Répondre au client…',
        note: 'Rédiger une note interne…',
      },
      hint: {
        replyPortal: 'Le client voit ceci',
        note: 'Le client ne verra pas ceci',
      },
      send: {
        reply: 'Répondre',
        replyAndPause: 'Répondre et {{name}}',
        replyAndComplete: 'Répondre et résoudre',
        replyAndClose: 'Répondre et fermer',
        more: 'Autres façons de répondre',
        note: 'Ajouter une note interne',
      },
      count: '{{count}} / {{max}}',
      failed: 'Non envoyé. Votre texte est conservé ; réessayez.',
      stateChanged:
        'Le statut du ticket vient de changer : rien n’a été envoyé.',
      repliedAndPaused: 'Réponse envoyée ; ticket passé à « {{name}} »',
      repliedAndCompleted: 'Réponse envoyée ; ticket résolu',
      repliedAndClosed: 'Réponse envoyée ; ticket fermé',
    },
    transitions: {
      pause: 'Mettre en pause',
      resume: 'Reprendre',
      complete: 'Terminer',
      reopen: 'Rouvrir',
      wake: 'Reprendre à l’échéance',
      customerReplied: 'Reprendre à la réponse du client',
      changeOpenSubstatus: 'Changer le statut',
      changePausedSubstatus: 'Changer le statut',
      changeDoneSubstatus: 'Changer le statut',
      autoClose: 'Fermé faute de réponse',
      taskReturned: 'Repris après la fin de la tâche',
      customerResolved: 'Résolu par le client',
    },
    lifecycle: {
      auto: 'Automatique : {{label}}',
      created: 'Créé',
      moved: 'Ticket passé à « {{status}} »',
      blockers: {
        TICKET_HANDLE_DENIED: 'Vous ne pouvez pas traiter ce ticket.',
        fallback: 'Impossible pour le moment.',
      },
      reopenUntil: 'Une réponse du client le rouvre jusqu’au {{time}}',
      pausedUntilTitle: 'Reporter jusqu’au',
      pausedReason: 'Motif',
      pausedReasonHint: 'Facultatif ; seule votre équipe peut le voir',
      pausedUntilDate: 'Date',
      pausedUntilTime: 'Heure',
      pausedUntilRequired: 'Choisissez la date et l’heure de fin de pause',
      pausedUntilPast: 'Choisissez un moment dans le futur',
      pauseConfirm: 'Reporter',
    },
    customer: {
      left: 'Parti',
      defaultService: 'Service par défaut',
      chooseService: 'Choisir un service',
      changeService: 'Changer',
      expired: 'Terminé le {{date}}. Le SLA suit toujours ce service.',
      serviceOption: '{{name}} · se termine le {{date}}',
    },
    empty: {
      title: 'Aucun ticket pour l’instant',
      noOpen: 'Aucun ticket ouvert',
      description:
        'Les tickets que les clients soumettent sur le portail, ou que vous saisissez, apparaissent ici.',
      companyTitle: 'Aucun ticket pour cette entreprise pour l’instant',
      companyDescription:
        'Créez un ticket pour consigner la demande de cette entreprise.',
    },
    error: {
      notFound: 'Ce ticket n’existe pas ou a été supprimé.',
    },
    tasks: {
      title: 'Tâches',
      add: 'Ajouter une tâche',
      new: 'Nouvelle tâche',
      fromIntegration: 'Depuis une intégration',
      githubFollow: 'Lier une issue ou une pull request',
      githubOpen: 'Nouvelle issue',
      notConnected: 'Non connecté',
      link: 'Lier une tâche existante',
      empty: 'Aucune tâche liée.',
      failed: 'Impossible de charger les tâches.',
      linkTitle: 'Lier une tâche existante',
      task: 'Tâche',
      taskPlaceholder: 'Rechercher par titre de tâche…',
      taskRequired: 'Choisissez au moins une tâche',
      linked: 'Tâche {{number}} « {{title}} » liée',
      linkedMany: '{{count}} tâches liées',
      unlinked: 'Tâche {{number}} « {{title}} » déliée',
      copyLink: 'Copier le lien de la tâche',
      linkCopied: 'Lien de la tâche copié',
      unlinkAction: 'Délier',
      unlinkConfirm: 'Délier la tâche {{number}} « {{title}} » ?',
      markDone: 'Marquer « {{title}} » comme terminée',
      markNotDone: 'Marquer « {{title}} » comme non terminée',
      completeHint: 'Marquer comme terminée',
      reopenHint: 'Marquer comme non terminée',
      unlinkFailed: 'La tâche n’a pas pu être déliée. Réessayez plus tard.',
      linkFailed: 'La tâche n’a pas pu être liée. Réessayez plus tard.',
    },
  },

  tasks: {
    unlinkConfirm: {
      description:
        'La tâche et le ticket sont tous deux conservés ; seul le lien entre eux disparaît. Ils peuvent être liés à nouveau.',
      confirm: 'Délier',
      keep: 'Garder le lien',
    },
    numberLabel: 'T-{{number}}',
    title: 'Tâches',
    description: 'Vos tâches et celles de tous, traitées par échéance.',
    views: {
      label: 'Vues des tâches',
      mine: 'Mes tâches',
      all: 'Non terminées',
      done: 'Terminées',
    },
    sorts: {
      label: 'Trier',
      'dueAt:asc': 'Échéance la plus proche',
      'updatedAt:desc': 'Dernière mise à jour',
      'createdAt:desc': 'Plus récentes d’abord',
    },
    new: 'Nouvelle tâche',
    platforms: {
      linear: {
        name: 'Linear',
        followItem: 'Lier une issue',
        openItem: 'Nouvelle issue',
        followTitle: 'Suivre une issue Linear',
        openTitle: 'Nouvelle issue Linear',
        followHint:
          'Son titre, sa description et son statut viennent de Linear. Le responsable, l’échéance et les tickets restent ici.',
        openNoFiles:
          'Une nouvelle issue Linear n’accepte pas de fichiers : ajoutez-les sur Linear une fois l’issue ouverte.',
        linkLabel: 'Lien de l’issue',
        linkPlaceholder:
          'Collez un lien d’issue Linear ou un ID tel que {{example}}',
        createLabel: 'Équipe Linear',
        createPlaceholder: 'Clé de l’équipe, par exemple ENG',
        repoInvalid: 'Saisissez la clé de l’équipe, par exemple ENG.',
        repoNotFound:
          'Cette équipe n’existe pas sur Linear, ou la clé d’API n’y a pas accès.',
        statusFrom:
          'L’état terminé suit Linear : la tâche est terminée quand son issue est terminée ou annulée',
        failed:
          'Cette issue n’existe pas sur Linear, ou la clé d’API n’y a pas accès. La tâche reste en l’état jusqu’à ce qu’elle y ait accès.',
        openOn: 'Ouvrir sur Linear',
        copyLink: 'Copier le lien Linear',
        linkCopied: 'Lien Linear copié',
        followsHint:
          'Son titre, sa description et son statut viennent de Linear.',
        followPlaceholder:
          'Collez un lien d’issue Linear ou un ID tel que {{example}}, Entrée pour créer',
        openPlaceholder: 'Titre de la nouvelle issue Linear, Entrée pour créer',
      },
      jira: {
        name: 'Jira',
        followItem: 'Lier un élément de travail',
        openItem: 'Nouvel élément de travail',
        followTitle: 'Suivre un élément de travail Jira',
        openTitle: 'Nouvel élément de travail Jira',
        followHint:
          'Son titre, sa description et son statut viennent de Jira. Le responsable, l’échéance et les tickets restent ici.',
        openNoFiles:
          'Un nouvel élément de travail Jira n’accepte pas de fichiers : ajoutez-les sur Jira une fois l’élément ouvert.',
        linkLabel: 'Lien de l’élément de travail',
        linkPlaceholder:
          'Collez un lien d’élément de travail Jira ou une clé telle que {{example}}',
        createLabel: 'Projet Jira',
        createPlaceholder: 'Clé du projet, par exemple SUP',
        repoInvalid: 'Saisissez la clé du projet, par exemple SUP.',
        repoNotFound:
          'Ce projet n’existe pas sur Jira, ou le compte ne peut pas le voir.',
        statusFrom:
          'L’état terminé suit Jira : la tâche est terminée quand son élément de travail atteint un statut de la catégorie Terminé',
        failed:
          'Cet élément de travail n’existe pas sur Jira, ou le compte ne peut pas le voir. La tâche reste en l’état jusqu’à ce qu’il puisse le voir.',
        openOn: 'Ouvrir sur Jira',
        copyLink: 'Copier le lien Jira',
        linkCopied: 'Lien Jira copié',
        followsHint:
          'Son titre, sa description et son statut viennent de Jira.',
        followPlaceholder:
          'Collez un lien d’élément de travail Jira ou une clé telle que {{example}}, Entrée pour créer',
        openPlaceholder:
          'Titre du nouvel élément de travail Jira, Entrée pour créer',
      },
      studio: {
        name: 'NocoStudio',
        followItem: 'Suivre une issue existante',
        openItem: 'Nouvelle issue',
        followTitle: 'Suivre une issue NocoStudio',
        openTitle: 'Nouvelle issue NocoStudio',
        followHint:
          'Le titre, la description et le statut viennent de NocoStudio ; le responsable, l’échéance et les tickets liés restent ici.',
        openNoFiles: 'Une nouvelle issue NocoStudio n’accepte pas de fichiers.',
        linkLabel: 'Lien de l’issue',
        linkPlaceholder:
          'Collez un lien ou un ID d’issue NocoStudio (par exemple PM-123)',
        createLabel: 'Projet NocoStudio',
        createPlaceholder: 'Choisissez un projet',
        repoInvalid: 'Choisissez un projet.',
        repoNotFound:
          'Ce projet n’existe pas sur NocoStudio, ou la clé ne peut pas le voir.',
        statusFrom:
          'L’état terminé suit NocoStudio : la tâche est terminée dès que son issue est terminée ou annulée',
        failed:
          'Cette issue n’existe pas sur NocoStudio, ou la clé ne peut pas la voir. La tâche reste en l’état jusqu’à ce qu’elle puisse être relue.',
        openOn: 'Ouvrir dans NocoStudio',
        copyLink: 'Copier le lien NocoStudio',
        linkCopied: 'Lien NocoStudio copié',
        followsHint:
          'Le titre, la description et le statut viennent de NocoStudio.',
        followPlaceholder:
          'Collez un lien ou un ID d’issue NocoStudio (par exemple PM-123), puis appuyez sur Entrée',
        openPlaceholder:
          'Titre de la nouvelle issue NocoStudio, puis appuyez sur Entrée',
      },
    },
    external: {
      comments: {
        title: 'Commentaires sur {{platform}}',
        titleCount: 'Commentaires sur {{platform}} ({{count}})',
        empty: 'Aucun commentaire pour l’instant.',
        loadFailed: 'Impossible de charger les commentaires.',
        someone: 'Quelqu’un',
        more: 'Afficher {{count}} de plus',
        fewer: 'Afficher moins',
      },
      statusFromGithub:
        'L’état terminé suit GitHub : la tâche est terminée quand son issue est fermée ou sa pull request fusionnée',
      linkLabel: 'Lien de l’issue ou de la pull request',
      linkPlaceholder:
        'Collez un lien d’issue ou de pull request GitHub, ou un ID tel que owner/repo#12',
      createLabel: 'Dépôt GitHub',
      createPlaceholder: 'propriétaire/dépôt',
      open: 'Ouvrir sur GitHub',
      copyLink: 'Copier le lien GitHub',
      linkCopied: 'Lien GitHub copié',
      unlink: 'Ne plus suivre',
      unlinkConfirm: {
        title: 'Ne plus suivre {{key}} ?',
        description:
          'La tâche devient une tâche ordinaire et garde son titre, sa description et son état terminé ou non tels qu’ils sont. Elle ne suit plus {{platform}} et peut être modifiée ici. {{key}} n’est pas modifié sur {{platform}}.',
        keep: 'Continuer à suivre',
      },
      syncedAt: 'Lu {{time}}',
      assignedTo: 'Assignée à {{name}}',
      failed:
        'GitHub n’affiche plus cette issue ou pull request, ou le jeton ne peut pas la voir. La tâche reste en l’état jusqu’à ce qu’il le puisse.',
      followsHint:
        'Son titre, sa description et son statut viennent de GitHub.',
      from: 'De {{name}}',
      errors: {
        GITHUB_NOT_FOUND:
          'GitHub n’a aucune issue ou pull request de ce type visible par le jeton.',
        GITHUB_UNREACHABLE:
          'Impossible de joindre GitHub. Réessayez plus tard.',
        GITHUB_REFUSED:
          'GitHub a refusé : le jeton n’a pas accès à ce dépôt, ou n’a pas accès à ses issues ou pull requests.',
        GITHUB_NOT_CONNECTED: 'GitHub n’est plus connecté.',
        LINEAR_NOT_CONNECTED: 'Linear n’est plus connecté.',
        LINEAR_NOT_FOUND:
          'Cette issue n’existe pas sur Linear, ou la clé d’API n’y a pas accès.',
        LINEAR_UNREACHABLE:
          'Impossible de joindre Linear. Réessayez plus tard.',
        LINEAR_REFUSED:
          'Linear a refusé : la clé d’API n’a pas accès à cette équipe ou à cette issue.',
        JIRA_NOT_CONNECTED: 'Jira n’est plus connecté.',
        JIRA_NOT_FOUND:
          'Cet élément de travail n’existe pas sur Jira, ou le compte ne peut pas le voir.',
        JIRA_UNREACHABLE: 'Impossible de joindre Jira. Réessayez plus tard.',
        JIRA_REFUSED:
          'Jira a refusé : le compte ne peut pas voir ce projet ou cet élément de travail, ou n’est pas autorisé à en créer.',
        STUDIO_NOT_CONNECTED: 'NocoStudio est déconnecté.',
        STUDIO_NOT_FOUND:
          'Cette issue n’existe pas sur NocoStudio, ou la clé ne peut pas la voir.',
        STUDIO_UNREACHABLE:
          'Impossible de joindre NocoStudio. Réessayez plus tard.',
        STUDIO_REFUSED:
          'NocoStudio a refusé : la clé ne peut pas voir le projet ou l’issue, ou n’est pas autorisée à créer des issues.',
        STUDIO_OWNER_REQUIRED:
          'Personne sur NocoStudio n’a l’e-mail du responsable de la tâche : la nouvelle issue n’a donc pas de responsable. Définissez un responsable par défaut dans Intégrations › NocoStudio.',
        EXTERNAL_ALREADY_LINKED:
          'Une autre tâche suit déjà cette issue ou pull request.',
        INVALID_INPUT:
          'Cela ne ressemble ni à une issue, ni à une pull request, ni à un dépôt.',
        failed: 'L’opération n’a pas abouti. Réessayez plus tard.',
      },
    },
    quickCreate: {
      placeholder: 'Titre de la tâche, Entrée pour créer',
      followPlaceholder:
        'Collez un lien d’issue ou de pull request GitHub, ou un ID tel que owner/repo#12, Entrée pour créer',
      openPlaceholder: 'Titre de la nouvelle issue GitHub, Entrée pour créer',
      descriptionPlaceholder: 'Ajouter une description…',
      ticketPlaceholder: 'Lier des tickets…',
    },
    status: {
      todo: 'Non terminée',
      done: 'Terminée',
      all: 'Tous les statuts',
    },
    due: {
      overdue: 'En retard',
      week: 'Échéance sous 7 jours',
      none: 'Sans échéance',
    },
    integration: { none: 'Aucune intégration' },
    owner: { placeholder: 'Rechercher des personnes…' },
    fields: {
      number: 'Numéro',
      title: 'Titre',
      description: 'Description',
      owner: 'Responsable',
      integration: 'Intégration',
      dueAt: 'Échéance',
      status: 'Statut',
      tickets: 'Tickets liés',
      createdBy: 'Créée par',
      createdAt: 'Créée',
      completedAt: 'Terminée',
      updatedAt: 'Mise à jour',
    },
    ticketsMore: '+{{count}}',
    resetSort: 'Trier à nouveau par échéance',
    empty: {
      title: 'Aucune tâche pour l’instant',
      description: 'Créez une tâche pour confier un suivi à un collègue.',
      mineTitle: 'Vous n’avez encore aucune tâche',
      mineDescription: 'Les tâches qui vous sont assignées s’affichent ici.',
      doneTitle: 'Rien de terminé pour l’instant',
      doneDescription: 'Les tâches cochées s’affichent ici.',
      todoTitle: 'Rien à faire',
      mineTodoDescription: 'Tout ce qui vous est assigné est terminé.',
      showDone: 'Afficher les terminées',
      todoDescription: 'Les tâches terminées sont sous « Tous les statuts ».',
      allTodoDescription: 'Toutes les tâches sont terminées.',
      showAll: 'Afficher tous les statuts',
    },
    form: {
      newTitle: 'Nouvelle tâche',
      drafted:
        'L’assistant a rédigé ceci. Vérifiez-le et modifiez-le avant de le créer ; rien n’est créé avant.',
      editTitle: 'Modifier la tâche',
      titleRequired: 'Saisissez un titre',
      ownerRequired: 'Choisissez un responsable',
      followTitle: 'Suivre une issue ou une pull request GitHub',
      openTitle: 'Nouvelle issue GitHub',
      openNoFiles:
        'Une nouvelle issue GitHub n’accepte pas de fichiers : ajoutez-les sur GitHub une fois l’issue ouverte.',
      alreadyFollowed: '{{number}} suit déjà cette issue ou pull request.',
      linkTaken: 'Lier {{number}} à ce ticket',
      takenOnTicket: 'Elle est déjà liée à ce ticket.',
      issueRequired: 'Collez un lien vers une issue ou une pull request',
      assignee: 'Assigner sur {{platform}}',
      assigneeNone: 'Non assignée',
      assigneeWaiting: 'Choisissez d’abord la destination de l’issue',
      followHint:
        'Son titre, sa description et son statut viennent de GitHub. Le responsable, l’échéance et les tickets restent ici.',
      linkedTicket: 'Ticket lié',
      createFailed: 'La tâche n’a pas pu être créée. Réessayez plus tard.',
      discardTitle: 'Abandonner cette tâche ?',
      discardDescription: 'Ce que vous avez saisi sera perdu.',
    },
    dueInput: {
      date: 'Date',
      time: 'Heure',
      datePlaceholder: 'Sans échéance',
      dateRequired: 'Choisissez une date',
      timeRequired: 'Saisissez une heure',
      clearTime: 'Sans heure : échéance en fin de journée',
      past: 'Cette heure est passée ; la tâche apparaîtra en retard.',
      clear: 'Effacer',
      done: 'OK',
    },
    duePopover: {
      title: 'Modifier l’échéance',
      saved: 'Échéance de la tâche {{number}} « {{title}} » mise à jour',
      cleared: 'Échéance de la tâche {{number}} « {{title}} » effacée',
      failed: 'L’échéance n’a pas pu être enregistrée. Réessayez plus tard.',
    },
    created: 'Tâche {{number}} « {{title}} » créée',
    saved: 'Tâche {{number}} « {{title}} » enregistrée',
    deleted: 'Tâche {{number}} « {{title}} » supprimée',
    alreadyDeleted: 'La tâche {{number}} « {{title}} » a déjà été supprimée.',
    error: {
      notFound: 'Cette tâche n’existe pas ou a été supprimée.',
      ticketNotFound: 'Ce ticket n’existe pas ou a été supprimé.',
      ticketGoneNamed:
        'Le ticket {{number}} n’existe plus. Retirez-le et réessayez.',
      ticketDenied: 'Vous ne pouvez pas modifier ce ticket.',
      ticketDeniedNamed:
        'Vous ne pouvez pas modifier le ticket « {{number}} ».',
      deleteFailed: 'La tâche n’a pas pu être supprimée. Réessayez plus tard.',
    },
    detail: {
      title: 'Tâche',
      noDescription: 'Aucune description. Double-cliquez pour en ajouter une.',
      noDescriptionReadOnly: 'Aucune description.',
      readOnly: 'Vous pouvez seulement consulter cette tâche.',
      editTitle: 'Modifier le titre',
      editDescription: 'Modifier la description',
      titleRequired: 'Saisissez un titre',
    },
    cards: {
      properties: 'Détails',
      description: 'Description',
      tickets: 'Tickets liés',
    },
    transitions: {
      complete: 'Terminer',
      reopen: 'Rouvrir',
    },
    lifecycle: {
      moved: 'Tâche {{number}} « {{title}} » passée à « {{status}} »',
      undo: 'Annuler',
      created: 'Créée',
      unavailable: 'Impossible pour le moment.',
    },
    links: {
      add: 'Lier un ticket',
      dialogTitle: 'Lier un ticket',
      ticket: 'Ticket',
      ticketPlaceholder: 'Rechercher par numéro ou titre…',
      ticketRequired: 'Choisissez un ticket',
      confirm: 'Lier',
      added: '« {{number}} » lié',
      addedMany: '{{count}} tickets liés',
      notLinked: '{{numbers}} non liés : {{reason}}',
      removed: '« {{number}} » délié',
      unlink: 'Délier « {{number}} »',
      unlinkConfirm: 'Délier le ticket « {{number}} » ?',
      empty: 'Aucun ticket lié.',
      failed: 'Le ticket n’a pas pu être lié. Réessayez plus tard.',
      unlinkFailed: 'Le ticket n’a pas pu être délié. Réessayez plus tard.',
    },
    delete: {
      title: 'Supprimer la tâche « {{title}} » ?',
      description:
        'Ses notes et son historique sont supprimés avec elle ; les tickets liés consignent la suppression. Cette action est irréversible.',
    },
    composer: {
      label: 'Rédiger un commentaire',
      placeholder: 'Rédigez un commentaire, @ pour mentionner un collègue…',
      send: 'Commenter',
      failed:
        'Le commentaire n’a pas été publié ; votre texte est conservé. Réessayez.',
    },
    timeline: {
      label: 'Historique',
      empty: 'Aucun historique pour l’instant.',
      note: 'Commentaire',
    },
    activity: {
      created: '{{actor}} a créé la tâche',
      titleChanged: '{{actor}} l’a renommée',
      descriptionChanged: '{{actor}} a modifié la description',
      ownerChanged: '{{actor}} a changé le responsable : {{from}} → {{to}}',
      dueChanged: '{{actor}} a fixé l’échéance au {{to}}',
      dueCleared: '{{actor}} a effacé l’échéance',
      statusChanged: '{{actor}} a changé le statut : {{from}} → {{to}}',
      ticketLinked: '{{actor}} a lié le ticket {{number}}',
      ticketUnlinked: '{{actor}} a délié le ticket {{number}}',
      externalLinked: '{{actor}} a lié l’issue {{platform}} {{key}}',
      externalUnlinked: '{{actor}} ne suit plus l’issue {{platform}} {{key}}',
      externalLinkedPull:
        '{{actor}} a lié la pull request {{platform}} {{key}}',
      externalUnlinkedPull:
        '{{actor}} ne suit plus la pull request {{platform}} {{key}}',
      externalTitle:
        '{{actor}} a repris le nouveau titre depuis GitHub : « {{to}} »',
      externalDescription: '{{actor}} a repris la description depuis GitHub',
      fallback: '{{actor}} a mis à jour la tâche',
    },
  },

  userRoleScopes: { customerPortal: 'Portail client', customer: 'Client' },
  portal: {
    closed: {
      title: 'Le portail de support est indisponible',
      description:
        'L’équipe de support l’a fermé pour le moment. Vos tickets et votre compte sont conservés, et vous pourrez continuer à sa réouverture.',
    },
    header: { title: 'Portail de support', accountMenu: 'Menu du compte' },
    account: {
      menu: 'Compte et mot de passe',
      signOut: 'Se déconnecter',
      signingOut: 'Déconnexion…',
      signOutFailed: 'Impossible de se déconnecter. Réessayez.',
    },
    loadFailed: 'Impossible de charger. Vérifiez votre connexion et réessayez.',
    retry: 'Réessayer',
    back: 'Retour',
    list: {
      greeting: {
        morning: 'Bonjour, {{name}}',
        afternoon: 'Bon après-midi, {{name}}',
        evening: 'Bonsoir, {{name}}',
      },
      waitingCount: 'Tickets en attente de votre réponse : {{count}}.',
      overview: 'Mes tickets',
      overviewAll: 'Tous les tickets',
      services: {
        title: 'Services de support',
        none: 'Aucun service en vigueur',
        from: 'À partir du {{date}}',
        until: 'Jusqu’au {{date}}',
      },
      unread: 'Nouvelle réponse',
      descriptionNoCompany:
        'Signalez vos problèmes ici et suivez leur avancement.',
      tabs: {
        label: 'Vues des tickets',
        mine: 'Les miens',
        company: 'Ceux de mon entreprise',
      },
      new: 'Nouveau ticket',
      status: { all: 'Tous' },
      submitter: {
        label: 'Demandeur',
        search: 'Rechercher des demandeurs',
        none: 'Aucun demandeur correspondant',
      },
      sort: {
        label: 'Trier',
        activity: 'Activité la plus récente',
        created: 'Soumis récemment',
      },
      sharingOff: 'Votre entreprise ne partage plus les tickets',
      empty: {
        title: 'Aucun ticket pour l’instant',
        description:
          'En cas de problème, soumettez un ticket ici et nous reviendrons vers vous.',
      },
      noResults: 'Aucun ticket ne correspond',
      clear: 'Effacer les filtres',
    },
    status: {
      inProgress: 'En cours',
      waitingForYou: 'En attente de votre part',
      resolved: 'Résolu',
      closed: 'Fermé',
    },
    new: {
      title: 'Nouveau ticket',
      fieldTitle: 'Objet',
      fieldDescription: 'Comment pouvons-nous vous aider ?',
      fieldImpact: 'Impact',
      impactNone: 'Je ne sais pas',
      impactHint: 'Cela nous aide à évaluer l’urgence.',
      create: 'Créer',
      creating: 'Création…',
      titleRequired: 'Saisissez un objet',
      descriptionRequired: 'Décrivez le problème',
      tooLong: '{{max}} caractères au maximum',
      failed: 'Le ticket n’a pas pu être créé. Réessayez plus tard.',
      noService:
        'Impossible de soumettre des tickets pour le moment. Veuillez contacter l’équipe qui assure votre support.',
      created: 'Ticket {{number}} créé',
      discardTitle: 'Abandonner ce ticket ?',
      discardDescription: 'Ce que vous avez saisi sera perdu.',
      keepEditing: 'Continuer la saisie',
      discard: 'Abandonner',
    },
    ticket: {
      title: 'Ticket',
      details: 'Détails',
      submittedBy: 'Soumis par',
      submittedAt: 'Soumis',
      lastActivity: 'Dernière mise à jour',
      support: 'Support · {{name}}',
      agent: 'Assistant IA',
      notFound: 'Ce ticket n’existe pas, ou vous ne pouvez pas le consulter.',
      conversation: 'Conversation',
      reopensOnReplyNote:
        'Ce ticket est terminé. Si le problème persiste, répondez dans un délai de {{remaining}} et il sera rouvert.',
      closedNote:
        'Ce ticket est terminé et on ne peut plus y répondre. Si vous avez encore besoin d’aide, ouvrez un nouveau ticket.',
      mergedNoteBefore: 'Ce ticket a été fusionné dans ',
      mergedNoteAfter: '. Veuillez poursuivre la conversation là-bas.',
      mergedElsewhere:
        'Ce ticket a été fusionné dans #{{number}}. Le support continue là-bas et vous contactera par le même moyen que ce ticket, par exemple par e-mail.',
      autoClosedNote:
        'Ce ticket a été fermé automatiquement faute de nouvelles de votre part ; les réponses sont désactivées. Si vous avez encore besoin d’aide, ouvrez un nouveau ticket.',
      newTicket: 'Nouveau ticket',
      older: 'Charger les messages précédents',
      olderFailed: 'Impossible de charger les messages précédents.',
    },
    composer: {
      label: 'Rédiger une réponse',
      placeholder: 'Rédigez une réponse…',
      send: 'Envoyer',
      failed:
        'Votre réponse n’a pas été envoyée ; le texte est conservé. Réessayez.',
      closedMeanwhile:
        'Le ticket vient d’être fermé ; votre réponse n’a pas été envoyée.',
      unsentLabel: 'Votre réponse non envoyée',
      copyUnsent: 'Copier la réponse',
    },
    resolve: {
      action: 'Marquer comme résolu',
      title: 'Marquer « {{title}} » comme résolu ?',
      description_one:
        'Le ticket sera marqué comme résolu. Si le problème persiste, répondez dans un délai de {{count}} jour et il sera rouvert.',
      description_other:
        'Le ticket sera marqué comme résolu. Si le problème persiste, répondez dans un délai de {{count}} jours et il sera rouvert.',
      confirm: 'Confirmer',
      cancel: 'Annuler',
      done: '{{number}} « {{title}} » marqué comme résolu',
      failed: 'L’opération n’a pas abouti. Réessayez plus tard.',
      changed: 'Le ticket vient de changer ; il a été actualisé.',
    },
    denied: {
      title:
        'Votre compte ne peut pas utiliser le portail de support pour le moment',
      description: 'Contactez les personnes qui assurent votre support.',
    },
    staffOnly: {
      title: 'Cette page est destinée aux clients',
      description: 'Vous êtes connecté avec un compte de l’équipe.',
      home: 'Aller à l’accueil',
    },
    accountPage: {
      title: 'Compte et mot de passe',
      description: 'Vos identifiants de connexion et votre mot de passe.',
      card: 'Compte',
      cardDescription:
        'Votre équipe de support gère votre nom et votre e-mail.',
      name: 'Nom',
      email: 'E-mail',
      company: 'Entreprise',
    },
    password: {
      card: 'Changer le mot de passe',
      description: 'Les autres appareils sont déconnectés après le changement.',
      current: 'Mot de passe actuel',
      new: 'Nouveau mot de passe',
      newHint: 'Au moins 8 caractères',
      confirm: 'Confirmer le nouveau mot de passe',
      save: 'Enregistrer',
      saving: 'Enregistrement…',
      currentRequired: 'Saisissez votre mot de passe actuel',
      tooShort: 'Utilisez au moins 8 caractères',
      tooLong: 'Utilisez au maximum 128 caractères',
      mismatch: 'Les nouveaux mots de passe ne correspondent pas',
      same: 'Choisissez un mot de passe différent de l’actuel',
      wrongCurrent: 'Le mot de passe actuel est incorrect',
      failed: 'Le mot de passe n’a pas été changé. Réessayez plus tard.',
      saved: 'Mot de passe changé ; les autres appareils sont déconnectés',
    },
  },

  myTickets: {
    title: 'Mes tickets',
    scopes: { unfinished: 'Non terminés', done: 'Terminés', all: 'Tous' },
    role: {
      owner: 'Responsable',
      participant: 'Participant',
    },
    me: { owner: 'Responsable', participant: 'Participant' },
    column: { me: 'Mon rôle' },
    empty: {
      title: 'Rien ne requiert votre attention pour le moment',
      description:
        'Les tickets qui vous sont assignés ou qui vous incluent apparaissent ici.',
    },
  },
  approvals: {
    title: 'Approbations',
    files: {
      draftHint:
        'Ajoutez ou retirez des fichiers dans Modifier ; ils ne peuvent plus être changés après la soumission.',
      submitNote:
        'Les fichiers sont soumis aussi et ne pourront plus être changés ensuite.',
    },
    numberLabel: 'A-{{number}}',
    composer: {
      label: 'Commentaire',
      placeholder: 'Écrire un commentaire…',
      send: 'Commenter',
      failed: 'Le commentaire n’a pas été envoyé. Réessayez.',
      noFiles:
        'Les commentaires d’une approbation n’acceptent pas de fichiers : ajoutez-les en modifiant l’approbation.',
    },
    sorts: {
      label: 'Trier',
      'submittedAt:asc': 'Soumises en premier',
      'submittedAt:desc': 'Soumises en dernier',
      'updatedAt:desc': 'Mises à jour récemment',
      'number:desc': 'Plus récentes',
    },
    views: {
      label: 'Vues des approbations',
      approver: 'Qui me sont assignées',
      mine: 'Créées par moi',
      all: 'Toutes',
    },
    new: 'Nouvelle approbation',
    status: {
      all: 'Tous les statuts',
      draft: 'Brouillon',
      pending: 'En attente',
      approved: 'Approuvé',
      rejected: 'Rejeté',
      withdrawn: 'Retiré',
    },
    items: {
      refund: 'Remboursement',
      discount: 'Remise',
      extendService: 'Prolongation de service',
      outOfScope: 'Support hors périmètre',
      other: 'Autre',
    },
    fields: {
      item: 'Objet',
      ticket: 'Ticket',
      description: 'Description',
      applicant: 'Créée par',
      approver: 'Approbateur',
      owner: 'Responsable',
      status: 'Statut',
      createdAt: 'Créée le',
      submittedAt: 'Soumise le',
      decidedAt: 'Décidée le',
      updatedAt: 'Mise à jour le',
      comment: 'Commentaire',
    },
    empty: {
      approverTitle: 'Aucune approbation ne vous est assignée',
      approverDescription:
        'Les approbations qui vous sont soumises apparaissent ici.',
      pendingTitle: 'Rien ne vous attend',
      pendingDescription:
        'Celles que vous avez décidées sont sous « Tous les statuts ».',
      showAll: 'Afficher tous les statuts',
      mineTitle: 'Vous n’avez lancé aucune approbation',
      mineDescription:
        'Quand un ticket nécessite un remboursement, une remise ou quoi que ce soit au-delà de votre autorité, créez une approbation depuis ce ticket.',
      allTitle: 'Aucune approbation pour l’instant',
      allDescription:
        'Créez une approbation depuis un ticket pour une personne habilitée à décider.',
      noCreate:
        'Créer des approbations nécessite une autorisation ; demandez à un administrateur.',
      noView:
        'Vous ne pouvez pas encore consulter ni créer d’approbations ; demandez à un administrateur.',
    },
    detail: {
      title: 'Approbation',
      noDescription: 'Aucune description.',
      noDescriptionEditable:
        'Aucune description. Double-cliquez pour en ajouter une.',
      editDescription: 'Modifier la description',
      changeTicket: 'Changer le ticket lié',
      changeTicketShort: 'Changer',
      ticketLocked: 'Seul un brouillon peut être déplacé vers un autre ticket.',
      result: 'Décision',
      waiting: 'En attente de {{name}}',
      waitingNoApprover: 'En attente d’une décision',
      withdrawnLine: 'Retirée par {{name}} le {{time}}',
      history: 'Historique',
      info: 'Détails',
      reloadFailed:
        'Impossible d’actualiser ; ce que vous voyez n’est peut-être plus à jour.',
      someone: 'Quelqu’un',
    },
    approverHint: {
      matching: 'Lecture du paramètre des approbateurs…',
      ruleFailed: 'Impossible de lire le paramètre des approbateurs.',
    },
    actions: {
      submit: 'Soumettre pour approbation',
      approve: 'Approuver',
      reject: 'Rejeter',
      withdraw: 'Retirer',
      saveDraft: 'Enregistrer le brouillon',
    },
    submitBlocked: {
      description: 'Ajoutez d’abord une description',
    },
    submitConfirm: {
      title: 'Soumettre l’approbation « {{number}} » ?',
      description:
        'Elle ne peut pas être modifiée tant qu’elle est en attente, mais vous pouvez la retirer.',
      noApprover:
        'Aucun approbateur n’est défini : modifiez l’approbation et choisissez-en un.',
      noDescription: 'Ajoutez d’abord une description.',
      loadFailed: 'Impossible de lire l’approbateur. Réessayez.',
      edit: 'Modifier',
      confirm: 'Soumettre',
    },
    approveDialog: {
      title: 'Approuver « {{number}} »',
    },
    rejectDialog: {
      title: 'Rejeter « {{number}} »',
      reason: 'Motif',
      reasonRequired: 'Saisissez un motif',
    },
    commentTooLong: 'Utilisez au plus {{max}} caractères',
    withdrawConfirm: {
      title: 'Retirer l’approbation « {{number}} » ?',
      description:
        'L’approbateur ne pourra plus l’approuver ni la rejeter. Vous pourrez la modifier et la soumettre à nouveau, ou la supprimer.',
    },
    delete: {
      title: 'Supprimer l’approbation « {{number}} » ?',
      description: 'Une approbation supprimée ne peut pas être restaurée.',
      done: 'Approbation « {{number}} » supprimée',
      gone: 'L’approbation « {{number}} » a déjà été supprimée.',
      notDraft:
        'Cette approbation a été soumise et ne peut plus être supprimée.',
      failed: 'Suppression impossible. Réessayez plus tard.',
    },
    toast: {
      saved: 'Brouillon « {{number}} » enregistré',
      submitted: '« {{number}} » soumise à {{name}}',
      submittedNoName: '« {{number}} » soumise',
      approved: '« {{number}} » approuvée',
      rejected: '« {{number}} » rejetée',
      withdrawn: '« {{number}} » retirée',
      changed: 'L’approbation vient de changer ; elle a été actualisée.',
      linkCopied: 'Lien de l’approbation copié',
    },
    form: {
      newTitle: 'Nouvelle approbation',
      editTitle: 'Modifier l’approbation « {{number}} »',
      ticketRequired: 'Choisissez un ticket',
      itemRequired: 'Choisissez un objet',
      descriptionRequired: 'Ajoutez une description avant de soumettre',
      approverRequired: 'Choisissez un approbateur avant de soumettre',
      approverSelf: 'Vous ne pouvez pas approuver votre propre demande',
      approverInvalid:
        'Cette personne ne peut pas approuver ; choisissez quelqu’un d’autre',
      approverNotConfigured:
        'Choisissez l’un des approbateurs définis pour cet objet',
      itemDisabled: 'Cet objet est désactivé ; choisissez-en un autre',
      ticketPlaceholder: 'Rechercher par numéro ou titre de ticket…',
      itemPlaceholder: 'Choisir un objet',
      approverPlaceholder: 'Rechercher par nom…',
      approverInline: 'Choisir un approbateur',
      descriptionPlaceholder: 'Ajouter une description…',
      noOwner: 'Le ticket n’a pas encore de responsable',
      ownerFromTicket: 'Affiché une fois le ticket choisi',
      ownerLocked: 'Le responsable d’une approbation est celui de son ticket',
      itemsLoading: 'Chargement des objets…',
      itemsFailed: 'Impossible de charger les objets d’approbation.',
      itemDisabledSuffix: '{{name}} (désactivé)',
      notDraft:
        'Cette approbation a été soumise et ne peut plus être modifiée.',
      editForbidden:
        'Seul le demandeur peut modifier un brouillon ou une approbation retirée.',
      forbidden: 'Vous ne pouvez pas modifier cette approbation.',
      ticketDenied: 'Vous ne pouvez pas créer d’approbation sur ce ticket.',
      failed: 'Non enregistré. Réessayez plus tard.',
      discardTitle: 'Abandonner cette approbation ?',
      discardEditTitle: 'Abandonner vos modifications de « {{number}} » ?',
      discardDescription: 'Ce que vous avez saisi sera perdu.',
    },
    error: {
      notFound: 'Cette approbation n’existe pas ou a été supprimée.',
      forbidden: 'Vous ne pouvez pas consulter cette approbation.',
      decideForbidden: 'Vous ne pouvez pas agir sur cette approbation.',
      failed: 'L’opération n’a pas abouti. Réessayez plus tard.',
    },
    history: {
      create: '{{actor}} a créé le brouillon',
      submit: '{{actor}} l’a soumise à {{approver}}',
      submitNoApprover: '{{actor}} l’a soumise',
      approve: '{{actor}} l’a approuvée',
      reject: '{{actor}} l’a rejetée',
      withdraw: '{{actor}} l’a retirée',
      ticketChanged:
        '{{actor}} l’a déplacée vers un autre ticket : {{from}} → {{to}}',
      itemChanged: '{{actor}} a changé l’objet : {{from}} → {{to}}',
      approverChanged: '{{actor}} a changé l’approbateur : {{from}} → {{to}}',
      approverSet: '{{actor}} a défini l’approbateur : {{to}}',
      approverCleared: '{{actor}} a retiré l’approbateur',
      descriptionChanged: '{{actor}} a modifié la description',
      comment: 'Commentaire : {{comment}}',
    },
    card: {
      title: 'Approbations',
      empty: 'Aucune approbation pour l’instant.',
      failed: 'Impossible de charger les approbations.',
      approverLine: 'Approbateur : {{name}}',
      copyLink: 'Copier le lien de l’approbation',
      applicantLine: 'Demandeur : {{name}}',
    },
    lifecycle: {
      created: 'Créée',
      states: {
        draft: 'Brouillon',
        pending: 'En attente',
        approved: 'Approuvé',
        rejected: 'Rejeté',
        withdrawn: 'Retiré',
      },
      transitions: {
        submit: 'Soumettre',
        approve: 'Approuver',
        reject: 'Rejeter',
        withdraw: 'Retirer',
      },
    },
  },

  tags: {
    title: 'Étiquettes',
    description:
      'Catégories des tickets, utilisées aussi comme types de demande.',
    new: 'Nouvelle étiquette',
    newTitle: 'Nouvelle étiquette',
    search: {
      label: 'Rechercher des étiquettes',
      placeholder: 'Rechercher un nom d’étiquette…',
    },
    readOnly:
      'Vous pouvez seulement consulter ; demandez à un administrateur pour modifier.',
    reorder: {
      column: 'Ordre',
      handle: 'Faire glisser pour réordonner « {{name}} »',
      moveUp: 'Monter',
      moveDown: 'Descendre',
      moved: '« {{name}} » déplacée',
      changed:
        'Les étiquettes viennent d’être modifiées par quelqu’un d’autre. Affichage de la dernière version.',
      unknown:
        'Impossible de confirmer que l’ordre a été enregistré. Affichage de l’ordre actuel.',
    },
    preview: 'Aperçu',
    customColor: {
      picker: 'Choisir votre propre couleur',
      code: 'Code couleur',
      apply: 'Appliquer',
    },
    fields: {
      name: 'Nom',
      color: 'Couleur',
      description: 'Description',
      descriptionPlaceholder: 'Ajouter une description',
      ticketCount: 'Tickets',
      enabled: 'Activée',
    },
    colors: {
      gray: 'Gris',
      red: 'Rouge',
      orange: 'Orange',
      amber: 'Ambre',
      green: 'Vert',
      teal: 'Bleu-vert',
      blue: 'Bleu',
      violet: 'Violet',
      pink: 'Rose',
    },
    created: 'Étiquette « {{name}} » créée',
    enabledToast: 'Étiquette « {{name}} » activée',
    disabledToast: 'Étiquette « {{name}} » désactivée',
    capNotice:
      'Seules les {{count}} premières étiquettes sont affichées. Utilisez la recherche pour affiner les résultats.',
    empty: {
      title: 'Aucune étiquette pour l’instant',
      description: 'Créez des étiquettes pour classer les tickets.',
    },
    delete: {
      title: 'Supprimer l’étiquette « {{name}} » ?',
      description: 'Cette action est irréversible.',
      success: 'Étiquette « {{name}} » supprimée',
      inUse: 'Des tickets utilisent cette étiquette ; désactivez-la plutôt.',
    },
    form: {
      nameRequired: 'Saisissez un nom',
      nameTaken: 'Une étiquette porte déjà ce nom',
    },
  },

  workflows: {
    title: 'Gestion des workflows',
    description: 'Processus métier et leurs exécutions.',
    tabs: {
      definitions: 'Définitions',
      executions: 'Exécutions',
    },
    tickets: {
      title: 'Traitement des tickets',
      description:
        'Comment les tickets passent entre ouverts, en pause et terminés, et combien de temps un ticket terminé peut être rouvert.',
      flow: {
        customerReplied: 'Réponse du client',
        wake: 'Délai écoulé',
        autoClose_one: 'Après {{count}} jour',
        autoClose_other: 'Après {{count}} jours',
        reopen_one: 'Le client répond dans un délai de {{count}} jour',
        reopen_other: 'Le client répond dans un délai de {{count}} jours',
        customerResolved: 'Le client résout',
        groups: { unfinished: 'Non terminés', ended: 'Terminés' },
        routesLabel: 'Changements qu’aucune personne n’effectue',
        route: '{{from}} vers {{to}} : {{label}}',
        listSeparator: ', ',
        legend: {
          customer: 'Par le client',
          automatic: 'Automatique',
          manual:
            'Chacun peut choisir n’importe quel statut ; un report demande une date.',
        },
      },
    },
    tasks: {
      title: 'Traitement des tâches',
      description: 'Les tâches, de non terminées à terminées, et rouvertes.',
      diagramLabel: 'Diagramme du traitement des tâches',
    },
    approvals: {
      title: 'Processus d’approbation',
      description:
        'Les approbations passent de brouillon à en attente, puis approuvées, rejetées ou retirées. L’approbateur est choisi à la soumission selon le paramètre des approbateurs.',
      diagramLabel: 'Diagramme du processus d’approbation',
    },

    empty: 'Aucun workflow pour l’instant',
    definitions: {
      detailTitle: 'Détails du workflow',
      workflow: 'Workflow',
      executionCount: 'Exécutions',
      executionActivity: 'Exécutions et dernière activité',
      never: 'Jamais exécuté',
      latest: 'Dernière : {{time}}',
      count_one: '{{count}} exécution',
      count_other: '{{count}} exécutions',
    },
    diagram: 'Diagramme',
    diagramLabel: 'Diagramme du traitement des tickets',
    parameters: 'Paramètres',
    noParameters: 'Ce workflow n’a aucun paramètre réglable.',
    executions: {
      workflowFilter: 'Workflow',
      task: 'Tâche',
      approval: 'Approbation',
      detailTitle: 'Détails de l’exécution',
      empty: {
        title: 'Aucune exécution pour l’instant',
        description:
          'Elles apparaissent dès que les tickets commencent à évoluer.',
      },
      filters: { state: 'Statut' },
      record: 'Ticket',
      owner: 'Responsable',
      workflow: 'Workflow',
      state: 'Statut actuel',
      changedAt: 'Dernière transition',
      previous: 'Page précédente',
      next: 'Page suivante',
      page: 'Page {{page}} sur {{pages}}',
      noEffects: 'Ce workflow n’exécute aucune action de suivi.',
      recordedParam: '{{value}} (enregistré)',
      recordedLine: '{{label}} : {{value}}',
      notRecorded: 'Non enregistré',
      notFound: 'Cette exécution n’existe pas.',
      history: {
        processDiagram: 'Diagramme',
        history: 'Historique',
        historyHint:
          'Sélectionnez une étape pour voir le workflow tel qu’il était alors.',
        step: 'Étape',
        transition: 'Transition',
        from: 'De',
        to: 'Vers',
        actor: 'Par',
        time: 'Heure',
        noHistory: 'Aucune transition pour l’instant.',
        effects: 'Actions de suivi',
        effect: 'Action',
        state: 'Statut',
        attempts: 'Tentatives',
        error: 'Erreur',
        executionParameters: 'Paramètres enregistrés',
        snapshotHint: 'Les valeurs utilisées lors de chaque transition.',
        showStep: 'Afficher l’étape {{step}}',
        system: 'Système',
        unknownUser: 'Utilisateur inconnu',
      },
    },
    params: {
      reopenWithinDays:
        'Jours pendant lesquels un ticket terminé peut être rouvert',
      unit: 'jours',
      invalid: 'Saisissez un nombre entier de 1 à 90',
      effective: 'S’applique immédiatement à tous les tickets terminés.',
      groups: {
        waitingCustomer: 'En attente du client',
        reopening: 'Réouverture',
        approvers: 'Approbateurs',
      },
      enabled: 'Activé',
      approversDescription:
        'Désignez des personnes ou des rôles pour chaque objet : une seule personne décide ; s’il y en a plusieurs, le demandeur en choisit une ; si aucune n’est définie, le demandeur choisit qui il veut. Une modification s’applique aux approbations créées ensuite.',
      approversPlaceholder: 'Choisir des personnes ou des rôles',
      approversNone: 'Aucun défini : le demandeur choisit',
      optionGroups: { role: 'Rôles', user: 'Personnes' },
      remindAfterDays: 'Relancer le responsable après',
      closeAfterDays: 'Fermer après',
      closeAfterRemind: 'Le jour de fermeture doit suivre la relance.',
      daysRange: 'Saisissez un nombre entier de {{min}} à {{max}}',
      waitingTiming:
        'Jours calendaires à partir du moment où le ticket passe en attente du client ; un changement de statut les remet à zéro.',
      invalidValues:
        'Ces valeurs ne sont pas acceptées. Vérifiez-les et réessayez.',
      savedGroup: 'Paramètres « {{group}} » enregistrés',
      conflict:
        'Quelqu’un vient de modifier ces paramètres. Vos modifications sont conservées ; chargez les dernières valeurs, puis enregistrez.',
      unknown:
        'Impossible de confirmer que les paramètres ont été enregistrés.',
      resave: 'Enregistrer à nouveau',
      checkCurrent: 'Vérifier les valeurs actuelles',
      sameAsSaved: 'Enregistré.',
      notSavedYet: 'Pas encore enregistré ; vous pouvez enregistrer à nouveau.',
      forbidden:
        'Vous n’avez pas l’autorisation de modifier les paramètres des workflows.',
      readOnlyHint:
        'Vous pouvez consulter les paramètres ; leur modification nécessite un administrateur.',
      configureLabel: 'Définir {{label}}',
      nodeLinks: {
        waitingCustomer: 'En attente du client',
      },
      rulesLink: 'Règles d’assignation',
      saved: 'Paramètres du workflow enregistrés',
      changed:
        'Quelqu’un vient de modifier les paramètres ; votre saisie est conservée.',
      loadLatest: 'Charger la dernière version',
      saveFailed: 'Enregistrement impossible. Réessayez plus tard.',
    },
  },
  notificationKinds: {
    contributor: 'NocoSupport',
    businessRule:
      'Enregistrée avec la modification qui la déclenche et envoyée une fois celle-ci enregistrée ; un envoi en échec est réessayé toutes les cinq minutes par la tâche de rappels du support.',
    languagePolicy:
      'Rédigée dans la langue par défaut de l’application au moment de l’événement.',
    variables: {
      title: 'Le titre de la notification',
      body: 'Le texte de la notification',
    },
    categories: {
      tickets: 'Tickets',
      tasks: 'Tâches',
      approvals: 'Approbations',
      agents: 'Agents',
      sources: 'Canaux et documents',
    },
    name: {
      ticketAssigned: 'Ticket qui vous est assigné',
      ticketCustomerMessage: 'Nouveau message du client',
      ticketCustomerSilent: 'Le client n’a pas répondu',
      ticketSlaWarning: 'Échéance SLA proche',
      ticketSlaBreached: 'SLA en retard',
      ticketTaskCompleted: 'Tâche terminée sur votre ticket',
      ticketReplyUndelivered: 'Réponse non remise',
      taskAssigned: 'Tâche qui vous est assignée',
      taskMentioned: 'Mentionné dans une tâche',
      taskSyncFailed: 'Tâche ayant perdu son issue',
      approvalRequested: 'Approbation qui vous attend',
      approvalDecided: 'Approbation décidée',
      approvalCommented: 'Commentaire sur une approbation',
      agentRunFailed: 'L’Agent n’a pas pu travailler',
      agentHandoff: 'L’Agent passe la main',
      knowledgeSyncFailed: 'Échec de la synchronisation des documents',
      channelGroupUnbound: 'Groupe en attente de liaison',
    },
    trigger: {
      ticketAssigned:
        'Quand quelqu’un d’autre ou une règle d’assignation vous désigne responsable d’un ticket',
      ticketCustomerMessage:
        'Quand un client écrit sur un ticket dont vous êtes responsable ou participant',
      ticketCustomerSilent:
        'Quand un ticket dont vous êtes responsable attend le client depuis plusieurs jours',
      ticketSlaWarning:
        'Quand un ticket dont vous êtes responsable approche d’un objectif SLA',
      ticketSlaBreached:
        'Quand un ticket dont vous êtes responsable manque un objectif SLA',
      ticketTaskCompleted:
        'Quand quelqu’un termine une tâche sur un ticket dont vous êtes responsable',
      ticketReplyUndelivered:
        'Quand une réponse sur un ticket dont vous êtes responsable n’a pas pu être envoyée à son groupe ou à son numéro',
      taskAssigned:
        'Quand quelqu’un d’autre vous désigne responsable d’une tâche',
      taskMentioned:
        'Quand quelqu’un vous @mentionne dans un commentaire de tâche',
      taskSyncFailed:
        'Quand une tâche dont vous êtes responsable ne peut plus lire son issue ou sa pull request GitHub',
      approvalRequested:
        'Quand quelqu’un soumet une approbation sur laquelle vous décidez',
      approvalDecided:
        'Quand une approbation que vous avez soumise est approuvée ou rejetée',
      approvalCommented:
        'Quand quelqu’un commente une approbation que vous avez soumise ou sur laquelle vous décidez',
      agentRunFailed:
        'Quand l’Agent n’a pas pu travailler sur un ticket dont vous êtes responsable, ou ne peut pas appeler son modèle',
      agentHandoff:
        'Quand l’Agent estime qu’une personne doit prendre en charge un ticket dont vous êtes responsable',
      knowledgeSyncFailed:
        'Quand une source de documents externes que vous avez enregistrée en dernier n’a pas pu être synchronisée du tout',
      channelGroupUnbound:
        'Quand un groupe d’un canal que vous gérez attend d’être lié à une entreprise',
    },
    recipients: {
      ticketAssigned: 'Le nouveau responsable du ticket',
      ticketCustomerMessage: 'Le responsable et les participants du ticket',
      ticketCustomerSilent: 'Le responsable du ticket',
      ticketSlaWarning: 'Le responsable du ticket',
      ticketSlaBreached: 'Le responsable du ticket',
      ticketTaskCompleted: 'Le responsable du ticket',
      ticketReplyUndelivered: 'Le responsable du ticket',
      taskAssigned: 'Le nouveau responsable de la tâche',
      taskMentioned: 'Le collègue mentionné',
      taskSyncFailed: 'Le responsable de la tâche',
      approvalRequested: 'Les approbateurs',
      approvalDecided: 'La personne qui a soumis l’approbation',
      approvalCommented:
        'Le demandeur et les approbateurs de l’approbation, sauf l’auteur du commentaire',
      agentRunFailed: 'Le responsable du ticket',
      agentHandoff: 'Le responsable du ticket',
      knowledgeSyncFailed: 'La dernière personne à avoir enregistré la source',
      channelGroupUnbound: 'Les gestionnaires du canal',
    },
  },
  supportInbox: {
    withFiles_one: ' (avec {{count}} fichier)',
    withFiles_other: ' (avec {{count}} fichiers)',
    filesOnly_one: 'a envoyé {{count}} fichier',
    filesOnly_other: 'a envoyé {{count}} fichiers',
    settingsLink: 'Paramètres des notifications',
    header: {
      unread_one: 'Boîte de réception, {{count}} non lue',
      unread_other: 'Boîte de réception, {{count}} non lues',
    },
    approval: { open: 'Ouvrir l’approbation' },
    objects: { task: 'Tâche' },
    body: {
      recent: 'Activité récente',
      customerMessage: 'Message du client',
      said: '{{actor}} : {{text}}',
      gone: {
        ticket: 'Ce ticket a été supprimé.',
        task: 'Cette tâche a été supprimée.',
        approval: 'Cette approbation a été supprimée.',
        service: 'Ce service a été retiré de l’entreprise.',
      },
      forbidden: {
        ticket: 'Vous ne pouvez plus consulter ce ticket.',
        task: 'Vous ne pouvez plus consulter cette tâche.',
        approval: 'Vous ne pouvez plus consulter cette approbation.',
        company: 'Vous ne pouvez plus consulter cette entreprise.',
      },
    },
    channelGroup: { channel: 'Canal', group: 'Groupe' },
    open: {
      ticket: 'Ouvrir le ticket',
      task: 'Ouvrir la tâche',
      company: 'Ouvrir l’entreprise',
      sources: 'Ouvrir les documents externes',
      channel: 'Le lier',
    },
    when: {
      today: 'aujourd’hui à {{time}}',
      tomorrow: 'demain à {{time}}',
      date: 'le {{date}} à {{time}}',
      todayDate: 'aujourd’hui',
      tomorrowDate: 'demain',
      day: 'le {{date}}',
    },
    types: {
      channelGroupUnbound: {
        label: 'Groupe en attente d’une entreprise',
        sentence:
          'Quelqu’un y a mentionné le bot. Une fois le groupe lié, ses messages deviennent des tickets.',
      },
      knowledgeSyncFailed: {
        label: 'Documents externes non synchronisés',
        sentence:
          'Cette source n’a pas pu être lue du tout ; ses articles restent inchangés. Vérifiez-la sur la page Documents externes.',
      },
      taskSyncFailed: {
        label: 'Tâche ayant perdu son issue ou sa pull request GitHub',
        sentence:
          'GitHub n’affiche plus l’issue ou la pull request de cette tâche. Vérifiez-la, ou cessez de la suivre.',
      },
      customerSpike: {
        label: 'Les tickets d’un client ont bondi',
        sentence:
          '{{tickets}} tickets cette semaine ; une semaine habituelle en compte environ {{usual}}.',
        thisWeek: 'Cette semaine',
        usual: 'Une semaine habituelle',
      },
      agentHandoff: {
        label: 'L’Agent passe la main',
        sentence: 'Raison : {{reason}}. Veuillez prendre en charge ce ticket.',
      },
      agentRunFailed: {
        label: 'Échec de l’exécution de l’Agent',
        sentence:
          'L’Agent n’a pas pu analyser ce ticket. Son traitement n’en est pas affecté.',
        installation:
          'L’Agent ne peut pas appeler son modèle. Vérifiez les services de modèle. Vous ne serez plus averti aujourd’hui.',
      },
      ticketReplyUndelivered: {
        label: 'Réponse non remise au client',
        sentence:
          'Votre réponse n’est pas parvenue au client. Renvoyez-la depuis le ticket.',
      },
      ticketAssigned: {
        label: 'Ticket qui m’est assigné',
        byActor: '{{actor}} vous l’a assigné',
        byRule: 'Assigné par une règle',
        byRuleNamed: 'Assigné par la règle « {{rule}} »',
      },
      taskAssigned: {
        label: 'Tâche qui m’est assignée',
        byActor: '{{actor}} vous l’a assignée',
      },
      taskMentioned: {
        label: 'Mentionné dans une tâche',
        byActor: '{{actor}} vous a mentionné dans un commentaire',
      },
      ticketCustomerMessage: {
        label: 'Nouveau message',
        detailLabel: 'Nouveau message sur votre ticket',
        sentence: '{{customer}} : {{excerpt}}',
        recorded: '{{customer}} : {{excerpt}} (enregistré par {{recorder}})',
        anonymous: 'Client : {{excerpt}}',
      },
      ticketCustomerSilent: {
        label: 'Le client n’a pas répondu',
        sentence: 'En attente du client depuis {{days}} jours',
        sentenceClosing:
          'En attente du client depuis {{days}} jours ; fermeture {{when}}',
      },
      ticketTaskCompleted: {
        label: 'Tâche terminée',
        sentence: '{{actor}} a terminé la tâche « {{task}} »',
        sentenceResumed:
          '{{actor}} a terminé la tâche « {{task}} » ; le ticket est de nouveau en cours',
      },
      ticketSlaWarning: {
        label: 'Ticket bientôt en retard',
        sentence: 'Échéance de {{timer}} : {{when}}',
      },
      ticketSlaBreached: {
        label: 'Ticket en retard',
        sentence: '{{timer}} en retard depuis {{when}}',
      },
      taskDueSoon: {
        label: 'Tâche bientôt à échéance',
        sentence: 'Échéance {{when}}',
      },
      serviceExpiring: {
        label: 'Service bientôt terminé',
        sentence: 'Se termine le {{date}}',
      },
      approvalCommented: {
        label: 'Commentaire sur une approbation',
        byActor: '{{actor}} : {{comment}}',
      },
      approvalRequested: {
        label: 'Approbation qui m’attend',
        byActor: '{{actor}} l’a soumise à votre décision',
      },
      approvalDecided: {
        label: 'Approbation décidée',
        approved: 'Approuvée par {{approver}}',
        rejected: 'Rejetée par {{approver}} : {{reason}}',
        rejectedNoReason: 'Rejetée par {{approver}}',
      },
    },
  },
  attachments: {
    editor: {
      toolbar: 'Mise en forme',
      mentionList: 'Collègues à mentionner',
      uploading: 'Téléversement…',
      bold: 'Gras',
      italic: 'Italique',
      strike: 'Barré',
      code: 'Code',
      bulletList: 'Liste à puces',
      orderedList: 'Liste numérotée',
      quote: 'Citation',
      heading: {
        menu: 'Style du texte',
        paragraph: 'Texte',
        h1: 'Titre 1',
        h2: 'Titre 2',
        h3: 'Titre 3',
      },
      insertFile: 'Insérer une image ou un fichier ici',
      fullscreen: 'Plein écran',
      exitFullscreen: 'Quitter le plein écran',
      emoji: 'Emoji',
      link: 'Lien',
      linkAddress: 'Adresse du lien',
      linkInvalid: 'Saisissez une adresse web ou une adresse e-mail.',
      linkApply: 'Appliquer',
      unlink: 'Supprimer le lien',
      emojiSearch: 'Rechercher un emoji',
      emojiEmpty: 'Aucun emoji trouvé',
      emojiGroups: {
        recent: 'Récents',
        common: 'Courants',
        smileys: 'Smileys',
        people: 'Personnes',
        animals: 'Animaux et nature',
        food: 'Nourriture et boissons',
        travel: 'Voyages et lieux',
        activities: 'Activités',
        objects: 'Objets',
        symbols: 'Symboles',
        flags: 'Drapeaux',
      },
    },
    add: 'Joindre des fichiers',
    labels: {
      title: 'Pièces jointes',
      images: 'Images',
      files: 'Fichiers',
      pending: 'Fichiers à envoyer',
      upload: 'Téléverser',
      uploading: 'Téléversement de « {name} »…',
      preview: 'Aperçu de « {name} »',
      download: 'Télécharger « {name} »',
      remove: 'Retirer « {name} »',
      retry: 'Téléverser à nouveau « {name} »',
      previous: 'Fichier précédent',
      next: 'Fichier suivant',
      cancel: 'Annuler',
    },
    visibleNow: {
      customer: 'Ces fichiers seront visibles par le client',
      internal: 'Ces fichiers sont internes uniquement',
    },
    policyCompany:
      'Jusqu’à {{size}} chacun ; faites-les glisser, ou cliquez dans cette zone et collez',
    uploaded: '« {{name}} » téléversé',
    uploadFailed: '« {{name}} » n’a pas été téléversé',
    reason: {
      tooLarge: 'Plus de {{size}}',
      tooLargeUnknown: 'Trop volumineux',
      blocked: 'Ce type de fichier n’est pas autorisé',
      unreadable: 'Ce fichier ne peut pas être lu',
      failed: 'Échec du téléversement',
      forbidden: 'Vous ne pouvez pas téléverser ici',
      notAttachable:
        'N’est plus disponible ; retirez-le et joignez-le à nouveau',
      notAdded: 'Non ajouté à l’entreprise',
      tooMany:
        'Plus de {{max}} fichiers à la fois ; ajoutez le reste séparément',
    },
    notAdded: '« {{name}} » n’a pas été joint : {{reason}}.',
    notAddedMore_one: '{{count}} autre fichier n’a pas été joint.',
    notAddedMore_other: '{{count}} autres fichiers n’ont pas été joints.',
    tooMany_one:
      'Jusqu’à {{max}} fichiers ; {{count}} autre n’a pas été joint.',
    tooMany_other:
      'Jusqu’à {{max}} fichiers ; {{count}} autres n’ont pas été joints.',
    tooManyOnSend: 'Jusqu’à {{max}} fichiers',
    waiting_one: 'En attente du téléversement de {{count}} fichier',
    waiting_other: 'En attente du téléversement de {{count}} fichiers',
    fixFailed:
      'Un fichier n’a pas été téléversé : réessayez ou retirez-le avant d’envoyer',
    expiredDropped_one: '{{count}} pièce jointe avait expiré et a été retirée.',
    expiredDropped_other:
      '{{count}} pièces jointes avaient expiré et ont été retirées.',
    contentOrFiles: 'Écrivez quelque chose ou joignez un fichier',
    downloadDenied: 'Vous ne pouvez pas télécharger « {{name}} »',
    downloadGone: '« {{name}} » n’existe plus',
    downloadFailed: '« {{name}} » n’a pas été téléchargé. Réessayez.',
    company: {
      emptyTitle: 'Aucune pièce jointe pour le moment',
      emptyEditor:
        'Téléversez des contrats et d’autres documents ; toutes les personnes qui voient cette entreprise les verront.',
      emptyReader:
        'Les collègues qui peuvent modifier cette entreprise peuvent téléverser des pièces jointes.',
      added_one: '{{count}} pièce jointe ajoutée',
      added_other: '{{count}} pièces jointes ajoutées',
      removeTitle: 'Retirer la pièce jointe « {name} » ?',
      removeDescription:
        'Les personnes qui voient cette entreprise ne la verront plus. Cette action est irréversible.',
      removeConfirm: 'Retirer',
      removing: 'Retrait…',
      removed: 'Pièce jointe « {{name}} » retirée',
      gone: 'La pièce jointe n’existe plus',
      removeFailed: 'Elle n’a pas été retirée. Réessayez.',
      removeUnknown: 'Impossible de confirmer le retrait ; actualisé',
      forbidden:
        'Vous ne pouvez pas modifier les pièces jointes de cette entreprise',
    },
  },
  workflowPresets: {
    on: 'Activé',
    off: 'Désactivé',
    assignment: {
      title: 'Assignation automatique',
      description:
        'Assigner les nouveaux tickets sans responsable selon les règles d’assignation.',
      offConfirm:
        'Les nouveaux tickets ne seront plus assignés automatiquement. Les tickets déjà assignés ne sont pas concernés.',
    },
    waiting: {
      title: 'En attente du client',
      description:
        'Quand un ticket attend le client trop longtemps, relancer son responsable, puis le fermer. Une modification s’applique aux tickets créés ensuite.',
    },
    portalImpact: {
      title: 'Priorité selon l’impact',
      description:
        'Un ticket qu’un client soumet dans le portail, ou créé via l’API avec un impact, démarre avec la priorité définie ici. L’équipe peut la modifier ensuite.',
      changed:
        'Quelqu’un vient de modifier ce paramètre. La dernière version est affichée ; choisissez à nouveau.',
      failed: 'Impossible d’enregistrer. Réessayez dans un instant.',
    },
    reopen: {
      title: 'Délai de réouverture',
      description:
        'Un ticket terminé peut être rouvert pendant ce délai ; ensuite, ouvrez un nouveau ticket. Une modification s’applique aux tickets créés ensuite.',
    },
    offTitle: 'Désactiver « {{preset}} » ?',
    offButton: 'Désactiver',
    turnedOn: '« {{preset}} » activé',
    turnedOff: '« {{preset}} » désactivé',
    changedElsewhere:
      '« {{preset}} » vient d’être modifié par quelqu’un d’autre. Les derniers paramètres sont affichés.',
    unknown: 'Impossible de confirmer que « {{preset}} » a été modifié.',
    invalid:
      'Impossible d’enregistrer « {{preset}} ». Actualisez et réessayez.',
    forbidden: 'Vous n’avez pas l’autorisation de modifier les préréglages.',
    readOnly:
      'Vous pouvez consulter les préréglages ; leur modification nécessite un administrateur.',
  },
  channelNotifications: {
    title: 'Diffusion des tickets',
    description:
      'Publier les tickets nouveaux, hors SLA et non assignés dans les canaux de discussion de votre équipe.',
    add: 'Ajouter',
    newTitle: 'Ajouter une règle de diffusion',
    editTitle: 'Modifier la règle de diffusion',
    readOnly: 'Vous pouvez voir ces règles mais pas les modifier.',
    events: {
      ticketCreated: 'Nouveau ticket',
      ticketSlaBreached: 'SLA dépassé',
      ticketUnassigned: 'Non assigné',
    },
    eventWithDelay: '{{event}} ({{minutes}} min)',
    platforms: {
      discord: 'Bot Discord',
      feishu: 'Bot Feishu',
      slack: 'Bot Slack',
    },
    columns: {
      event: 'Événement',
      connection: 'Connexion',
      channel: 'Publié dans',
      enabled: 'Activé',
    },
    connectionGone: 'Connexion supprimée',
    rowActions: 'Actions pour {{name}}',
    enableRule: 'Publier dans {{name}}',
    state: { on: 'Activé', off: 'Désactivé' },
    enabledToast: 'Les notifications sont de nouveau publiées dans {{name}}',
    disabledToast: 'Les notifications ne sont plus publiées dans {{name}}',
    disable: {
      title: 'Arrêter de publier dans {{name}} ?',
      description: 'Rien n’y sera publié tant que vous ne la réactiverez pas.',
      confirm: 'Désactiver',
    },
    forbidden:
      'Vous ne pouvez pas modifier les règles de diffusion des tickets.',
    gone: 'Cette règle a déjà été supprimée.',
    test: {
      action: 'Envoyer un test',
      sending: 'Envoi d’un test à {{name}}…',
      accepted: 'Test envoyé à {{name}}',
      failed: 'Le test n’est pas parvenu à {{name}}',
      pending:
        'Le test est encore en route vers {{name}}. Vérifiez dans un instant.',
      unknown:
        'Impossible de savoir si le test est parvenu à {{name}}. Vérifiez sur place.',
    },
    delete: {
      title: 'Supprimer la notification vers {{name}} ?',
      description: 'Plus rien n’y sera publié. Ce qui a été publié reste.',
      done: 'Les notifications ne sont plus publiées dans {{name}}',
    },
    empty: {
      title: 'Aucune règle de diffusion pour le moment',
      description:
        'Ajoutez-en une pour publier les tickets nouveaux, hors SLA et non assignés dans les canaux de discussion de votre équipe.',
      readOnly: 'Personne n’a encore ajouté de règle de diffusion.',
    },
    form: {
      event: 'Événement',
      connection: 'Connexion',
      chooseConnection: 'Choisir une connexion',
      connectionRequired: 'Choisissez une connexion.',
      channel: 'Canal',
      chooseChannel: 'Choisir un canal',
      channelRequired: 'Choisissez un canal.',
      loadingChannels: 'Chargement des canaux…',
      noChannels:
        'Le bot ne peut publier dans aucun canal. Invitez-le sur un serveur et donnez-lui l’autorisation d’envoyer des messages et d’intégrer des liens.',
      group: 'Groupe',
      chooseGroup: 'Choisir un groupe',
      groupRequired: 'Choisissez un groupe.',
      loadingGroups: 'Chargement des groupes…',
      noGroups:
        'Le bot n’est encore dans aucun groupe. Ajoutez-le dans les paramètres du groupe Feishu, sous Bots.',
      groupPrivateHint:
        'Utilisez un groupe réservé à votre équipe : les clients qui en feraient partie verraient aussi ces avis.',
      privateHint:
        'Utilisez un canal que seule votre équipe peut voir : les clients qui y ont accès verraient aussi ces avis.',
      noConnections:
        'Aucune connexion ne peut encore publier de notifications. Connectez un bot Discord, Feishu ou Slack et activez ses notifications.',
      openConnections: 'Ouvrir les connexions',
      exists: 'Cet événement y est déjà publié.',
      created: 'Les notifications seront publiées dans {{name}}',
      saved: 'Notification vers {{name}} enregistrée',
      delay: 'Minutes après la création sans responsable',
      minutes: 'minutes',
      delayInvalid: 'Saisissez un nombre entier de 5 à 1440.',
    },
    channelErrors: {
      NOTIFICATIONS_OFF:
        'Les notifications de cette connexion sont désactivées. Activez-les dans ses paramètres.',
      BOT_TOKEN_MISSING:
        'Cette connexion n’a pas de jeton de bot. Saisissez-en un dans ses paramètres.',
      DISCORD_UNAVAILABLE:
        'Discord a refusé ou est injoignable. Réessayez plus tard.',
      FEISHU_UNAVAILABLE:
        'Feishu a refusé ou est injoignable. Réessayez plus tard.',
      CONNECTION_NOT_FOUND: 'Cette connexion n’existe plus.',
      failed: 'Impossible de charger la liste.',
      forbidden: 'Vous ne pouvez pas voir où cette connexion peut publier.',
    },
  },
  assignmentRules: {
    unknownPerson: 'Utilisateur supprimé',
    title: 'Règles d’assignation',
    description:
      'Les tickets créés sans responsable sont assignés selon ces règles.',
    explain: {
      order:
        'Les règles activées sont vérifiées dans l’ordre ; la première qui correspond décide.',
      fallback:
        'Les personnes choisies par une règle doivent être des collègues actifs ; les autres sont ignorées, et s’il ne reste personne, le ticket reste non assigné.',
      scope:
        'S’applique uniquement aux tickets créés sans responsable, y compris ceux du portail client.',
    },
    featureTitle: 'Assignation automatique',
    featureOff:
      'L’assignation automatique est désactivée ; les règles ne s’appliquent pas.',
    new: 'Nouvelle règle',
    newTitle: 'Nouvelle règle d’assignation',
    editTitle: 'Modifier la règle d’assignation « {{name}} »',
    editBreadcrumb: 'Modifier la règle d’assignation',
    columns: {
      order: 'Ordre',
      name: 'Nom',
      conditions: 'Conditions',
      assignTo: 'Assigner à',
      enabled: 'Activée',
    },
    state: { on: 'Activée', off: 'Désactivée' },
    enableRule: 'Activer « {{name}} »',
    any: 'Tout ticket',
    cond: {
      service: 'Service : {{names}}',
      tags: 'Étiquettes : {{names}}',
      source: 'Canal : {{names}}',
      priority: 'Priorité : {{names}}',
      window: '{{days}} {{from}}–{{to}} ({{zone}})',
    },
    source: {
      api: 'API',
      email: 'E-mail',
      feishu: 'Lark / Feishu',
      slack: 'Slack',
      whatsapp: 'WhatsApp',
      discord: 'Discord',
      teams: 'Microsoft Teams',
      wechat: 'WeChat',
      form: 'Formulaire web',
      manual: 'Saisi par l’équipe',
      portal: 'Portail client',
    },
    strategy: {
      fixed: 'Fixe : {{name}}',
      roundRobin: 'À tour de rôle : {{names}}',
      leastLoad: 'Charge la plus faible : {{names}}',
    },
    strategyLabel: {
      fixed: 'Une seule personne',
      roundRobin: 'À tour de rôle au sein d’un groupe',
      leastLoad:
        'La personne qui a le moins de tickets ouverts (en attente et en pause)',
    },
    disabledPerson: ' (désactivé)',
    rowActions: 'Actions pour « {{name}} »',
    form: {
      basics: 'Informations de base',
      name: 'Nom',
      namePlaceholder: 'ex. Tickets urgents en journée',
      nameRequired: 'Saisissez un nom',
      nameTaken: 'Une règle porte déjà ce nom',
      enabled: 'Activée',
      conditions: 'Conditions',
      conditionsHint:
        'Laissez tout vide pour correspondre à n’importe quel ticket.',
      service: 'Service',
      anyService: 'Tout service',
      searchService: 'Rechercher des services',
      tags: 'Étiquettes',
      anyTag: 'Toute étiquette',
      searchTag: 'Rechercher des étiquettes',
      tagsHint: 'Le ticket porte l’une de ces étiquettes',
      noOption: 'Aucune option correspondante',
      disabledOption: '{{name}} (désactivé)',
      optionsFailed:
        'Les options n’ont pas pu être chargées. Réessayez plus tard.',
      optionsChanged:
        'Un service ou une étiquette choisi n’est plus disponible. Choisissez à nouveau.',
      source: 'Canal',
      priority: 'Priorité',
      window: 'Uniquement à ces horaires',
      weekdays: 'Jours',
      from: 'De',
      to: 'À',
      timezone: 'Fuseau horaire',
      timezoneSearch: 'Rechercher un fuseau horaire',
      timezoneNone: 'Aucun fuseau horaire correspondant',
      windowHint:
        'Une heure « À » antérieure à « De » passe minuit, par ex. 22:00–08:00.',
      assignTo: 'Assigner à',
      method: 'Méthode',
      people: 'Personnes',
      person: 'Personne',
      addPerson: 'Ajouter une personne',
      remove: 'Retirer {{name}}',
      peopleRequired: 'Choisissez des personnes',
      peopleInvalid:
        'Une personne choisie n’est pas un collègue actif. Choisissez à nouveau.',
      tooMany: '20 personnes au maximum',
      weekdayRequired: 'Choisissez au moins un jour',
      timeRequired: 'Choisissez une heure',
      sameTime: 'Le début et la fin ne peuvent pas être identiques',
      keptFirst: 'Première personne conservée : {{name}}',
      disabledPersonHint: 'Désactivé ; sera ignoré',
    },
    create: 'Créer',
    creating: 'Création…',
    moveUp: 'Monter',
    moveDown: 'Descendre',
    moveFirst: 'Placer en premier',
    disable: {
      title: 'Désactiver la règle d’assignation « {{name}} » ?',
      description:
        'Les nouveaux tickets qui y correspondent passeront aux règles suivantes.',
      confirm: 'Désactiver',
    },
    delete: {
      title: 'Supprimer la règle d’assignation « {{name}} » ?',
      description:
        'Cette action est irréversible. Les tickets déjà assignés ne sont pas concernés.',
      done: 'Règle d’assignation « {{name}} » supprimée',
    },
    created: 'Règle d’assignation « {{name}} » créée',
    saved: 'Règle d’assignation « {{name}} » enregistrée',
    enabledToast: 'Règle d’assignation « {{name}} » activée',
    disabledToast: 'Règle d’assignation « {{name}} » désactivée',
    moved: '« {{name}} » déplacée',
    reorderChanged:
      'L’ordre vient d’être modifié par quelqu’un d’autre. La dernière version est affichée.',
    reorderUnknown:
      'Impossible de confirmer que l’ordre a été enregistré. L’ordre actuel est affiché.',
    changed:
      'Quelqu’un vient de modifier cette règle. Vos modifications sont conservées.',
    rowChanged: 'Quelqu’un vient de modifier cette règle ; actualisé.',
    rowUnknown:
      'Impossible de confirmer que « {{name}} » a été modifiée. Son état actuel est affiché.',
    gone: 'Cette règle a été supprimée.',
    backToList: 'Retour aux règles d’assignation',
    forbidden:
      'Vous n’avez pas l’autorisation de modifier les règles d’assignation.',
    empty: {
      title: 'Aucune règle d’assignation',
      description:
        'Dès que vous ajoutez une règle, les nouveaux tickets sont assignés selon elle.',
      readOnly:
        'Demandez à un administrateur d’ajouter des règles d’assignation.',
    },
    readOnly:
      'Vous pouvez consulter les règles ; leur modification nécessite un administrateur.',
  },
  demoData: {
    banner: {
      offer:
        'Aucune donnée de démonstration pour le moment. Importez un jeu d’exemple pour essayer les tickets, les tâches et les approbations avec des enregistrements réalistes.',
      importing: 'Importation des données de démonstration…',
      open: 'Importer les données de démonstration',
      dismiss: 'Ignorer',
    },
    title: 'Données de démonstration',
    description:
      'Importez un jeu de données de démonstration pour essayer le support, puis retirez-le. Il ne touche jamais à vos propres enregistrements.',
    statusTitle: 'Jeu de démonstration',
    status: {
      none: 'Non importé',
      importing: 'Importation en cours',
      present: 'Importé',
      removing: 'Retrait en cours',
      failed: 'Échec',
    },
    statusHint: {
      none: 'Aucune partie du jeu de démonstration n’est présente dans cette installation.',
      importing: 'Le jeu de démonstration est en cours d’importation.',
      removing: 'Le jeu de démonstration est en cours de retrait.',
      failed: 'La dernière exécution ne s’est pas terminée.',
    },
    presentSince: 'Importé le {{date}}.',
    contents:
      'Quinze entreprises clientes avec leurs contacts et leurs conditions de service ; 99 tickets issus du portail client, de l’e-mail, de groupes Feishu, de canaux Slack, Discord et Teams, du service client WeCom, de WhatsApp, du formulaire web et de la saisie manuelle, dans tous les statuts, avec leurs conversations et leurs minuteurs SLA ; des tâches, des approbations, des articles de connaissances, trois comptes de collègues et plus de vingt comptes du portail client.',
    importing: 'Importation…',
    removing: 'Retrait…',
    failedHint:
      'Retirez les données de démonstration pour nettoyer ce que l’exécution a laissé, puis importez-les à nouveau.',
    counts: {
      companies: 'Entreprises',
      contacts: 'Contacts',
      companyServices: 'Conditions de service',
      tickets: 'Tickets',
      tasks: 'Tâches',
      approvals: 'Approbations',
      services: 'Services du catalogue',
      tags: 'Étiquettes',
      accounts: 'Comptes de démonstration',
    },
    accountsTitle: 'Comptes de démonstration',
    roles: {
      supervisor: 'Superviseur',
      agent: 'Agent',
      customer: 'Portail client',
    },
    password: 'Mot de passe',
    moreCustomers_one: 'Et {{count}} autre compte du portail client.',
    moreCustomers_other: 'Et {{count}} autres comptes du portail client.',
    accountsHint: 'Retirer les données de démonstration désactive ces comptes.',
    language: 'Langue',
    languages: { 'zh-CN': 'Chinois', 'en-US': 'Anglais' },
    readOnly:
      'Vous pouvez consulter les données de démonstration ; leur importation ou leur retrait nécessite un administrateur.',
    import: 'Importer les données de démonstration',
    remove: 'Retirer les données de démonstration',
    cancel: 'Annuler',
    confirmImport: {
      title: 'Importer les données de démonstration ?',
      description:
        'Des entreprises, contacts, tickets, tâches, approbations, articles de connaissances et comptes de démonstration sont ajoutés à côté de vos propres enregistrements. Vous pouvez les retirer à tout moment. L’administrateur devient aussi superviseur et reçoit quelques tickets et tâches.',
      action: 'Importer',
    },
    confirmRemove: {
      title: 'Retirer les données de démonstration ?',
      description:
        'Tous les enregistrements créés par l’importation sont supprimés, ainsi que tout ce qui a été ajouté depuis aux entreprises et tickets de démonstration, et les comptes de démonstration sont désactivés. Cette action est irréversible.',
      action: 'Retirer',
    },
    imported: 'Données de démonstration importées',
    removed: 'Données de démonstration retirées',
    importFailed: 'Impossible d’importer les données de démonstration',
    removeFailed: 'Impossible de retirer les données de démonstration',
    problems: {
      forbidden:
        'Vous n’avez pas l’autorisation d’importer ou de retirer les données de démonstration.',
      refused:
        'L’état des données de démonstration a changé entre-temps ; la page affiche leur état actuel.',
      failed:
        'Impossible de joindre le serveur. La page affiche l’état actuel des données de démonstration.',
    },
  },
  globalSearch: {
    label: 'Tout rechercher',
    nav: 'Rechercher',
    placeholder:
      'Rechercher des tickets, tâches, approbations, entreprises et contacts…',
    hint: 'Recherchez des tickets, tâches, approbations, entreprises et contacts par numéro, titre ou nom.',
    searching: 'Recherche…',
    noResults: 'Aucun résultat pour « {{q}} »',
    showAll: 'Tout voir dans {{list}}',
    groups: {
      tickets: 'Tickets',
      tasks: 'Tâches',
      approvals: 'Approbations',
      companies: 'Entreprises',
      contacts: 'Contacts',
    },
  },
  overrides: {
    '@nocobase/app-plugin-connections': {
      page: {
        description:
          'Tout ce qui relie le système de support à un autre, regroupé selon son usage.',
      },
    },
  },
};

export default frFR;
