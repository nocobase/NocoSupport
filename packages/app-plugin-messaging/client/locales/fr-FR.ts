import type { MessagingResource } from './en-US.js';

const frFR: MessagingResource = {
  chats: {
    title: 'Discussions',
    description:
      'Les discussions de groupe et canaux dont le bot a reçu des messages. Les messages dont le traitement a échoué et les réponses non envoyées peuvent être réessayés.',
    empty:
      'Aucune discussion pour l’instant. Une discussion apparaît ici dès que le bot y reçoit un message.',
    loadFailed: 'Impossible de charger les discussions.',
    reload: 'Recharger',
    messages: 'Messages',
    threads: 'Fils',
    waiting: 'En attente',
    failed: 'Traitement échoué',
    failedReplies: 'Réponses échouées',
    retry: 'Réessayer',
    retried: 'Renvoyés au traitement : {{count}}',
    retryFailed: 'Impossible de réessayer la discussion.',
  },
};

export default frFR;
