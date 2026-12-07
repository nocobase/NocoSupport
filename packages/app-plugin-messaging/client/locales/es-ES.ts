import type { MessagingResource } from './en-US.js';

const esES: MessagingResource = {
  chats: {
    title: 'Chats',
    description:
      'Los chats de grupo y canales de los que el bot ha recibido mensajes. Los mensajes cuyo procesamiento falló y las respuestas que no se enviaron se pueden reintentar.',
    empty:
      'Aún no hay chats. Un chat aparece aquí cuando el bot recibe un mensaje en él.',
    loadFailed: 'No se pudieron cargar los chats.',
    reload: 'Recargar',
    messages: 'Mensajes',
    threads: 'Hilos',
    waiting: 'En espera',
    failed: 'Procesamiento fallido',
    failedReplies: 'Respuestas fallidas',
    retry: 'Reintentar',
    retried: 'Devueltos para procesar: {{count}}',
    retryFailed: 'No se pudo reintentar el chat.',
  },
};

export default esES;
