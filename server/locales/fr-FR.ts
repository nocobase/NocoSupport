// French (France) copy of the application's server-side strings; keys follow en-US.ts.
import type { AppServerResource } from './en-US.js';

const frFR: AppServerResource = {
  scheduler: {
    prune: {
      title: 'Nettoyer les reçus d’envoi',
      description:
        'Supprime les reçus expirés qui évitent les envois en double.',
    },
    reminders: {
      title: 'Rappels du support',
      description:
        'Toutes les cinq minutes : signale une seule fois aux responsables des tickets les alertes et dépassements de SLA, aux responsables des tâches celles à échéance sous 24 heures et aux responsables des entreprises les services qui se terminent sous 30 jours ; réessaie les notifications de la boîte de réception en échec et publie les tickets en dépassement de SLA et non assignés dans les canaux de discussion des règles de notification.',
    },
    fileCleanup: {
      title: 'Nettoyage des pièces jointes',
      description:
        'Toutes les heures : supprime les fichiers téléversés que personne n’a joints sous 24 heures, y compris les objets stockés.',
    },
    knowledgeSync: {
      title: 'Synchronisation des documents externes',
      description:
        'Toutes les heures : relit les sources de documents externes dont la synchronisation quotidienne ou hebdomadaire est arrivée à échéance et enregistre leurs pages comme articles d’aide.',
    },
  },
  accounts: {
    chatServiceAccount:
      'Vous ne pouvez pas supprimer le compte de service de ce canal de discussion. Le canal conserve ce compte après la déconnexion pour le réutiliser à la reconnexion.',
  },
  mail: {
    providerUnavailable:
      'Le service de messagerie sélectionné n’est pas configuré ou est désactivé.',
  },
  inbox: {
    ticketReplyUndelivered: {
      title: 'Une réponse sur {{label}} n’a pas été remise au client',
      body: '{{title}}',
    },
    taskSyncFailed: {
      title: 'Une tâche a perdu l’issue qu’elle suit',
      body: '{{title}}',
    },
    agentHandoff: {
      title: 'Un Agent vous propose de prendre en charge {{label}}',
      body: '{{title}}',
    },
    knowledgeSyncFailed: {
      title: 'Impossible de synchroniser les documents externes de {{label}}',
      body: '{{error}}',
    },
    channelGroupUnbound: {
      title: 'Le groupe {{label}} attend d’être associé à une entreprise',
      body: 'Quelqu’un y a mentionné le bot. Une fois le groupe associé, ses messages deviennent des tickets.',
    },
    agentRunFailed: {
      title: 'Un Agent n’a pas pu traiter {{label}}',
      body: '{{title}}',
    },
    ticketAssigned: {
      title: '{{actor}} vous a assigné {{label}}',
      body: '{{title}}',
    },
    taskAssigned: {
      title: '{{actor}} vous a assigné une tâche',
      body: '{{title}}',
    },
    taskMentioned: {
      title: '{{actor}} vous a mentionné dans un commentaire de tâche',
      body: '{{title}}',
    },
    ticketCustomerMessage: {
      title: 'Nouveau message du client sur {{label}}',
      body: '{{customer}} : {{excerpt}}',
    },
    ticketCustomerSilent: {
      title: '{{label}} : aucune réponse du client depuis {{days}} jours',
      body: '{{title}}',
    },
    ticketTaskCompleted: {
      title: '{{actor}} a terminé la tâche « {{task}} » sur {{label}}',
      body: '{{title}}',
    },
    ticketSlaWarning: {
      title: '{{label}} : échéance proche pour {{timer}}',
      body: '{{title}}',
    },
    ticketSlaBreached: {
      title: '{{label}} : {{timer}} en retard',
      body: '{{title}}',
    },
    approvalRequested: {
      title: '{{actor}} vous demande de statuer sur {{label}}',
      body: '{{item}}',
    },
    approvalDecided: {
      title: '{{label}} a été {{outcome}}',
      body: '{{item}} · {{actor}}',
    },
    approvalCommented: {
      title: '{{actor}} a commenté {{label}}',
      body: '{{comment}}',
    },
    outcomes: { approved: 'approuvé', rejected: 'rejeté' },
    timers: {
      firstResponse: 'première réponse',
      nextResponse: 'réponse suivante',
      resolution: 'résolution',
    },
    approvalItems: {
      refund: 'Remboursement',
      discount: 'Remise',
      extendService: 'Prolongation de service',
      outOfScope: 'Travail hors périmètre',
      other: 'Autre',
    },
    someone: 'Quelqu’un',
  },
  channelNotifications: {
    events: {
      ticketCreated: 'Nouveau ticket',
      ticketSlaBreached: 'SLA dépassé',
      ticketUnassigned: 'Non assigné',
    },
    slaBreached: { content: '{{timer}} en retard (échéance {{dueAt}})' },
    unassigned: {
      content:
        'Personne ne l’a pris en charge {{minutes}} minutes après sa création',
    },
    timers: {
      firstResponse: 'Première réponse',
      nextResponse: 'Réponse suivante',
      resolution: 'Résolution',
    },
    owner: 'Responsable : {{name}}',
    open: 'Ouvrir le ticket',
    noOwner: 'Aucun responsable',
    unknownOwner: 'Inconnu',
    test: {
      open: 'Ouvrir les paramètres',
      title: 'Notification de test',
      content: {
        ticketCreated: 'Les nouveaux tickets seront publiés ici.',
        ticketSlaBreached:
          'Les tickets qui dépassent une échéance SLA seront publiés ici.',
        ticketUnassigned:
          'Les tickets que personne n’a pris en charge {{minutes}} minutes après leur création seront publiés ici.',
      },
    },
  },
};

export default frFR;
