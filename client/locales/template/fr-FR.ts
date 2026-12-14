import type { SystemResource } from '../system/en-US.js';

/**
 * The template's copy (`../system/en-US.ts`: the shell, the sign-in pages, shared components, the Settings pages and the
 * Database Explorer) in fr-FR. The template ships only English and Chinese, so this file is the application's own and a
 * template upgrade leaves it alone; one that adds keys to the English fails the type check here until they are
 * translated. Taken from NocoCRM's translation of the same template copy.
 */
const system: SystemResource = {
  databaseExplorer: {
    title: 'Explorateur de base de données',
    description:
      'Parcourez les connexions de base de données, les tables et les champs de l’application.',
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
    tablesMatched_one: '{{count}} table sur {{total}} correspond',
    tablesMatched_other: '{{count}} tables sur {{total}} correspondent',
    loadingTables_one: 'Chargement des tables… {{count}} lues jusqu’ici',
    loadingTables_other: 'Chargement des tables… {{count}} lues jusqu’ici',
    truncated_one:
      'Seule la première table ({{count}}) est listée ; la recherche ne porte que sur elle.',
    truncated_other:
      'Seules les {{count}} premières tables sont listées ; la recherche ne porte que sur ces tables.',
    partial_one:
      'Le chargement s’est arrêté après {{count}} table ; la recherche ne porte que sur ces tables.',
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
    searchFields: 'Rechercher par nom, titre ou type de champ',
    fieldCount_one: '{{count}} champ',
    fieldCount_other: '{{count}} champs',
    fieldsMatched_one: '{{count}} champ sur {{total}} correspond',
    fieldsMatched_other: '{{count}} champs sur {{total}} correspondent',
    column: {
      field: 'Champ',
      type: 'Type',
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
      noResults: 'Aucun résultat',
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
    empty: 'Aucune donnée pour l’instant',
    noResults: 'Aucun résultat',
    forbidden: 'Accès refusé',
    unauthenticated: 'Session expirée',
    failed: 'Impossible de charger la liste',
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
    workflows: {
      title: 'Gestion des workflows',
      description:
        'Consultez les définitions de workflows et l’historique des exécutions.',
      definitions: 'Définitions',
      executions: 'Exécutions',
      managementHint:
        'Dans le dépôt de votre projet, décrivez à l’agent le workflow que vous voulez créer, modifier ou supprimer.',
      documentation: 'Voir la documentation',
      emptyExecutions:
        'Aucune exécution de workflow n’a encore été enregistrée.',
    },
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
      kindBusiness: 'opérations métier',
      kindTable: 'table de données',
      kindLabel: '{{title}} ({{kind}})',
      noResourcesShort: 'Aucun objet configurable disponible',
      scopeInvalid:
        'Choisissez un périmètre de données valide ou complétez ses conditions de filtre.',
      deleteChanged:
        'Cette règle a été modifiée ou supprimée. La liste a été actualisée ; vérifiez-la avant de supprimer.',
      filterDescription:
        'Appliquez des conditions à ce brouillon de règle, puis enregistrez la règle pour les rendre effectives.',
      fieldLabels: {
        name: 'Nom',
        id: 'ID',
      },
      delete: 'Supprimer',
      title: 'Périmètres de données par défaut',
      description:
        "Ajoute un accès aux données pour les utilisateurs autorisés à effectuer l'opération, combiné aux périmètres accordés par les rôles et soumis aux règles de restriction.",
      manage: 'Gérer les périmètres de données par défaut',
      new: 'Nouveau périmètre par défaut',
      edit: 'Détails du périmètre par défaut',
      resource: 'Objet métier',
      chooseResource: 'Choisissez un objet métier',
      action: 'Opération',
      scope: 'Périmètre de données',
      scopes: 'Opérations et périmètres de données',
      none: 'Aucun périmètre par défaut',
      all: 'Toutes les fiches',
      custom: 'Filtre personnalisé',
      records: 'Fiches sélectionnées ({{count}})',
      retained: 'Conserver la configuration existante',
      search: 'Rechercher des objets métier ou des clés',
      noResources:
        "Chaque objet métier disponible a déjà une règle par défaut, ou aucun objet configurable n'est enregistré.",
      unsupported:
        'Cette règle contient une configuration absente du catalogue actuel des plugins. Elle est conservée et affichée en lecture seule.',
      changed:
        "Cette règle a été modifiée ou supprimée pendant votre édition. Rechargez-la avant d'enregistrer. Votre brouillon n'a pas été enregistré.",
      duplicate:
        'Cette clé ou cet objet métier a déjà une règle par défaut. Utilisez une autre clé ou modifiez la règle existante.',
      invalid:
        "La configuration n'est pas acceptée. Vérifiez l'objet métier, l'opération et le périmètre de données.",
      keyRequired: 'Saisissez une clé autre que options, subjects ou records.',
      resourceRequired: 'Choisissez un objet métier.',
      reload: 'Recharger la règle',
      saved: 'Périmètre par défaut « {{name}} » enregistré',
      deleted: 'Périmètre par défaut « {{name}} » supprimé',
      deleteTitle: 'Supprimer le périmètre par défaut « {{name}} » ?',
      deleteHint:
        "Cela retire l'accès de base fourni par cette règle. Les autorisations des rôles et les autres règles sont conservées. Cette action est irréversible.",
      back: 'Retour aux périmètres par défaut',
      open: 'Voir / modifier',
    },
    scopeHintFor: 'À propos de la portée des données pour {{name}}',
    scopeExplanation:
      "Chaque portée s'applique aux données correspondantes. L'opération doit aussi passer ses propres contrôles d'autorisation.",
    noAdditionalScopeHint:
      "Ce rôle n'ajoute aucune fiche. L'accès effectif dépend aussi des autres rôles et des règles par défaut, de partage et de restriction.",
    systemToolsHint:
      "Gérer la configuration et les outils du système. Vérifiez les fonctions incluses dans chaque action avant d'accorder l'accès.",
    userAccountsHint:
      'Gérer les informations des utilisateurs, la sécurité des comptes et les attributions de rôles. Examinez chaque autorisation séparément.',
    businessOperationsHint:
      'Choisissez les opérations que ce rôle peut effectuer et les données que chaque opération peut utiliser.',
    roleAssignment: 'Attribution des rôles',
    accountSecurity: 'Sécurité du compte',
    userInformation: "Informations de l'utilisateur",
    unnamedPage: 'Page sans nom ({{path}})',
    revokeRoles: 'Retirer les rôles',
    keyConflict: 'Cette clé de rôle est déjà utilisée.',
    userPermissions: 'Utilisateurs et comptes',
    readUsers: 'Voir les utilisateurs',
    createUsers: 'Créer des utilisateurs',
    updateUsers: 'Modifier les utilisateurs',
    inviteUsers: 'Inviter des utilisateurs',
    deleteUsers: 'Supprimer des utilisateurs',
    resetUserPassword: 'Réinitialiser le mot de passe',
    assignRole: 'Attribuer des rôles',
    actionSaved: 'Accès de « {{name}} » mis à jour',
    identityConflict: "Cet e-mail ou ce nom d'utilisateur est déjà utilisé.",
    signInAgain: 'Se reconnecter',
    reload: 'Recharger le rôle',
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
          'Les mêmes choix que Langue et Thème dans le menu du compte. Ils s’appliquent à vous dans ce navigateur.',
      },
    },
    home: {
      empty: 'Aucun paramètre ne vous est encore accessible.',
    },
    permissionManagementDescription:
      'Définissez ce que chaque rôle peut ouvrir et faire, et les données qu’il peut voir.',
    users: 'Utilisateurs',
    roles: 'Rôles et autorisations',
    rolesDescription: 'Définir ce que chaque rôle peut consulter et faire.',
    roleSearch: 'Rechercher par nom de rôle',
    newUser: 'Nouvel utilisateur',
    editUserFor: 'Modifier {{name}}',
    newRole: 'Nouveau rôle',
    editRole: 'Modifier le rôle',
    name: 'Nom',
    username: "Nom d'utilisateur",
    email: 'E-mail',
    password: 'Mot de passe initial',
    roleType: 'Type de rôle',
    roleName: 'Nom du rôle',
    key: 'Clé',
    status: 'Statut',
    actions: 'Actions',
    actionsFor: 'Actions pour {{name}}',
    all: 'Tous les statuts',
    enabled: 'Activé',
    disabled: 'Désactivé',
    clear: 'Effacer les filtres',
    noResults: 'Aucun résultat',
    clearHint: 'Essayez une autre recherche ou effacez les filtres.',
    noUsers: "Aucun utilisateur pour l'instant",
    noRoles: "Aucun rôle pour l'instant",
    create: 'Créer',
    edit: 'Modifier',
    save: 'Enregistrer',
    cancel: 'Annuler',
    saving: 'Enregistrement…',
    confirm: 'Confirmer',
    enable: 'Activer',
    disable: 'Désactiver',
    revokeSessions: 'Fermer les sessions',
    created: 'Utilisateur « {{name}} » créé',
    saved: '« {{name}} » enregistré',
    rolesSaved: 'Rôles de « {{name}} » mis à jour',
    required: 'Renseignez ce champ',
    protected: 'Protégé',
    custom: 'Personnalisé',
    protectedHint:
      'Ce rôle est protégé. Seules les modifications explicitement autorisées sont disponibles.',
    unsaved: 'Modifications non enregistrées',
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
    previous: 'Précédent',
    next: 'Suivant',
    total_one: '{{count}} utilisateur',
    total_other: '{{count}} utilisateurs',
    access: 'Accès',
    expandPermissionGroup: 'Développer {{name}}',
    collapsePermissionGroup: 'Réduire {{name}}',
    pagesOutsideNavigation: 'Pages hors navigation',
    configurationPermissions: 'Autorisations de configuration',
    configurationPermissionsHint:
      "Contrôle l'accès et les actions pour les paramètres système, la gestion des utilisateurs et la configuration métier. Seules les fonctionnalités réelles de l'application sont affichées.",
    permissionSearch: 'Rechercher des catégories, groupes ou autorisations',
    permissionAll: 'Tout',
    permissionGranted: 'Accordé',
    permissionUngranted: 'Non accordé',
    permissionStatus: 'État de l’autorisation',
    permissionClearSearch: 'Effacer la recherche',
    permissionCollapseAll: 'Tout replier',
    permissionExpandAll: 'Tout déplier',
    enabledOnly: 'Activées uniquement',
    noPermissions: 'Aucune autorisation à configurer',
    permissionEmptyHint:
      "Demandez au développeur de l'application d'exposer les autorisations que ce rôle peut configurer.",
    permissionReadOnlyHint: 'Ces autorisations sont en lecture seule.',
    permissionManagedHint: "Cette autorisation est gérée par l'application.",
    permissionSaveHint:
      "Les modifications des autorisations prennent effet après l'enregistrement.",
    permissionCategories: "Catégories d'autorisations",
    selectAllPermissions: 'Toutes',
    dataRanges: 'Portées des données ({{count}})',
    selectVisiblePermissions:
      'Sélectionner les autorisations visibles dans {{name}}',
    permissionSummary: '{{enabled}} sur {{total}} activées',
    preservedRecordScope: 'Conserver la configuration existante',
    noRecordScope: 'Utiliser les règles par défaut',
    permissionFilter: {
      limit: "Jusqu'à 20 conditions",
      configure: 'Conditions',
      title: 'Configurer le filtre des fiches',
      description:
        'Appliquez des conditions au brouillon du rôle, puis enregistrez le rôle pour les rendre effectives.',
      all: 'Toutes les conditions',
      any: "L'une des conditions",
      field: 'Champ',
      operator: 'Opérateur',
      valueType: 'Type de valeur',
      value: 'Valeur',
      text: 'Texte',
      number: 'Nombre',
      boolean: 'Booléen',
      true: 'Oui',
      false: 'Non',
      add: 'Ajouter une condition',
      remove: 'Retirer',
      cancel: 'Annuler',
      apply: 'Appliquer',
      invalid:
        'Choisissez des champs valides et renseignez toutes les valeurs. Ajoutez au moins une condition.',
      advanced:
        'Ce filtre existant utilise des conditions avancées. Il sera conservé, sauf si vous le reconfigurez explicitement.',
      reconfigure: 'Reconfigurer',
      operators: {
        $eq: 'Égal à',
        $ne: 'Différent de',
        $includes: 'Contient',
        $gt: 'Supérieur à',
        $gte: 'Au moins',
        $lt: 'Inférieur à',
        $lte: 'Au plus',
        $empty: 'Est vide',
        $notEmpty: "N'est pas vide",
      },
    },
    copyOfRole: '{{name}} (copie)',
    selectRole: 'Sélectionner un rôle',
    duplicateRole: 'Dupliquer en nouveau rôle',
    discardChanges: 'Abandonner les modifications',
    unrestrictedRole: 'Toutes les autorisations',
    openPage: 'Ouvrir la page',
    escalation: {
      roles:
        "Toute personne pouvant créer ou modifier des rôles peut accorder n'importe quelle autorisation à n'importe quel rôle, y compris le sien. Le serveur ne la limite pas aux autorisations qu'elle détient : n'accordez ce droit qu'à des administrateurs de confiance.",
      users:
        "Attribuer des rôles donne aux utilisateurs tout ce que ces rôles permettent, y compris les rôles d'administrateur. N'accordez ce droit qu'à des administrateurs de confiance.",
    },
    permissionEditor: {
      menusTab: 'Accès aux pages',
      objectsTab: 'Opérations',
      settingsTab: 'Paramètres système',
      tabCount: '{{count}} / {{total}}',
      noMenus: 'Aucune page',
      emptyPage:
        "« {{menu}} » est ouverte à ce rôle, mais il ne peut pas encore consulter {{object}} : la page s'ouvre vide.",
      openView: 'Activer « {{action}} »',
      opensWith: 'Affiché avec « {{action}} »',
      attention_one: '{{count}} page requiert votre attention',
      attention_other: '{{count}} pages requièrent votre attention',
      objects: 'Opérations',
      search: 'Rechercher des objets ou des opérations',
      clearSearch: 'Effacer la recherche',
      noResults: 'Aucun objet ni aucune opération correspondante',
      empty:
        "Cette application ne déclare encore aucune opération. Les opérations comme « Consulter les clients » sont déclarées lors du développement d'une fonctionnalité métier, puis apparaissent ici pour être activées avec un périmètre de données.",
      objectEnabled: '{{enabled}} sur {{total}} activées',
      objectOff: 'Désactivé',
      enableAll: 'Tout activer',
      viewOnly: 'Consultation seule',
      disableAll: 'Tout désactiver',
      sameAsView: 'Comme la consultation ({{scope}})',
      sameAsObjectView: 'Comme la consultation de {{object}} ({{scope}})',
      needsView: 'Nécessite la consultation de {{object}}',
      scopeFor: 'Périmètre de données de {{action}}',
      scopeForSlot: '{{action}} : {{scope}}',
      managed: "Géré par l'application",
      unrestrictedTitle: 'Toutes les autorisations (sans restriction)',
      unrestrictedDescription:
        "Ce rôle ouvre toutes les pages et effectue toutes les opérations sur toutes les données, y compris les pages et opérations ajoutées plus tard. Il n'y a rien à configurer.",
      confirmDisable_one:
        'Désactiver {{actions}} désactive aussi {{dependents}}, qui en dépend.',
      confirmDisable_other:
        'Désactiver {{actions}} désactive aussi {{dependents}}, qui en dépendent.',
      confirm: 'Désactiver',
      dismiss: 'Fermer',
      noticeScopeReset_one:
        '{{actions}} suit de nouveau le périmètre de consultation ({{view}}).',
      noticeScopeReset_other:
        '{{actions}} suivent de nouveau le périmètre de consultation ({{view}}).',
      noticeAutoEnabled: 'Également activé, car nécessaire : {{actions}}.',
      noticeStaysOff: '{{action}} reste désactivé.',
      noticeTurnOnFirst_one:
        "Cela nécessite {{actions}}, qui n'est jamais activé automatiquement. Activez-le d'abord.",
      noticeTurnOnFirst_other:
        "Cela nécessite {{actions}}, qui ne sont jamais activés automatiquement. Activez-les d'abord.",
      noticeManagedRequirement_one:
        "Cela nécessite {{actions}}, géré par l'application et impossible à activer ici.",
      noticeManagedRequirement_other:
        "Cela nécessite {{actions}}, gérés par l'application et impossibles à activer ici.",
      noticeManagedDependent_one:
        "Rien n'a été désactivé : {{actions}} est géré par l'application et en dépend.",
      noticeManagedDependent_other:
        "Rien n'a été désactivé : {{actions}} sont gérés par l'application et en dépendent.",
      attention_many: '{{count}} pages requièrent votre attention',
      confirmDisable_many:
        'Désactiver {{actions}} désactive aussi {{dependents}}, qui en dépendent.',
      noticeScopeReset_many:
        '{{actions}} suivent de nouveau le périmètre de consultation ({{view}}).',
      noticeTurnOnFirst_many:
        "Cela nécessite {{actions}}, qui ne sont jamais activés automatiquement. Activez-les d'abord.",
      noticeManagedRequirement_many:
        "Cela nécessite {{actions}}, gérés par l'application et impossibles à activer ici.",
      noticeManagedDependent_many:
        "Rien n'a été désactivé : {{actions}} sont gérés par l'application et en dépendent.",
    },
    recordScope: 'Portée des fiches',
    levelFor: 'Portée de « {{name}} »',
  },
  'auth.preparingSession': 'Préparation de votre session…',
  'auth.connectionFailed': 'Connexion impossible',
  'auth.connectionFailedDescription':
    'La connexion en temps réel n’a pas pu être établie. Réessayez pour accéder à l’application, ou déconnectez-vous.',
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
  'navigation.brandHome': 'Accueil NocoSupport',
  'navigation.brandApps': 'Applications NocoBase',
  'routeOverlay.close': 'Fermer',
  'routeOverlay.discardTitle': 'Abandonner les modifications ?',
  'routeOverlay.discardDescription':
    'Vos modifications n’ont pas été enregistrées et seront perdues.',
  'routeOverlay.keepEditing': 'Continuer la modification',
  'routeOverlay.discard': 'Abandonner',
  'status.deniedDescription': "Vous n'êtes pas autorisé à accéder à {{label}}.",
  'status.routeFailedDescription':
    "La route {{label}} de {{packageName}} n'a pas pu être chargée.",
  shell: {
    basedOnTemplate: 'Basé sur le modèle {{name}} v{{version}}',
    brandPartnership: 'AI + <brand>NocoBase</brand>',
    buildReliableSystems: 'Créez des systèmes métier fiables',
  },
  home: {
    platform: "NocoBase · Plateforme d'applications native IA",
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
      'Votre agent les utilise directement au lieu de les développer de zéro. Ouvrez-en une pour obtenir un prompt que vous pouvez modifier et copier.',
    viewPrompts: 'Voir les prompts ({{count}})',
    prompt: {
      label: 'Prompt',
      hint: 'Adaptez le prompt à votre activité avant de le copier. Les modifications ne sont pas conservées après la fermeture de la fenêtre.',
      copy: 'Copier',
      copiedShort: 'Copié',
      copied: 'Prompt copié',
      copyFailed:
        'Copie impossible. Sélectionnez le texte et copiez-le manuellement.',
      reset: 'Rétablir par défaut',
    },
    capabilities: {
      auth: {
        title: 'Authentification',
        description:
          'Connexion, inscription, réinitialisation du mot de passe et authentification unique (SSO) d’entreprise.',
        prompts: {
          disableSignUp: {
            label: 'Fermer les inscriptions',
            text: "Cette application est réservée aux employés de l'entreprise. Les administrateurs créent tous les comptes.\nDésactive l'inscription libre et retire le lien d'inscription de la page de connexion.\nLes employés existants doivent toujours pouvoir se connecter avec leur compte et leur mot de passe.\nConserve le lien « Mot de passe oublié ».",
          },
          companySso: {
            label: 'SSO d’entreprise',
            text: "Permets aux employés de se connecter via la plateforme d'identité de l'entreprise en OIDC.\n\nConserve la connexion par compte et mot de passe et ajoute un bouton « Compte d'entreprise ».\nLe bouton ouvre la plateforme d'identité de l'entreprise. Après une connexion réussie, reviens à la page d'accueil de l'application.\n\nAutorise la première connexion à créer un compte applicatif, identifié par l'identifiant utilisateur stable de la plateforme.\nNe lie pas automatiquement les comptes en comparant les noms ou les e-mails. Les nouveaux comptes reçoivent les autorisations par défaut de l'application.\n\nListe les informations que l'administrateur de la plateforme d'identité doit fournir et l'URL de rappel qu'il doit enregistrer.",
          },
          apiKeys: {
            label: 'Clés API',
            text: "Ajoute une entrée « Clés d'intégration » au menu utilisateur, en utilisant la fonctionnalité de clés API intégrée à l'application.\nLes employés ne gèrent que les clés qu'ils ont créées, en saisissant un objet et une durée de validité en jours.\nAffiche la clé complète une seule fois après sa création, en invitant à la copier et à la conserver immédiatement.\nListe pour chaque clé son nom, un fragment identifiable, son statut, son expiration et sa dernière utilisation, et permets de la révoquer après confirmation.\nN'affiche jamais la clé complète dans la liste, les journaux ou les détails.",
          },
        },
      },
      dataSources: {
        title: 'Sources de données',
        description:
          "Choisissez la base de données de l'application et exploitez les données métier de bases externes existantes.",
        prompts: {
          postgres: {
            label: 'Changer de base de données',
            text: "Passe la base de données de l'application de SQLite à PostgreSQL.\nLis les informations de connexion depuis la configuration d'exécution du serveur, pas depuis le code source.\nExplique quel pilote de base de données installer et quels paramètres renseigner, et rappelle-moi que les données existantes ne sont pas migrées automatiquement.",
          },
          externalDatabase: {
            label: 'Base de données externe',
            text: "Connecte la base de données financière existante de l'entreprise comme source de données externe en lecture seule ; ne modifie pas ses tables.\nAssocie les enregistrements par numéro de fournisseur et ajoute une section « Règlement » aux détails du fournisseur, affichant le cycle de règlement, la limite de crédit et le statut de règlement, avec l'indication de sa source.\nContinue de lire les coordonnées des fournisseurs depuis la base de données de l'application, et lis les données de règlement directement depuis la base externe sans les importer.\nLis les identifiants de connexion depuis la configuration d'exécution du serveur.",
          },
        },
      },
      authorization: {
        title: 'Autorisations',
        description:
          'Contrôlez qui peut ouvrir quelles pages, exécuter quelles actions et voir quelles données.',
        prompts: {
          jobs: {
            label: 'Postes',
            text: "Crée les postes « Demandeur d'achat » et « Approbateur de commandes » pour l'application.\nLes demandeurs d'achat peuvent accéder à la page des commandes et voir les commandes qu'ils ont demandées.\nLes approbateurs de commandes peuvent accéder à la page des commandes, voir les commandes, et approuver ou refuser les commandes en attente.\nSeuls les administrateurs de l'application peuvent modifier les autorisations et les affectations.\nUtilise la fonctionnalité d'autorisation existante de l'application afin que les administrateurs puissent ajuster les autorisations et affecter des personnes par la suite.",
          },
          dataScopes: {
            label: 'Périmètres de données',
            text: "Permets aux demandeurs d'achat de ne voir que leurs propres commandes, en utilisant le champ demandeur de la commande pour déterminer à qui elle appartient.\nLes approbateurs de commandes peuvent voir toutes les commandes et traiter les approbations en attente.\nLes administrateurs peuvent ajuster le périmètre de consultation des commandes de chaque poste dans son ensemble d'autorisations.",
          },
          restrictions: {
            label: 'Restrictions',
            text: "Bob aide temporairement à vérifier les bons de commande et ne peut voir que les commandes de 2 000 ou moins.\nAjoute une limite de montant à son action « Voir les commandes », en conservant son poste et ses périmètres de données existants.\nApplique la limite à ses propres commandes et aux commandes partagées avec lui.\nLes administrateurs peuvent modifier le montant ou supprimer la règle ; avant la suppression, explique que son périmètre visible peut s'élargir.",
          },
        },
      },
      workflow: {
        title: 'Flux de travail',
        description:
          'Faites avancer les documents métier par étapes, avec attentes, délais, nouvelles tentatives et un historique de qui a fait quoi.',
        prompts: {
          stages: {
            label: 'Étapes',
            text: "Ajoute un processus aux bons de commande : En attente d'approbation → En attente d'achat → Reçue → Terminée.\nLes approbateurs approuvent ou refusent ; un refus exige un motif et renvoie la commande au demandeur pour qu'il la corrige et la soumette à nouveau.\nUne fois l'achat passé par l'acheteur, la commande est en attente d'achat ; la confirmation de livraison avec un bon de réception signé la fait passer à Reçue, et la confirmation du demandeur la termine.\nLes détails de la commande ne proposent que les actions de l'étape en cours, et une modification ordinaire ne peut pas changer l'étape.\nVérifie les étapes et les informations obligatoires côté serveur, et n'écrase jamais un résultat déjà soumis par quelqu'un d'autre.",
          },
          backgroundExport: {
            label: 'Export en arrière-plan',
            text: "Ajoute une page de rapport des commandes qui exporte les commandes existantes au format CSV.\nAprès soumission, l'export attend d'être traité, est généré en arrière-plan et se termine avec un lien de téléchargement.\nAffiche l'étape en cours, le nom du fichier, le nombre de commandes exportées, ainsi que l'historique de la soumission et du traitement par le système.\nRelance la génération en échec selon des règles, et conserve un échec définitif pour que le responsable le traite ; une nouvelle exécution ne doit pas créer de fichiers de rapport en double.\nConserve la progression et le résultat visibles après une actualisation de la page, et n'autorise que les personnes habilitées à exporter les commandes.",
          },
          history: {
            label: 'Historique',
            text: "Affiche l'étape en cours et l'historique de traitement dans les détails de la commande.\nChaque entrée indique qui a agi, quand, l'action, l'étape avant et après, ainsi que le motif de refus ou le bon de réception signé le cas échéant.\nIndique que les actions exécutées automatiquement l'ont été par le système.\nConserve la progression et l'historique après une actualisation de la page, afin de pouvoir revoir tout le processus une fois terminé.",
          },
        },
      },
      scheduler: {
        title: 'Tâches planifiées',
        description:
          'Exécutez des traitements métier à heures fixes, et consultez la prochaine exécution et ses résultats.',
        prompts: {
          reminder: {
            label: 'Rappel quotidien',
            text: "Ajoute un rappel « Commandes en attente » à l'application de commandes existante.\n\nChaque jour ouvré à 09:00, heure de Pékin, recherche les commandes en attente d'approbation, regroupe-les par approbateur et envoie à chaque approbateur une notification dans l'application.\nIndique le nombre de commandes en attente avec un lien vers la liste des commandes en attente. N'envoie rien s'il n'y a aucune commande en attente.\nLes administrateurs peuvent consulter la planification et l'historique des exécutions, et suspendre ou reprendre les rappels.",
          },
          weeklyReport: {
            label: 'Rapport hebdomadaire',
            text: "Chaque lundi à 08:00, heure de Pékin, génère la synthèse des ventes de la semaine précédente et notifie le responsable commercial.\nInclus le chiffre d'affaires, le nombre de commandes et les totaux par région. Les administrateurs peuvent consulter la tâche et l'historique des exécutions.",
          },
        },
      },
      notification: {
        title: 'Notifications',
        description:
          "Envoyez des messages dans l'application, des e-mails ou des messages de bot de groupe lorsqu'un événement se produit.",
        prompts: {
          inApp: {
            label: "Message dans l'application",
            text: "Ajoute l'approbation des commandes à l'application actuelle et informe les demandeurs des résultats par des messages dans l'application.\n\nLes commandes comportent un numéro, un nom, un demandeur, un montant et un statut d'approbation.\nLes demandeurs peuvent voir leurs propres commandes. Les approbateurs peuvent voir les commandes en attente et les approuver ou les refuser. Réutilise les fonctionnalités de commande et d'approbation existantes si elles sont disponibles.\n\nAprès approbation ou refus, envoie un seul message dans l'application, uniquement au demandeur de la commande.\nLe titre indique si la commande a été approuvée ou refusée. Le corps comprend le numéro de commande, le nom et le résultat de l'approbation.\nUn clic sur le message ouvre les détails de la commande correspondante.\nN'envoie rien tant que l'approbation est en attente. Ne notifie qu'une seule fois pour un même résultat d'approbation.\nUn échec de notification n'affecte pas le résultat d'approbation enregistré.",
          },
          email: {
            label: 'E-mail',
            text: "Ajoute l'e-mail aux notifications d'approbation de commande existantes, en utilisant le canal e-mail configuré dans l'application.\n\nAprès l'approbation ou le refus d'une commande, envoie le résultat à l'adresse e-mail du compte du demandeur.\nIndique le numéro de commande dans l'objet, et le nom de la commande et le résultat dans le corps.\nConserve les messages existants dans l'application. Si le demandeur n'a pas d'adresse e-mail, envoie uniquement le message dans l'application.\nUn échec d'envoi de l'e-mail ne doit pas affecter le résultat de l'approbation ni le message dans l'application.",
          },
        },
      },
      mail: {
        title: 'E-mail',
        description:
          'Connectez des boîtes mail personnelles, puis lisez, répondez et envoyez des e-mails professionnels.',
        prompts: {
          providers: {
            label: 'Fournisseur de messagerie',
            text: "Configure mailbox.org pour l'application dans mail.providers de la configuration du serveur :\n- Serveur entrant IMAP : imap.mailbox.org, port 993, SSL/TLS.\n- Serveur sortant SMTP : smtp.mailbox.org, port 465, SSL/TLS.\nLes utilisateurs saisissent leur propre adresse e-mail, nom d'utilisateur et mot de passe sur la page des comptes de messagerie, et choisissent la date à partir de laquelle démarre la première synchronisation ; n'écris jamais les mots de passe des boîtes mail dans la configuration ou le code source.",
          },
          mailCenter: {
            label: 'Centre de messagerie',
            text: "La messagerie est intégrée à cette application ; réutilise-la au lieu de la redévelopper ou d'installer un autre plugin.\nAjoute à la navigation les pages « Centre de messagerie » et « Comptes de messagerie », en utilisant l'espace de travail de messagerie et la page des comptes de messagerie fournis par la fonctionnalité de messagerie.\nLes utilisateurs peuvent connecter leurs propres boîtes mail, synchroniser les messages entrants, lire les messages et les pièces jointes, et répondre en conservant l'objet et le contexte de la conversation d'origine, la réponse étant adressée à l'expéditeur d'origine.\nChaque utilisateur travaille avec ses propres boîtes mail connectées.",
          },
          correspondence: {
            label: 'E-mails clients',
            text: "Ajoute une section de correspondance aux détails du client, en réutilisant les composants intégrés de lecture et de rédaction d'e-mails de l'application.\nAffiche les messages dont l'expéditeur ou le destinataire correspond aux adresses e-mail des contacts du client actuel. Les commerciaux peuvent lire les messages, consulter les pièces jointes et répondre depuis leurs propres boîtes mail connectées.",
          },
        },
      },
      file: {
        title: 'Fichiers',
        description:
          'Importez des fichiers, rattachez-les à des fiches, et prévisualisez-les ou téléchargez-les.',
        prompts: {
          attachments: {
            label: 'Pièces jointes',
            text: "Ajoute des pièces jointes d'achat à mon application de gestion des commandes existante.\n\nAjoute une zone de pièces jointes aux détails de la commande. Chaque commande peut comporter plusieurs fichiers, notamment des PDF, des images et des DOCX.\nAffiche les noms et tailles des fichiers, avec des actions pour prévisualiser, télécharger et retirer les pièces jointes.\nAprès l'import, permets aux utilisateurs d'enregistrer les pièces jointes sur la commande en cours. Elles doivent rester disponibles lorsque la commande est rouverte.\nToute personne ayant accès à une commande peut voir et télécharger ses pièces jointes. Les demandeurs et les approbateurs peuvent ajouter ou retirer des pièces jointes.\nRetirer une pièce jointe la dissocie seulement de la commande en cours ; conserve le fichier.",
          },
          avatar: {
            label: 'Avatar',
            text: "Ajoute un avatar à chaque employé, avec une image par employé.\nPermets d'importer et de remplacer l'avatar, et affiche-le dans les listes et les détails des employés.\nUtilise le nouvel avatar après remplacement et garde-le visible après l'actualisation de la page.",
          },
        },
      },
      i18n: {
        title: 'Langues',
        description:
          "Changez la langue de l'interface, ajoutez des langues et définissez la langue par défaut.",
        prompts: {
          addLanguage: {
            label: 'Ajouter une langue',
            text: "Ajoute l'espagnol à mon application. Traduis l'interface et les messages du serveur, et ajoute l'espagnol au menu des langues.",
          },
          defaultLanguage: {
            label: 'Langue par défaut',
            text: "Fais du chinois simplifié la langue par défaut de l'application pour les personnes qui n'en ont pas choisi. Garde l'anglais disponible dans le menu des langues.",
          },
        },
      },
      theme: {
        title: 'Thèmes',
        description:
          'Ajustez les couleurs, les polices et la densité, et basculez entre clair et sombre.',
        prompts: {
          changeTheme: {
            label: 'Modifier un thème',
            text: 'Modifie le thème Compact : utilise le bleu comme couleur principale et augmente légèrement l’arrondi des angles. Conserve les polices, les tailles de texte et l’espacement compact actuels.',
          },
          newTheme: {
            label: 'Nouveau thème',
            text: 'Crée un thème Forêt avec le vert comme couleur principale, des arrière-plans doux, des angles modérément arrondis et des ombres discrètes.',
          },
        },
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
  },
  app: {
    title: 'NocoSupport',
  },
  actions: {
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
    filtersApplied: 'Filtres · {{count}}',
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
};

export default system;
