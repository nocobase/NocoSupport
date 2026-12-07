import type { MessagingResource } from './en-US.js';

const ptBR: MessagingResource = {
  chats: {
    title: 'Chats',
    description:
      'Os chats em grupo e canais dos quais o bot recebeu mensagens. Mensagens cujo processamento falhou e respostas não enviadas podem ser tentadas novamente.',
    empty:
      'Ainda não há chats. Um chat aparece aqui quando o bot recebe uma mensagem nele.',
    loadFailed: 'Não foi possível carregar os chats.',
    reload: 'Recarregar',
    messages: 'Mensagens',
    threads: 'Threads',
    waiting: 'Aguardando',
    failed: 'Processamento falhou',
    failedReplies: 'Respostas falharam',
    retry: 'Tentar novamente',
    retried: 'Devolvidos para processamento: {{count}}',
    retryFailed: 'Não foi possível tentar o chat novamente.',
  },
};

export default ptBR;
