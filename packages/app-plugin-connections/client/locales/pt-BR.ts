import type { ConnectionsResource } from './en-US.js';

const ptBR: ConnectionsResource = {
  navigation: {
    integrations: 'Integrações',
    connections: 'Conexões',
    connectionsDescription:
      'Credenciais, estado e execuções de cada conexão com uma plataforma externa',
  },
  page: {
    title: 'Conexões',
    description:
      'Cada conexão com uma plataforma externa: se funciona, o último erro e o que executou.',
    add: 'Adicionar conexão',
    loading: 'Carregando conexões…',
    loadFailed: 'Não foi possível carregar as conexões.',
    empty: 'Nenhuma conexão ainda.',
    platformMissing: 'Plugin da plataforma não registrado',
  },
  actions: {
    retry: 'Tentar novamente',
    test: 'Testar',
    runs: 'Execuções',
    edit: 'Editar',
    delete: 'Excluir',
    cancel: 'Cancelar',
    save: 'Salvar',
    close: 'Fechar',
  },
  columns: {
    name: 'Nome',
    platform: 'Plataforma',
    state: 'Estado',
    lastError: 'Último erro',
    checkedAt: 'Verificado',
    actions: 'Ações',
  },
  state: {
    disabled: 'Desativada',
    ok: 'Funcionando',
    error: 'Erro',
    off: 'Não verificada',
    pausedUntil: 'Pausada até {{time}}',
  },
  test: {
    succeeded: 'A conexão funciona.',
    failed: 'O teste de conexão falhou.',
    skipped: 'Outra execução está em andamento; tente novamente em instantes.',
  },
  form: {
    createTitle: 'Adicionar conexão',
    editTitle: 'Editar conexão',
    platform: 'Plataforma',
    choosePlatform: 'Escolha uma plataforma',
    platformRequired: 'Escolha uma plataforma.',
    name: 'Nome',
    nameRequired: 'Informe um nome.',
    enabled: 'Ativada',
    noForm:
      'O plugin desta plataforma não adiciona um formulário de configurações aqui, então só é possível alterar o nome e se está ativada.',
    saved: 'Conexão salva.',
    saveFailed: 'Não foi possível salvar a conexão.',
    forbidden: 'Você não tem permissão para alterar conexões.',
    invalidSettings: 'Algumas configurações não são válidas.',
    secretsNotConfigured:
      'O servidor não tem chaves secretas configuradas (SECRETS_KEYS), então as credenciais não podem ser salvas.',
    secretUnavailable:
      'As credenciais salvas não podem ser abertas com as chaves configuradas. Informe-as novamente.',
  },
  secret: {
    set: 'Definido',
    notSet: 'Não definido',
    cleared: 'Será removido',
    keepPlaceholder: 'Salvo. Deixe vazio para manter.',
    clear: 'Limpar',
    undoClear: 'Manter',
  },
  runs: {
    title: 'Execuções de {{name}}',
    description:
      'Os testes, sincronizações e coletas mais recentes, mantidos por 30 dias.',
    loadFailed: 'Não foi possível carregar as execuções.',
    empty: 'Nada foi executado ainda.',
    kind: 'Tipo',
    state: 'Estado',
    startedAt: 'Início',
    detail: 'Resultado',
    states: {
      running: 'Em execução',
      succeeded: 'Concluída',
      failed: 'Falhou',
      skipped: 'Ignorada',
    },
  },
  delete: {
    title: 'Excluir {{name}}?',
    description:
      'A conexão, suas credenciais salvas, suas execuções e sua caixa de webhooks serão removidas. Isso não pode ser desfeito.',
    done: 'Conexão excluída.',
    failed: 'Não foi possível excluir a conexão.',
  },
};

export default ptBR;
