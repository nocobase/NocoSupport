import type { ConnectionsResource } from './en-US.js';

const frFR: ConnectionsResource = {
  navigation: {
    integrations: 'Intégrations',
    connections: 'Connexions',
    connectionsDescription:
      'Identifiants, état et exécutions de chaque connexion à une plateforme externe',
  },
  page: {
    title: 'Connexions',
    description:
      'Chaque connexion à une plateforme externe : si elle fonctionne, la dernière erreur et ce qu’elle a exécuté.',
    add: 'Ajouter une connexion',
    loading: 'Chargement des connexions…',
    loadFailed: 'Impossible de charger les connexions.',
    empty: 'Aucune connexion pour le moment.',
    platformMissing: 'Plugin de la plateforme non enregistré',
  },
  actions: {
    retry: 'Réessayer',
    test: 'Tester',
    runs: 'Exécutions',
    edit: 'Modifier',
    delete: 'Supprimer',
    cancel: 'Annuler',
    save: 'Enregistrer',
    close: 'Fermer',
  },
  columns: {
    name: 'Nom',
    platform: 'Plateforme',
    state: 'État',
    lastError: 'Dernière erreur',
    checkedAt: 'Vérifiée',
    actions: 'Actions',
  },
  state: {
    disabled: 'Désactivée',
    ok: 'Fonctionne',
    error: 'Erreur',
    off: 'Non vérifiée',
    pausedUntil: 'En pause jusqu’à {{time}}',
  },
  test: {
    succeeded: 'La connexion fonctionne.',
    failed: 'Le test de connexion a échoué.',
    skipped: 'Une autre exécution est en cours ; réessayez dans un instant.',
  },
  form: {
    createTitle: 'Ajouter une connexion',
    editTitle: 'Modifier la connexion',
    platform: 'Plateforme',
    choosePlatform: 'Choisir une plateforme',
    platformRequired: 'Choisissez une plateforme.',
    name: 'Nom',
    nameRequired: 'Saisissez un nom.',
    enabled: 'Activée',
    noForm:
      'Le plugin de cette plateforme n’ajoute pas de formulaire de réglages ici : seuls le nom et l’activation peuvent être modifiés.',
    saved: 'Connexion enregistrée.',
    saveFailed: 'Impossible d’enregistrer la connexion.',
    forbidden: 'Vous n’êtes pas autorisé à modifier les connexions.',
    invalidSettings: 'Certains réglages ne sont pas valides.',
    secretsNotConfigured:
      'Aucune clé secrète n’est configurée sur le serveur (SECRETS_KEYS) : les identifiants ne peuvent pas être enregistrés.',
    secretUnavailable:
      'Les identifiants enregistrés ne peuvent pas être ouverts avec les clés configurées. Saisissez-les à nouveau.',
  },
  secret: {
    set: 'Défini',
    notSet: 'Non défini',
    cleared: 'Sera effacé',
    keepPlaceholder: 'Enregistré. Laissez vide pour le conserver.',
    clear: 'Effacer',
    undoClear: 'Conserver',
  },
  runs: {
    title: 'Exécutions de {{name}}',
    description:
      'Les tests, synchronisations et récupérations les plus récents, conservés 30 jours.',
    loadFailed: 'Impossible de charger les exécutions.',
    empty: 'Rien n’a encore été exécuté.',
    kind: 'Type',
    state: 'État',
    startedAt: 'Début',
    detail: 'Résultat',
    states: {
      running: 'En cours',
      succeeded: 'Réussie',
      failed: 'Échouée',
      skipped: 'Ignorée',
    },
  },
  delete: {
    title: 'Supprimer {{name}} ?',
    description:
      'La connexion, ses identifiants enregistrés, ses exécutions et sa boîte de webhooks sont supprimés. Action irréversible.',
    done: 'Connexion supprimée.',
    failed: 'Impossible de supprimer la connexion.',
  },
};

export default frFR;
