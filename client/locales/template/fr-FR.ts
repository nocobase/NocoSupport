import type { SystemResource } from '../system/en-US.js';

/**
 * The template's copy (`../system/en-US.ts`: the shell, the sign-in pages, shared components, the Settings pages and the
 * Database Explorer) in fr-FR. The template does not ship this language, so this file is the application's own and a
 * template upgrade leaves it alone; one that adds keys to the English fails the type check here until they are
 * translated. Taken from NocoCRM's translation of the same template copy.
 */
const system: SystemResource = {
  databaseExplorer: {
    title: 'Explorateur de base de données',
    description:
      'Parcourez les connexions de base de données, les structures de tables, les index et les contraintes, en lecture seule.',
    connection: 'Connexion',
    chooseConnection: 'Choisir une connexion',
    defaultConnection: 'Par défaut',
    schemaManagement: {
      managed: 'Géré par l’application',
      external: 'Géré en externe',
    },
    tables: 'Tables',
    tablesIn: 'Tables de {{connection}}',
    searchTables: 'Rechercher par nom ou titre de table',
    clearSearch: 'Effacer la recherche',
    tableCount_one: '{{count}} table',
    tableCount_other: '{{count}} tables',
    tablesMatched_one: '{{count}} table correspondante sur {{total}}',
    tablesMatched_other: '{{count}} tables correspondantes sur {{total}}',
    loadingTables_one: 'Chargement des tables… {{count}} lues jusqu’ici',
    loadingTables_other: 'Chargement des tables… {{count}} lues jusqu’ici',
    truncated_one:
      'Seule la première table ({{count}}) est listée ; la recherche ne porte que sur cette table.',
    truncated_other:
      'Seules les {{count}} premières tables sont listées ; la recherche ne porte que sur ces tables.',
    partial_one:
      'Le chargement s’est arrêté après {{count}} table ; la recherche ne porte que sur cette table.',
    partial_other:
      'Le chargement s’est arrêté après {{count}} tables ; la recherche ne porte que sur ces tables.',
    selectedHidden:
      'La table ouverte « {{table}} » ne correspond pas à la recherche.',
    kind: {
      table: 'Table',
      view: 'Vue',
      materializedView: 'Vue matérialisée',
    },
    kindLabel: 'Type',
    collectionName: 'Nom',
    tableName: 'Table',
    schema: 'Schéma',
    fields: 'Champs',
    fieldsOf: 'Champs de {{table}}',
    searchFields: 'Rechercher par nom, titre, description ou type de champ',
    fieldCount_one: '{{count}} champ',
    fieldCount_other: '{{count}} champs',
    fieldsMatched_one: '{{count}} champ correspondant sur {{total}}',
    fieldsMatched_other: '{{count}} champs correspondants sur {{total}}',
    column: {
      field: 'Champ',
      type: 'Type et attributs',
      nullable: 'Nul autorisé',
      references: 'Référence',
    },
    primaryKey: 'Clé primaire',
    yes: 'Oui',
    no: 'Non',
    notReported: 'Non renseigné',
    notApplicable: 'Sans objet',
    relationNullable: 'Relation, pas une colonne',
    nullableTag: {
      yes: 'Nul autorisé',
      no: 'Non nul',
      unknown: 'Nullabilité non renseignée',
    },
    none: 'Aucun',
    warnings_one: '{{count}} remarque d’inspection',
    warnings_other: '{{count}} remarques d’inspection',
    warningDescription: 'Certains détails peuvent être incomplets.',
    backToTables: 'Toutes les tables',
    selectTable: 'Sélectionnez une table pour voir ses champs.',
    loading: 'Chargement',
    signIn: 'Se connecter',
    retry: 'Réessayer',
    notice: {
      unauthenticated: 'Session expirée',
      forbidden:
        'Vous n’avez pas l’autorisation de parcourir les bases de données',
      connectionNotFound: 'Cette connexion n’existe pas',
      tableNotFound: 'Cette table n’existe pas dans la connexion',
      unavailable: 'La base de données est indisponible pour le moment',
      failed: 'Impossible de charger les informations de la base de données',
      noConnections: 'Aucune connexion de base de données n’est configurée',
      noTables: 'Cette connexion n’a aucune table',
      noFields: 'Cette table n’a aucun champ',
      unresolvable:
        'La définition enregistrée de cette table ne correspond pas à la base de données ; elle ne peut pas être affichée. Demandez à un administrateur de les réconcilier.',
      nameConflict:
        'Le nom d’une table ne respecte pas les règles de nommage de la connexion, ou deux tables obtiendraient le même nom, ce qui empêche de lister les tables. Renommez la table ou modifiez les paramètres de nommage de la connexion.',
      tableNameConflict:
        'Le nom de cette table ne respecte pas les règles de nommage de la connexion ou donne le même nom qu’une autre table ; ses détails ne peuvent pas être affichés. Renommez la table ou modifiez les paramètres de nommage de la connexion.',
      readDenied:
        'Le compte de base de données n’est pas autorisé à lire ce schéma',
      invalidRequest: 'La base de données a refusé cette requête',
      timeout: 'La base de données n’a pas répondu à temps',
    },
    hint: {
      noConnections:
        'Ajoutez-en une sous database.connections dans config.yml, puis redémarrez l’application.',
      noTables:
        'Les tables apparaîtront ici une fois créées dans cette base de données.',
      noFields: 'Les champs apparaîtront ici une fois ajoutés à cette table.',
    },
    refresh: 'Actualiser',
    tableComment: 'Commentaire :',
    structureView: 'Vue de la structure',
    view: { logical: 'Définition logique', physical: 'Structure physique' },
    attribute: {
      default: 'Par défaut : {{value}}',
      autoIncrement: 'Auto-incrément',
      unique: 'Unique',
      length: 'Longueur {{value}}',
      precision: 'Précision {{value}}',
      values_one: '{{count}} option',
      values_other: '{{count}} options',
    },
    relation: {
      belongsTo: 'Plusieurs à un',
      hasOne: 'Un à un',
      hasMany: 'Un à plusieurs',
      belongsToMany: 'Plusieurs à plusieurs',
    },
    indexes: 'Index',
    constraints: 'Contraintes',
    itemCount_one: '{{count}} élément',
    itemCount_other: '{{count}} éléments',
    index: { partial: 'Partiel', valid: 'Valide', invalid: 'Non valide' },
    sql: {
      viewDefinition: 'Définition de la vue (SQL en lecture seule)',
      copy: 'Copier le SQL',
      copied: 'SQL copié',
      copyFailed: 'Impossible de copier le SQL',
      expand: 'Tout afficher',
      collapse: 'Afficher moins',
    },
    physical: {
      loading: 'Lecture de la structure physique',
      columns: 'Colonnes',
      foreignKeys: 'Clés étrangères',
      indexes: 'Index',
      constraints: 'Contraintes d’unicité et de vérification',
      noDefault: 'Aucune valeur par défaut',
    },
    warning: {
      partial: 'Seule une partie de ce qui concerne {{aspect}} a pu être lue.',
      incomplete:
        'Seule une partie de ce qui concerne {{aspect}} a pu être lue.',
      unsupported: 'Cette base de données ne fournit pas {{aspect}}.',
      jsonDefault:
        'La valeur par défaut d’un champ JSON n’est pas un JSON valide ; elle est affichée telle que la base l’a écrite.',
    },
    aspect: {
      columns: 'les colonnes',
      primaryKey: 'la clé primaire',
      uniqueConstraints: 'les contraintes d’unicité',
      indexes: 'les index',
      foreignKeys: 'les clés étrangères',
      checkConstraints: 'les contraintes de vérification',
      comments: 'les commentaires',
      viewDefinition: 'la définition de la vue',
      unknown: 'la structure',
    },
  },
  pendingFeedback: {
    working: 'Traitement…',
    longWait:
      'Cela prend plus de temps que d’habitude. Vous pouvez continuer à patienter.',
  },
  taskProgress: {
    queued: 'En attente de démarrage',
    running: 'En cours',
    completed: 'Terminé',
    failed: 'Échec',
    canceled: 'Annulé',
    count: '{{processed}} sur {{total}}',
    processed: '{{processed}} traités',
    background: 'Cela continue si vous quittez cette page.',
  },
  listFeedback: {
    loading: 'Chargement',
    forbidden: 'Accès refusé',
    unauthenticated: 'Session expirée',
    refreshFailed:
      'Échec de l’actualisation ; affichage des données précédentes',
    retry: 'Réessayer',
    retrying: 'Nouvelle tentative…',
    clear: 'Effacer les filtres',
    signIn: 'Se connecter',
  },
  flowDiagram: {
    controls: 'Commandes du diagramme',
    fitView: 'Ajuster à la vue',
    fullscreen: 'Plein écran',
    exitFullscreen: 'Quitter le plein écran',
    escapeHint: 'Appuyez sur Échap pour quitter',
    leavesTo: 'Mène à',
    arrivesFrom: 'Vient de',
    otherRoutes: 'Autres chemins',
    minimap: 'Aperçu du diagramme',
    configure: 'Configurer',
    overview: 'Aperçu du diagramme',
    actualSize: 'Taille réelle',
    states: 'États',
    transitions: 'Transitions',
    configurable: 'Paramètres',
    current: 'Actuel',
    visited: 'Parcouru',
    initial: 'Initial',
    final: 'Final',
    state: 'État',
    zoomOut: 'Zoom arrière',
    zoomIn: 'Zoom avant',
    fit: 'Ajuster à la vue',
    empty: 'Aucun état à afficher.',
    loading: 'Mise en page du diagramme…',
    failed: 'Impossible de mettre en page ce diagramme.',
    nodeHelp: 'Appuyez sur Entrée ou Espace pour sélectionner un état.',
    edgeHelp: 'Appuyez sur Entrée ou Espace pour sélectionner une transition.',
  },
  settings: {
    listChanged: 'La liste a changé. Réessayez.',
    setup: {
      title: 'Prérequis de la fonctionnalité',
      checking: 'Vérification de la configuration actuelle…',
      checkAgain: 'Vérifier à nouveau',
      ready: 'Les prérequis vérifiés sont prêts.',
      missing: 'Vérifiez les éléments de configuration ci-dessous.',
      manageMembers: 'Gérer les membres',
      manageMembersFor: 'Gérer les membres de {{role}}',
      unavailable: 'Vérification impossible pour le moment. Réessayez.',
      signIn:
        'Votre session a expiré. Reconnectez-vous pour vérifier la configuration.',
      forbidden:
        "Vous n'avez pas accès à la vérification de cette configuration. Contactez un administrateur.",
      invalid:
        "Ce prérequis n'a pas pu être vérifié. Demandez au mainteneur de l'application de vérifier sa configuration.",
    },
    permissionManagement: 'Gestion des autorisations',
    defaultAccess: {
      title: 'Périmètres de données par défaut',
    },
    identityConflict: "Cet e-mail ou ce nom d'utilisateur est déjà utilisé.",
    signInAgain: 'Se reconnecter',
    title: 'Paramètres système',
    back: 'Retour',
    navigation: 'Navigation des paramètres',
    personal: {
      title: 'Paramètres personnels',
      navigation: 'Navigation des paramètres personnels',
      empty: 'Il n’y a pas encore de paramètres personnels.',
      appearance: {
        title: 'Préférences',
        description:
          'Choisissez votre langue d’interface, votre mode de couleur et votre thème.',
        pageDescription:
          'Choisissez votre propre langue d’interface, votre mode de couleur et votre thème. Les modifications ne s’appliquent qu’à votre compte.',
        languageSection: 'Langue',
        language: 'Langue de l’interface',
        appearanceSection: 'Mode de couleur et thème',
        preset: 'Thème',
      },
    },
    home: {
      empty: 'Aucun paramètre ne vous est encore accessible.',
    },
    permissionManagementDescription:
      'Définissez ce que chaque rôle peut ouvrir et faire, et les données qu’il peut voir.',
    users: 'Utilisateurs',
    roles: 'Rôles et autorisations',
    newUser: 'Nouvel utilisateur',
    newRole: 'Nouveau rôle',
    editRole: 'Modifier le rôle',
    name: 'Nom',
    enabled: 'Activé',
    disabled: 'Désactivé',
    cancel: 'Annuler',
    saving: 'Enregistrement…',
    confirm: 'Confirmer',
    discardTitle: 'Abandonner les modifications ?',
    discardHint: 'Vos modifications non enregistrées seront perdues.',
    failed: "La requête n'a pas pu aboutir. Réessayez.",
    invalidRequest:
      'Certaines valeurs ne sont pas valides. Vérifiez votre saisie ou vos filtres, puis réessayez.',
    retry: 'Réessayer',
    loading: 'Chargement',
    denied: "Vous n'avez pas accès. Contactez un administrateur.",
    missing: "Cette fiche n'existe pas ou a été supprimée.",
    conflict:
      'La requête est en conflit avec les données actuelles. Consultez la dernière version avant de réessayer.',
    sessionEnded: 'Votre session a expiré. Reconnectez-vous.',
    access: 'Accès',
    open: 'Ouvrir les paramètres système',
    leave: 'Quitter les paramètres système',
    search: 'Rechercher dans les paramètres',
    clearSearch: 'Effacer la recherche',
    noMatches: 'Aucun paramètre correspondant',
  },
  'auth.passwordResetSuccess':
    'Votre mot de passe a été réinitialisé. Connectez-vous avec votre nouveau mot de passe.',
  'auth.requestNewResetLink': 'Demander un nouveau lien de réinitialisation',
  formFeedback: {
    required: 'Remplissez ce champ.',
    invalidValue: 'Vérifiez cette valeur.',
    field: 'Cette valeur a été refusée. Vérifiez-la et réessayez.',
    invalid: 'Vérifiez les champs signalés et réessayez.',
    failed:
      'Enregistrement impossible. Votre saisie a été conservée. Réessayez.',
    network:
      'Connexion impossible. Vérifiez votre connexion et réessayez. Votre saisie a été conservée.',
    denied:
      'Votre accès actuel ne vous permet pas d’envoyer ce formulaire. Votre saisie a été conservée.',
  },
  'deviceApproval.title': 'Autoriser un appareil',
  'deviceApproval.description':
    "Une ligne de commande ou un autre appareil demande à se connecter en votre nom. N'approuvez que si vous avez vous-même lancé la connexion.",
  'deviceApproval.enterCode': 'Saisissez le code affiché par votre appareil.',
  'deviceApproval.codeLabel': 'Code',
  'deviceApproval.continue': 'Continuer',
  'deviceApproval.checking': 'Vérification du code…',
  'deviceApproval.confirm':
    'Vérifiez que ce code correspond à celui affiché par votre appareil.',
  'deviceApproval.client': 'Demandé par {{client}}',
  'deviceApproval.approve': 'Approuver',
  'deviceApproval.approving': 'Approbation…',
  'deviceApproval.deny': 'Refuser',
  'deviceApproval.denying': 'Refus…',
  'deviceApproval.approved':
    'Appareil approuvé. Revenez à votre terminal pour continuer ; vous pouvez fermer cette page.',
  'deviceApproval.denied':
    "Demande refusée. L'appareil n'a pas été connecté ; vous pouvez fermer cette page.",
  'deviceApproval.expired':
    'Ce code a expiré. Relancez la connexion sur votre appareil.',
  'deviceApproval.invalid':
    "Ce code n'est pas valide. Comparez-le à celui de votre appareil et réessayez.",
  'deviceApproval.notYours':
    "Ce code est déjà en cours d'approbation par un autre compte.",
  'deviceApproval.error': 'Une erreur est survenue. Réessayez.',
  'deviceApproval.retry': 'Réessayer',
  'deviceApproval.otherCode': 'Saisir un autre code',
  'auth.welcome': 'Bon retour parmi nous',
  'auth.loginDescription':
    "Connectez-vous avec votre nom d'utilisateur ou votre e-mail et votre mot de passe.",
  'auth.registerTitle': 'Créer un compte',
  'auth.registerDescription': 'Créez un compte pour commencer.',
  'auth.registrationAccepted': 'Demande d’inscription envoyée',
  'auth.registrationGuidance':
    'Essayez de vous connecter avec le nom d’utilisateur et le mot de passe envoyés. Si un compte existe déjà pour cette adresse e-mail, les nouvelles informations ne seront pas prises en compte. Connectez-vous avec votre compte d’origine ou récupérez votre mot de passe. Suivez les instructions de vérification de l’application avant de vous connecter.',
  'auth.forgotTitle': 'Mot de passe oublié',
  'auth.forgotDescription':
    'Saisissez votre e-mail ; si le compte existe, nous vous enverrons un lien de réinitialisation.',
  'auth.passwordResetUnavailable':
    "La réinitialisation du mot de passe en libre-service n'est pas activée. Contactez un administrateur pour réinitialiser votre mot de passe.",
  'auth.capabilityLoadFailed':
    'Impossible de vérifier si la réinitialisation du mot de passe est disponible.',
  'auth.retry': 'Réessayer',
  'auth.loading': 'Chargement',
  'auth.resetDescription':
    'Choisissez un nouveau mot de passe pour votre compte.',
  'auth.resetTitle': 'Réinitialiser le mot de passe',
  'auth.identifier': "Nom d'utilisateur ou e-mail",
  'auth.password': 'Mot de passe',
  'auth.signIn': 'Se connecter',
  'auth.signingIn': 'Connexion…',
  'auth.hidePassword': 'Masquer le mot de passe',
  'auth.showPassword': 'Afficher le mot de passe',
  'auth.forgotLink': 'Mot de passe oublié ?',
  'auth.noAccount': "Vous n'avez pas de compte ?",
  'auth.signUp': "S'inscrire",
  'auth.createAccount': 'Créer un compte',
  'auth.creatingAccount': 'Création du compte…',
  'auth.name': 'Nom',
  'auth.username': "Nom d'utilisateur",
  'auth.email': 'E-mail',
  'auth.confirmPassword': 'Confirmer le mot de passe',
  'auth.existingAccount': 'Vous avez déjà un compte ?',
  'auth.passwordMismatch': 'Les mots de passe ne correspondent pas.',
  'auth.resetting': 'Réinitialisation…',
  'auth.newPassword': 'Nouveau mot de passe',
  'auth.confirmNewPassword': 'Confirmer le nouveau mot de passe',
  'auth.invalidResetLink':
    'Ce lien de réinitialisation du mot de passe est invalide ou a expiré.',
  'auth.backToSignIn': 'Retour à la connexion',
  'auth.sendResetLink': 'Envoyer le lien de réinitialisation',
  'auth.sending': 'Envoi…',
  'auth.resetSent':
    'Si le compte existe, un lien de réinitialisation a été envoyé.',
  'auth.rememberPassword': 'Vous vous souvenez de votre mot de passe ?',
  'auth.methods': 'Méthodes de connexion',
  'auth.or': 'Ou continuer avec',
  'auth.continueWith': 'Continuer avec {provider}',
  'auth.about': 'À propos de cette application',
  'auth.platform': "Plateforme d'applications native IA",
  'auth.marketingTitleFirst': 'AI + NocoBase',
  'auth.marketingTitleSecond': 'Créez des systèmes métier fiables',
  'auth.marketingDescription':
    "Offrez à l'IA un framework frontend flexible pour façonner chaque expérience, tandis que NocoBase sécurise en profondeur les données, les autorisations et la gouvernance.",
  'auth.frontend': 'Frontend natif IA',
  'auth.frontendDescription':
    'Composez librement des interfaces sur un framework flexible.',
  'auth.foundation': 'Socle NocoBase',
  'auth.foundationDescription':
    'Données, contrôle d’accès et gouvernance fiables.',
  'auth.extensible': 'Extensible',
  'auth.extensibleDescription':
    'Personnalisez par la configuration, les points d’extension, les plugins ou la reprise de fichiers source précis.',
  'auth.marketingFooter': 'Liberté en surface. Confiance en profondeur.',
  'status.loading': 'Chargement',
  'status.refreshing': 'Actualisation',
  'status.loadingPage': 'Chargement de la page',
  'status.denied': 'Accès refusé',
  'status.pageFailed': 'Impossible de charger la page',
  'status.retry': 'Réessayer',
  'status.reloadPage': 'Recharger la page',
  'status.retryFailedDescription':
    'Le chargement échoue encore. Recharger toute la page peut aider ; les modifications non enregistrées de cette page pourraient être perdues.',
  'navigation.brandHome': 'Accueil {{title}}',
  'routeOverlay.close': 'Fermer',
  'routeOverlay.discardTitle': 'Abandonner les modifications ?',
  'routeOverlay.discardDescription':
    'Vos modifications n’ont pas été enregistrées et seront perdues.',
  'routeOverlay.keepEditing': 'Continuer la modification',
  'routeOverlay.discard': 'Abandonner',
  'status.deniedDescription': "Vous n'êtes pas autorisé à accéder à {{label}}.",
  'status.deniedPage': 'Vous n’avez pas l’autorisation d’ouvrir cette page.',
  'status.routeFailedDescription':
    "La route {{label}} de {{packageName}} n'a pas pu être chargée.",
  shell: {
    basedOnTemplate: 'Basé sur le modèle {{name}} v{{version}}',
    brandPartnership: 'AI + <brand>NocoBase</brand>',
    buildReliableSystems: 'Créez avec l’IA. Créez sur NocoBase.',
  },
  home: {
    platform: 'Créez des systèmes métier fiables avec l’IA + NocoBase',
    title: 'Décrivez-le, votre agent le construit',
    description:
      "Cette application se développe en dialoguant avec votre agent de code. Expliquez en termes simples ce dont l'activité a besoin, et il écrit les pages, les modèles de données, les API et les processus métier de ce projet.",
    steps: {
      describe: {
        title: 'Décrire le besoin',
        description:
          'Indiquez qui l’utilise, quelles données elle conserve et ce qui doit se passer.',
      },
      build: {
        title: "Laisser l'agent construire",
        description:
          'Il lit ce projet et ses fonctionnalités intégrées, puis écrit le code.',
      },
      review: {
        title: 'Vérifier et affiner',
        description:
          'Actualisez la page pour l’essayer, puis demandez des modifications de la même façon.',
      },
    },
    example: {
      title: 'Essayez une demande comme celle-ci',
      text: "Crée une application de bons de commande.\n\nUne commande comporte un numéro, un article, un demandeur, un montant et un statut d'approbation. Les demandeurs créent des commandes et ne voient que les leurs ; les approbateurs voient toutes les commandes en attente et les approuvent ou les refusent.\nAprès une décision, informe le demandeur dans la boîte de réception avec un lien vers la commande.",
      hint: 'Collez-la dans Claude Code, Codex, Cursor ou tout autre agent de code ouvert dans ce projet.',
    },
    capabilitiesTitle: 'Fonctionnalités intégrées',
    capabilitiesDescription:
      'Ces fonctionnalités sont prêtes à l’emploi, et votre agent les réutilise pour construire le métier.',
    prompt: {
      copy: 'Copier',
      copiedShort: 'Copié',
      copied: 'Prompt copié',
      copyFailed:
        'Copie impossible. Sélectionnez le texte et copiez-le manuellement.',
    },
    capabilitiesDescriptionWithNotEnabled:
      'Ces fonctionnalités sont fournies avec l’application et votre agent les réutilise pour développer. Celles marquées « Non activée » sont préinstallées : ouvrez-en une pour voir comment l’activer.',
    notEnabled: 'Non activée',
    notEnabledLabel: '{{title}}, non activée. Voir comment l’activer',
    capabilities: {
      approvals: {
        title: 'Approbations',
        description:
          'Soumettez et traitez des approbations, consultez leur historique et gérez des circuits d’approbation versionnés.',
      },
      auth: {
        title: 'Authentification',
        description:
          'Connexion, inscription, réinitialisation du mot de passe, vérification en deux étapes et authentification unique d’entreprise.',
      },
      authorization: {
        title: 'Autorisations',
        description:
          'Contrôlez qui ouvre quelles pages, effectue quelles actions et voit quelles données.',
      },
      workflow: {
        title: 'Flux de travail',
        description:
          'Faites avancer les fiches métier par étapes, avec attentes, délais et nouvelles tentatives.',
      },
      scheduler: {
        title: 'Tâches planifiées',
        description:
          'Exécutez des traitements métier selon un calendrier et voyez quand chaque tâche s’exécute ensuite et comment elle s’est déroulée.',
      },
      notification: {
        title: 'Notifications',
        description:
          'Envoyez des messages par la boîte de réception, l’e-mail ou des bots de messagerie lorsque des événements métier surviennent.',
      },
      mail: {
        title: 'E-mail',
        description:
          'Connectez des boîtes Gmail, Microsoft 365 ou IMAP pour lire, répondre et envoyer des e-mails professionnels.',
      },
      file: {
        title: 'Stockage de fichiers',
        description:
          'Choisissez où sont conservés les pièces jointes et les fichiers téléversés.',
      },
      agents: {
        title: 'Agent IA',
        description:
          'L’assistant intégré avec lequel discuter, avec des compétences, le choix du modèle et le suivi de l’utilisation.',
      },
      knowledge: {
        title: 'Base de connaissances',
        description:
          'Organisez les documents et les consignes de l’équipe, recherchez-les par le sens et fournissez-les à l’agent IA comme contexte.',
      },
      users: {
        title: 'Utilisateurs',
        description:
          'Invitez des membres et gérez les comptes et les départements.',
      },
      apiKeys: {
        title: 'Clés API',
        description:
          'Délivrez des clés pour les intégrations et les scripts, consultez-les ou révoquez-les à tout moment.',
      },
      databaseExplorer: {
        title: 'Explorateur de base de données',
        description:
          'Parcourez en lecture seule les tables, champs, index et contraintes des bases de données de l’application.',
      },
      appearance: {
        title: 'Apparence et langue',
        description:
          'Changez le thème, le mode clair ou sombre et la langue de l’interface.',
      },
    },
  },
  appearance: {
    title: 'Apparence',
    mode: 'Mode de couleur',
    preset: 'Thème',
    light: 'Clair',
    dark: 'Sombre',
    system: 'Système',
    themes: {
      default: 'Aéré',
      compact: 'Compact',
    },
    saveFailed: 'Impossible d’enregistrer votre préférence. Réessayez.',
  },
  app: {
    title: 'NocoSupport',
  },
  actions: {
    done: 'Terminé',
    close: 'Fermer',
    save: 'Enregistrer',
    cancel: 'Annuler',
    confirm: 'Confirmer',
    language: 'Langue',
  },
  notices: {
    serverLocaleFallback:
      'Le serveur ne prend pas en charge cette langue ; les messages du serveur seront donc en anglais.',
    languageChangeFailed:
      'Impossible de changer de langue. Veuillez réessayer.',
  },
  account: {
    signOutFailed: 'Impossible de se déconnecter. Veuillez réessayer.',
    openMenu: 'Ouvrir le menu du compte',
    fallback: 'Compte',
    signOut: 'Se déconnecter',
    signingOut: 'Déconnexion…',
  },
  navigation: {
    resources: 'Ressources',
    home: 'Accueil',
    open: 'Ouvrir la navigation',
    close: 'Fermer la navigation',
    expand: 'Déplier la navigation',
    collapse: 'Replier la navigation',
    toggle: 'Déplier ou replier la navigation',
    label: "Navigation de l'application",
    description: 'Accédez à une page de cette application.',
    breadcrumb: "Fil d'Ariane",
    breadcrumbMore: 'Afficher les niveaux intermédiaires',
    moreActions: 'Plus d’actions',
    back: 'Retour',
    backTo: 'Retour à {{label}}',
  },
  dataTable: {
    noResults: 'Aucun résultat.',
    sortAscending: 'Croissant',
    sortDescending: 'Décroissant',
    sort: 'Trier',
    sortBy: 'Trier par',
    filters: 'Filtres',
    filtersApplied: 'Filtres ({{count}})',
    selectPage: 'Tout sélectionner sur cette page',
    hideColumn: 'Masquer',
    view: 'Affichage',
    toggleColumns: 'Afficher les colonnes',
    selectedCount: '{{selected}} ligne(s) sélectionnée(s) sur {{total}}.',
    rowsPerPage: 'Lignes par page',
    pageOf: 'Page {{page}} sur {{pageCount}}',
    firstPage: 'Aller à la première page',
    previousPage: 'Aller à la page précédente',
    nextPage: 'Aller à la page suivante',
    lastPage: 'Aller à la dernière page',
    filter: 'Filtrer',
    conditionField: 'Champ',
    conditionOp: 'Condition',
    conditionValue: 'Valeur',
    addCondition: 'Ajouter un filtre',
    removeCondition: 'Retirer {{condition}}',
    ops: {
      eq: 'est',
      ne: 'n’est pas',
      contains: 'contient',
      gte: 'est au moins',
      lte: 'est au plus',
      empty: 'est vide',
      notEmpty: 'n’est pas vide',
    },
    resizeColumn:
      'Faites glisser pour redimensionner ; double-cliquez pour ajuster au contenu',
  },
  datePicker: {
    placeholder: 'Choisir une date',
    rangePlaceholder: 'Choisir une période',
    clear: 'Effacer',
  },
  'network.offline': 'Vous êtes hors ligne. Vérifiez votre connexion réseau.',
  'network.unstable':
    'La connexion réseau est instable : les pages ne peuvent pas se mettre à jour automatiquement pour le moment. Reconnexion…',
  'network.retry': 'Réessayer maintenant',
  'network.showMore': 'Afficher l’avis complet',
  'network.showLess': 'Afficher moins',
  'navigation.contentFailed': 'Impossible de charger cette navigation.',
};

export default system;
