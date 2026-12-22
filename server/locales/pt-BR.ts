// The application's own server-side wording in Brazilian Portuguese.
import type { AppServerResource } from './en-US.js';

const ptBR: AppServerResource = {
  scheduler: {
    prune: {
      title: 'Limpar os recibos de envio',
      description: 'Exclui os recibos expirados que evitam envios duplicados.',
    },
    reminders: {
      title: 'Lembretes do suporte',
      description:
        'A cada cinco minutos: avisa uma única vez os responsáveis pelos tickets sobre alertas e violações de SLA, os responsáveis pelas tarefas sobre as que vencem em 24 horas e os responsáveis pelas empresas sobre os serviços que terminam em 30 dias; tenta de novo as notificações da caixa de entrada que falharam e publica os tickets com SLA violado e sem responsável nos canais de chat das regras de notificação.',
    },
    fileCleanup: {
      title: 'Limpeza de anexos',
      description:
        'A cada hora: exclui os arquivos enviados que ninguém anexou em 24 horas, incluindo os objetos armazenados.',
    },
    knowledgeSync: {
      title: 'Sincronização de documentos externos',
      description:
        'A cada hora: lê de novo as fontes de documentos externos cuja sincronização diária ou semanal chegou e salva suas páginas como artigos de ajuda.',
    },
  },
  accounts: {
    chatServiceAccount:
      'Você não pode excluir a conta de serviço deste canal de chat. O canal mantém a conta após a desconexão para usá-la novamente quando se reconectar.',
  },
  mail: {
    providerUnavailable:
      'O provedor de e-mail selecionado não está configurado ou está desativado.',
  },
  inbox: {
    ticketReplyUndelivered: {
      title: 'Uma resposta em {{label}} não chegou ao cliente',
      body: '{{title}}',
    },
    taskSyncFailed: {
      title: 'Uma tarefa perdeu a issue que acompanha',
      body: '{{title}}',
    },
    agentHandoff: {
      title: 'Um Agent sugere que você assuma {{label}}',
      body: '{{title}}',
    },
    knowledgeSyncFailed: {
      title: 'Não foi possível sincronizar os documentos externos de {{label}}',
      body: '{{error}}',
    },
    channelGroupUnbound: {
      title: 'O grupo {{label}} aguarda ser vinculado a uma empresa',
      body: 'Alguém mencionou o bot lá. Depois de vinculado, as mensagens viram tickets.',
    },
    agentRunFailed: {
      title: 'Um Agent não conseguiu trabalhar em {{label}}',
      body: '{{title}}',
    },
    ticketAssigned: {
      title: '{{actor}} atribuiu {{label}} a você',
      body: '{{title}}',
    },
    taskAssigned: {
      title: '{{actor}} atribuiu uma tarefa a você',
      body: '{{title}}',
    },
    taskMentioned: {
      title: '{{actor}} mencionou você em um comentário de tarefa',
      body: '{{title}}',
    },
    ticketCustomerMessage: {
      title: 'Nova mensagem do cliente em {{label}}',
      body: '{{customer}}: {{excerpt}}',
    },
    ticketCustomerSilent: {
      title: '{{label}}: sem resposta do cliente há {{days}} dias',
      body: '{{title}}',
    },
    ticketTaskCompleted: {
      title: '{{actor}} concluiu a tarefa “{{task}}” em {{label}}',
      body: '{{title}}',
    },
    ticketSlaWarning: {
      title: '{{label}}: {{timer}} vence em breve',
      body: '{{title}}',
    },
    ticketSlaBreached: {
      title: '{{label}}: {{timer}} está atrasada',
      body: '{{title}}',
    },
    approvalRequested: {
      title: '{{actor}} pede sua decisão sobre {{label}}',
      body: '{{item}}',
    },
    approvalDecided: {
      title: '{{label}} foi {{outcome}}',
      body: '{{item}} · {{actor}}',
    },
    approvalCommented: {
      title: '{{actor}} comentou em {{label}}',
      body: '{{comment}}',
    },
    outcomes: { approved: 'aprovada', rejected: 'rejeitada' },
    timers: {
      firstResponse: 'a primeira resposta',
      nextResponse: 'a próxima resposta',
      resolution: 'a resolução',
    },
    approvalItems: {
      refund: 'Reembolso',
      discount: 'Desconto',
      extendService: 'Extensão do serviço',
      outOfScope: 'Trabalho fora do escopo',
      other: 'Outro',
    },
    someone: 'Alguém',
  },
  channelNotifications: {
    events: {
      ticketCreated: 'Novo ticket',
      ticketSlaBreached: 'SLA violado',
      ticketUnassigned: 'Sem responsável',
    },
    slaBreached: { content: '{{timer}} está atrasada (prazo: {{dueAt}})' },
    unassigned: {
      content: 'Ninguém assumiu {{minutes}} minutos após a criação',
    },
    timers: {
      firstResponse: 'Primeira resposta',
      nextResponse: 'Próxima resposta',
      resolution: 'Resolução',
    },
    owner: 'Responsável: {{name}}',
    open: 'Abrir ticket',
    noOwner: 'Sem responsável',
    unknownOwner: 'Desconhecido',
    test: {
      open: 'Abrir configurações',
      title: 'Notificação de teste',
      content: {
        ticketCreated: 'Os novos tickets serão publicados aqui.',
        ticketSlaBreached:
          'Os tickets que passarem do prazo de um SLA serão publicados aqui.',
        ticketUnassigned:
          'Os tickets que ninguém assumir {{minutes}} minutos após a criação serão publicados aqui.',
      },
    },
  },
};

export default ptBR;
