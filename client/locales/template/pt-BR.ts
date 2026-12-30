import type { SystemResource } from '../system/en-US.js';

/**
 * The template's copy (`../system/en-US.ts`: the shell, the sign-in pages, shared components, the Settings pages and the
 * Database Explorer) in pt-BR. The template does not ship this language, so this file is the application's own and a
 * template upgrade leaves it alone; one that adds keys to the English fails the type check here until they are
 * translated. Taken from NocoCRM's translation of the same template copy.
 */
const system: SystemResource = {
  databaseExplorer: {
    title: 'Explorador de banco de dados',
    description:
      'Navegue, somente leitura, pelas conexões de banco de dados, estruturas de tabelas, índices e restrições.',
    connection: 'Conexão',
    chooseConnection: 'Escolha uma conexão',
    defaultConnection: 'Padrão',
    schemaManagement: {
      managed: 'Gerenciado pela aplicação',
      external: 'Gerenciado externamente',
    },
    tables: 'Tabelas',
    tablesIn: 'Tabelas em {{connection}}',
    searchTables: 'Pesquisar por nome ou título da tabela',
    clearSearch: 'Limpar pesquisa',
    tableCount_one: '{{count}} tabela',
    tableCount_other: '{{count}} tabelas',
    tablesMatched_one: '{{count}} tabela correspondente de {{total}}',
    tablesMatched_other: '{{count}} tabelas correspondentes de {{total}}',
    loadingTables_one: 'Carregando tabelas… {{count}} lidas até agora',
    loadingTables_other: 'Carregando tabelas… {{count}} lidas até agora',
    truncated_one:
      'Somente a primeira tabela ({{count}}) está listada; a pesquisa abrange apenas essa tabela.',
    truncated_other:
      'Apenas as primeiras {{count}} tabelas são listadas; a pesquisa abrange somente essas tabelas.',
    partial_one:
      'O carregamento parou após {{count}} tabela; a pesquisa abrange apenas essa tabela.',
    partial_other:
      'O carregamento parou após {{count}} tabelas; a pesquisa abrange somente essas tabelas.',
    selectedHidden: 'A tabela aberta “{{table}}” não corresponde à pesquisa.',
    kind: {
      table: 'Tabela',
      view: 'Visão',
      materializedView: 'View materializada',
    },
    kindLabel: 'Tipo',
    collectionName: 'Nome',
    tableName: 'Tabela',
    schema: 'Esquema',
    fields: 'Campos',
    fieldsOf: 'Campos de {{table}}',
    searchFields: 'Pesquisar por nome, título, descrição ou tipo do campo',
    fieldCount_one: '{{count}} campo',
    fieldCount_other: '{{count}} campos',
    fieldsMatched_one: '{{count}} campo correspondente de {{total}}',
    fieldsMatched_other: '{{count}} campos correspondentes de {{total}}',
    column: {
      field: 'Campo',
      type: 'Tipo e atributos',
      nullable: 'Aceita nulo',
      references: 'Referencia',
    },
    primaryKey: 'Chave primária',
    yes: 'Sim',
    no: 'Não',
    notReported: 'Não informado',
    notApplicable: 'Não se aplica',
    relationNullable: 'Relação, não coluna',
    nullableTag: {
      yes: 'Aceita nulo',
      no: 'Não nulo',
      unknown: 'Nulidade não informada',
    },
    none: 'Nenhum',
    warnings_one: '{{count}} observação de inspeção',
    warnings_other: '{{count}} observações de inspeção',
    warningDescription: 'Alguns detalhes podem estar incompletos.',
    backToTables: 'Todas as tabelas',
    selectTable: 'Selecione uma tabela para ver seus campos.',
    loading: 'Carregando',
    signIn: 'Entrar',
    retry: 'Tentar novamente',
    notice: {
      unauthenticated: 'Sessão expirada',
      forbidden: 'Você não tem permissão para navegar pelos bancos de dados',
      connectionNotFound: 'Esta conexão não existe',
      tableNotFound: 'Esta tabela não existe na conexão',
      unavailable: 'O banco de dados está indisponível no momento',
      failed: 'Não foi possível carregar as informações do banco de dados',
      noConnections: 'Nenhuma conexão de banco de dados está configurada',
      noTables: 'Esta conexão não tem tabelas',
      noFields: 'Esta tabela não tem campos',
      unresolvable:
        'A definição armazenada desta tabela não corresponde ao banco de dados, por isso não pode ser exibida. Peça a um administrador para conciliá-las.',
      nameConflict:
        'O nome de uma tabela não segue as regras de nomenclatura da conexão, ou duas tabelas receberiam o mesmo nome, por isso as tabelas não podem ser listadas. Renomeie a tabela ou altere as configurações de nomenclatura da conexão.',
      tableNameConflict:
        'O nome desta tabela não segue as regras de nomenclatura da conexão ou resulta no mesmo nome de outra tabela, por isso seus detalhes não podem ser exibidos. Renomeie a tabela ou altere as configurações de nomenclatura da conexão.',
      readDenied:
        'A conta do banco de dados não tem permissão para ler este esquema',
      invalidRequest: 'O banco de dados recusou esta solicitação',
      timeout: 'O banco de dados não respondeu a tempo',
    },
    hint: {
      noConnections:
        'Adicione uma em database.connections no config.yml e reinicie o aplicativo.',
      noTables:
        'As tabelas aparecerão aqui quando forem criadas neste banco de dados.',
      noFields:
        'Os campos aparecerão aqui quando forem adicionados a esta tabela.',
    },
    refresh: 'Atualizar',
    tableComment: 'Comentário:',
    structureView: 'Visão da estrutura',
    view: { logical: 'Definição lógica', physical: 'Estrutura física' },
    attribute: {
      default: 'Padrão {{value}}',
      autoIncrement: 'Autoincremento',
      unique: 'Único',
      length: 'Tamanho {{value}}',
      precision: 'Precisão {{value}}',
      values_one: '{{count}} opção',
      values_other: '{{count}} opções',
    },
    relation: {
      belongsTo: 'Muitos para um',
      hasOne: 'Um para um',
      hasMany: 'Um para muitos',
      belongsToMany: 'Muitos para muitos',
    },
    indexes: 'Índices',
    constraints: 'Restrições',
    itemCount_one: '{{count}} item',
    itemCount_other: '{{count}} itens',
    index: { partial: 'Parcial', valid: 'Válido', invalid: 'Inválido' },
    sql: {
      viewDefinition: 'Definição da visão (SQL somente leitura)',
      copy: 'Copiar SQL',
      copied: 'SQL copiado',
      copyFailed: 'Não foi possível copiar o SQL',
      expand: 'Mostrar tudo',
      collapse: 'Mostrar menos',
    },
    physical: {
      loading: 'Lendo a estrutura física',
      columns: 'Colunas',
      foreignKeys: 'Chaves estrangeiras',
      indexes: 'Índices',
      constraints: 'Restrições de unicidade e de verificação',
      noDefault: 'Sem valor padrão',
    },
    warning: {
      partial: 'Apenas parte de {{aspect}} pôde ser lida.',
      incomplete: 'Apenas parte de {{aspect}} pôde ser lida.',
      unsupported: 'Este banco de dados não informa {{aspect}}.',
      jsonDefault:
        'O valor padrão de um campo JSON não é um JSON válido; ele é exibido como o banco de dados o gravou.',
    },
    aspect: {
      columns: 'as colunas',
      primaryKey: 'a chave primária',
      uniqueConstraints: 'as restrições de unicidade',
      indexes: 'os índices',
      foreignKeys: 'as chaves estrangeiras',
      checkConstraints: 'as restrições de verificação',
      comments: 'os comentários',
      viewDefinition: 'a definição da visão',
      unknown: 'a estrutura',
    },
  },
  pendingFeedback: {
    working: 'Processando…',
    longWait:
      'Está demorando mais do que o normal. Você pode continuar aguardando.',
  },
  taskProgress: {
    queued: 'Aguardando início',
    running: 'Em andamento',
    completed: 'Concluído',
    failed: 'Falhou',
    canceled: 'Cancelado',
    count: '{{processed}} de {{total}}',
    processed: '{{processed}} processados',
    background: 'Continua em execução se você sair desta página.',
  },
  listFeedback: {
    loading: 'Carregando',
    forbidden: 'Acesso negado',
    unauthenticated: 'A sessão expirou',
    refreshFailed: 'Falha ao atualizar; exibindo os dados anteriores',
    retry: 'Tentar novamente',
    retrying: 'Tentando novamente…',
    clear: 'Limpar filtros',
    signIn: 'Entrar',
  },
  flowDiagram: {
    controls: 'Controles do diagrama',
    fitView: 'Ajustar à tela',
    fullscreen: 'Tela cheia',
    exitFullscreen: 'Sair da tela cheia',
    escapeHint: 'Pressione Esc para sair',
    leavesTo: 'Leva a',
    arrivesFrom: 'Vem de',
    otherRoutes: 'Outros caminhos',
    minimap: 'Visão geral do diagrama',
    configure: 'Configurar',
    overview: 'Visão geral do diagrama',
    actualSize: 'Tamanho real',
    states: 'Estados',
    transitions: 'Transições',
    configurable: 'Parâmetros',
    current: 'Atual',
    visited: 'Percorrido',
    initial: 'Inicial',
    final: 'Final',
    state: 'Estado',
    zoomOut: 'Diminuir zoom',
    zoomIn: 'Aumentar zoom',
    fit: 'Ajustar à tela',
    empty: 'Nenhum estado para exibir.',
    loading: 'Organizando o diagrama…',
    failed: 'Não foi possível organizar este diagrama.',
    nodeHelp: 'Pressione Enter ou Espaço para selecionar um estado.',
    edgeHelp: 'Pressione Enter ou Espaço para selecionar uma transição.',
  },
  settings: {
    listChanged: 'A lista mudou. Tente novamente.',
    setup: {
      title: 'Pré-requisitos do recurso',
      checking: 'Verificando a configuração atual…',
      checkAgain: 'Verificar novamente',
      ready: 'Os pré-requisitos verificados estão prontos.',
      missing: 'Revise os itens de configuração abaixo.',
      manageMembers: 'Gerenciar membros',
      manageMembersFor: 'Gerenciar membros de {{role}}',
      unavailable: 'Não foi possível verificar agora. Tente novamente.',
      signIn:
        'Sua sessão expirou. Entre novamente para verificar a configuração.',
      forbidden:
        'Você não tem acesso para verificar esta configuração. Fale com um administrador.',
      invalid:
        'Não foi possível verificar este pré-requisito. Peça a quem mantém o aplicativo para verificar a configuração.',
    },
    permissionManagement: 'Gerenciamento de permissões',
    defaultAccess: {
      title: 'Escopos de dados padrão',
    },
    identityConflict: 'Este e-mail ou nome de usuário já está em uso.',
    signInAgain: 'Entrar novamente',
    title: 'Configurações do sistema',
    back: 'Voltar',
    navigation: 'Navegação das configurações',
    personal: {
      title: 'Configurações pessoais',
      navigation: 'Navegação das configurações pessoais',
      empty: 'Ainda não há configurações pessoais.',
      appearance: {
        title: 'Preferências',
        description:
          'Escolha o idioma da interface, o esquema de cores e o tema.',
        pageDescription:
          'Escolha seu próprio idioma da interface, esquema de cores e tema. As alterações se aplicam somente à sua conta.',
        languageSection: 'Idioma',
        language: 'Idioma da interface',
        appearanceSection: 'Esquema de cores e tema',
        preset: 'Tema',
      },
    },
    home: {
      empty: 'Ainda não há configurações disponíveis para você.',
    },
    permissionManagementDescription:
      'Defina o que cada função pode abrir e fazer, e os dados que pode ver.',
    users: 'Usuários',
    roles: 'Funções e permissões',
    newUser: 'Novo usuário',
    newRole: 'Nova função',
    editRole: 'Editar função',
    name: 'Nome',
    enabled: 'Ativado',
    disabled: 'Desativado',
    cancel: 'Cancelar',
    saving: 'Salvando…',
    confirm: 'Confirmar',
    discardTitle: 'Descartar as alterações?',
    discardHint: 'Suas alterações não salvas serão perdidas.',
    failed: 'Não foi possível concluir a solicitação. Tente novamente.',
    invalidRequest:
      'Alguns valores são inválidos. Verifique o que foi digitado ou os filtros e tente novamente.',
    retry: 'Tentar novamente',
    loading: 'Carregando',
    denied: 'Você não tem acesso. Fale com um administrador.',
    missing: 'Este registro não existe ou foi excluído.',
    conflict:
      'A solicitação conflita com os dados atuais. Revise o registro mais recente antes de tentar novamente.',
    sessionEnded: 'Sua sessão foi encerrada. Entre novamente.',
    access: 'Acesso',
    open: 'Abrir configurações do sistema',
    leave: 'Sair das configurações do sistema',
    search: 'Pesquisar configurações',
    clearSearch: 'Limpar pesquisa',
    noMatches: 'Nenhuma configuração correspondente',
  },
  'auth.passwordResetSuccess':
    'Sua senha foi redefinida. Entre com a nova senha.',
  'auth.requestNewResetLink': 'Solicitar um novo link de redefinição',
  formFeedback: {
    required: 'Preencha este campo.',
    invalidValue: 'Verifique este valor.',
    field: 'Este valor foi recusado. Verifique-o e tente novamente.',
    invalid: 'Verifique os campos destacados e tente novamente.',
    failed:
      'Não foi possível salvar. O que você digitou foi mantido. Tente novamente.',
    network:
      'Não foi possível conectar. Verifique sua conexão e tente novamente. O que você digitou foi mantido.',
    denied:
      'Com seu acesso atual, você não pode enviar este formulário. O que você digitou foi mantido.',
  },
  'deviceApproval.title': 'Autorizar um dispositivo',
  'deviceApproval.description':
    'Uma linha de comando ou outro dispositivo pediu para entrar com a sua conta. Aprove somente se você mesmo iniciou o acesso.',
  'deviceApproval.enterCode': 'Digite o código exibido no seu dispositivo.',
  'deviceApproval.codeLabel': 'Código',
  'deviceApproval.continue': 'Continuar',
  'deviceApproval.checking': 'Verificando o código…',
  'deviceApproval.confirm':
    'Confira se este código é igual ao exibido no seu dispositivo.',
  'deviceApproval.client': 'Solicitado por {{client}}',
  'deviceApproval.approve': 'Aprovar',
  'deviceApproval.approving': 'Aprovando…',
  'deviceApproval.deny': 'Negar',
  'deviceApproval.denying': 'Negando…',
  'deviceApproval.approved':
    'Dispositivo aprovado. Volte ao terminal para continuar; você pode fechar esta página.',
  'deviceApproval.denied':
    'Solicitação negada. O dispositivo não foi conectado à sua conta; você pode fechar esta página.',
  'deviceApproval.expired':
    'Este código expirou. Inicie o acesso novamente no seu dispositivo.',
  'deviceApproval.invalid':
    'Este código não é válido. Compare-o com o do seu dispositivo e tente novamente.',
  'deviceApproval.notYours':
    'Este código já está sendo aprovado por outra conta.',
  'deviceApproval.error': 'Algo deu errado. Tente novamente.',
  'deviceApproval.retry': 'Tentar novamente',
  'deviceApproval.otherCode': 'Digitar outro código',
  'auth.welcome': 'Bem-vindo de volta',
  'auth.loginDescription':
    'Entre com seu nome de usuário ou e-mail e sua senha.',
  'auth.registerTitle': 'Criar uma conta',
  'auth.registerDescription': 'Crie uma conta para começar.',
  'auth.registrationAccepted': 'Solicitação de cadastro enviada',
  'auth.registrationGuidance':
    'Tente entrar com o nome de usuário e a senha que você enviou. Se este e-mail já tiver uma conta, os novos dados não terão efeito. Entre com sua conta original ou recupere sua senha. Siga as instruções de verificação fornecidas pela aplicação antes de entrar.',
  'auth.forgotTitle': 'Esqueci a senha',
  'auth.forgotDescription':
    'Informe seu e-mail e enviaremos um link de redefinição se a conta existir.',
  'auth.passwordResetUnavailable':
    'A redefinição de senha por autoatendimento não está ativada. Entre em contato com um administrador para redefinir sua senha.',
  'auth.capabilityLoadFailed':
    'Não foi possível verificar se a redefinição de senha está disponível.',
  'auth.retry': 'Tentar novamente',
  'auth.loading': 'Carregando',
  'auth.resetDescription': 'Escolha uma nova senha para sua conta.',
  'auth.resetTitle': 'Redefinir senha',
  'auth.identifier': 'Nome de usuário ou e-mail',
  'auth.password': 'Senha',
  'auth.signIn': 'Entrar',
  'auth.signingIn': 'Entrando…',
  'auth.hidePassword': 'Ocultar senha',
  'auth.showPassword': 'Mostrar senha',
  'auth.forgotLink': 'Esqueceu a senha?',
  'auth.noAccount': 'Não tem uma conta?',
  'auth.signUp': 'Cadastre-se',
  'auth.createAccount': 'Criar conta',
  'auth.creatingAccount': 'Criando conta…',
  'auth.name': 'Nome',
  'auth.username': 'Nome de usuário',
  'auth.email': 'E-mail',
  'auth.confirmPassword': 'Confirmar senha',
  'auth.existingAccount': 'Já tem uma conta?',
  'auth.passwordMismatch': 'As senhas não coincidem.',
  'auth.resetting': 'Redefinindo…',
  'auth.newPassword': 'Nova senha',
  'auth.confirmNewPassword': 'Confirmar nova senha',
  'auth.invalidResetLink':
    'Este link de redefinição de senha é inválido ou expirou.',
  'auth.backToSignIn': 'Voltar para o login',
  'auth.sendResetLink': 'Enviar link de redefinição',
  'auth.sending': 'Enviando…',
  'auth.resetSent': 'Se a conta existir, um link de redefinição foi enviado.',
  'auth.rememberPassword': 'Lembrou a senha?',
  'auth.methods': 'Métodos de login',
  'auth.or': 'Ou continue com',
  'auth.continueWith': 'Continuar com {provider}',
  'auth.about': 'Sobre este aplicativo',
  'auth.platform': 'Plataforma de aplicativos nativa de IA',
  'auth.marketingTitleFirst': 'AI + NocoBase',
  'auth.marketingTitleSecond': 'Construa sistemas de negócio confiáveis',
  'auth.marketingDescription':
    'Dê à IA um framework de frontend flexível para moldar cada experiência, enquanto o NocoBase protege os dados, as permissões e a governança por trás.',
  'auth.frontend': 'Frontend nativo de IA',
  'auth.frontendDescription':
    'Componha interfaces livremente sobre um framework flexível.',
  'auth.foundation': 'Base NocoBase',
  'auth.foundationDescription':
    'Dados confiáveis, controle de acesso e governança.',
  'auth.extensible': 'Extensível',
  'auth.extensibleDescription':
    'Personalize por configuração, pontos de extensão, plugins ou assumindo arquivos de código específicos.',
  'auth.marketingFooter': 'Liberdade em cima. Confiança embaixo.',
  'status.loading': 'Carregando',
  'status.refreshing': 'Atualizando',
  'status.loadingPage': 'Carregando página',
  'status.denied': 'Acesso negado',
  'status.pageFailed': 'Não foi possível carregar a página',
  'status.retry': 'Tentar novamente',
  'status.reloadPage': 'Recarregar página',
  'status.retryFailedDescription':
    'Ainda não foi possível carregar. Recarregar a página inteira pode ajudar; alterações não salvas nesta página podem ser perdidas.',
  'navigation.brandHome': 'Início do {{title}}',
  'routeOverlay.close': 'Fechar',
  'routeOverlay.discardTitle': 'Descartar alterações?',
  'routeOverlay.discardDescription':
    'Suas alterações não foram salvas e serão perdidas.',
  'routeOverlay.keepEditing': 'Continuar editando',
  'routeOverlay.discard': 'Descartar',
  'status.deniedDescription': 'Você não tem permissão para acessar {{label}}.',
  'status.deniedPage': 'Você não tem permissão para abrir esta página.',
  'status.routeFailedDescription':
    'Não foi possível carregar a rota {{label}} de {{packageName}}.',
  shell: {
    basedOnTemplate: 'Baseado no modelo {{name}} v{{version}}',
    brandPartnership: 'AI + <brand>NocoBase</brand>',
    buildReliableSystems: 'Crie com IA. Crie sobre o NocoBase.',
  },
  home: {
    platform: 'Crie sistemas de negócios confiáveis com IA + NocoBase',
    title: 'Descreva, e o seu Agent constrói',
    description:
      'Este aplicativo é desenvolvido conversando com o seu Coding Agent. Diga em palavras simples o que o negócio precisa, e ele escreve as páginas, os modelos de dados, as APIs e os processos de negócio neste projeto.',
    steps: {
      describe: {
        title: 'Descreva a necessidade',
        description:
          'Diga quem vai usar, quais dados serão guardados e o que deve acontecer.',
      },
      build: {
        title: 'Deixe o Agent construir',
        description:
          'Ele lê este projeto e os recursos integrados, e então escreve o código.',
      },
      review: {
        title: 'Confira e ajuste',
        description:
          'Atualize a página para testar e peça alterações da mesma forma.',
      },
    },
    example: {
      title: 'Experimente um pedido como este',
      text: 'Crie um aplicativo de pedidos de compra.\n\nUm pedido tem número, item, solicitante, valor e status de aprovação. Os solicitantes criam pedidos e veem apenas os seus; os revisores veem todos os pedidos pendentes e os aprovam ou rejeitam.\nApós a decisão, notifique o solicitante na caixa de entrada com um link para o pedido.',
      hint: 'Cole no Claude Code, Codex, Cursor ou em qualquer Coding Agent aberto neste projeto.',
    },
    capabilitiesTitle: 'Recursos integrados',
    capabilitiesDescription:
      'Estes recursos estão prontos para uso, e seu agente os reutiliza ao construir o negócio.',
    prompt: {
      copy: 'Copiar',
      copiedShort: 'Copiado',
      copied: 'Prompt copiado',
      copyFailed:
        'Não foi possível copiar. Selecione o texto e copie manualmente.',
    },
    capabilitiesDescriptionWithNotEnabled:
      'Esses recursos acompanham o aplicativo, e seu agente os reutiliza ao desenvolver. Os marcados como “Não ativado” já vêm instalados: abra um para ver como ativá-lo.',
    notEnabled: 'Não ativado',
    notEnabledLabel: '{{title}}, não ativado. Veja como ativar',
    capabilities: {
      approvals: {
        title: 'Aprovações',
        description:
          'Envie e trate aprovações, consulte os registros e gerencie fluxos de aprovação com versões.',
      },
      auth: {
        title: 'Autenticação',
        description:
          'Login, cadastro, redefinição de senha, verificação em duas etapas e login único corporativo.',
      },
      authorization: {
        title: 'Permissões',
        description:
          'Controle quem abre quais páginas, executa quais ações e vê quais dados.',
      },
      workflow: {
        title: 'Fluxos de trabalho',
        description:
          'Faça os registros de negócio avançarem por etapas, com esperas, prazos limite e novas tentativas.',
      },
      scheduler: {
        title: 'Tarefas agendadas',
        description:
          'Execute o trabalho de negócio em um agendamento e veja quando cada tarefa roda a seguir e como foi.',
      },
      notification: {
        title: 'Notificações',
        description:
          'Envie mensagens pela caixa de entrada, e-mail ou bots de chat quando eventos de negócio ocorrerem.',
      },
      mail: {
        title: 'E-mail',
        description:
          'Conecte caixas Gmail, Microsoft 365 ou IMAP para ler, responder e enviar e-mails de negócio.',
      },
      file: {
        title: 'Armazenamento de arquivos',
        description:
          'Escolha onde os anexos e arquivos enviados são guardados.',
      },
      agents: {
        title: 'Agente de IA',
        description:
          'O assistente integrado para conversar, com habilidades, escolha de modelo e acompanhamento de uso.',
      },
      knowledge: {
        title: 'Base de conhecimento',
        description:
          'Organize documentos e diretrizes da equipe, pesquise-os por significado e entregue-os ao agente de IA como contexto.',
      },
      users: {
        title: 'Usuários',
        description: 'Convide membros e gerencie contas e departamentos.',
      },
      apiKeys: {
        title: 'Chaves de API',
        description:
          'Emita chaves para integrações e scripts, e consulte ou revogue-as a qualquer momento.',
      },
      databaseExplorer: {
        title: 'Explorador de banco de dados',
        description:
          'Navegue, somente leitura, pelas tabelas, campos, índices e restrições dos bancos de dados do aplicativo.',
      },
      appearance: {
        title: 'Aparência e idioma',
        description:
          'Alterne o tema, o modo claro ou escuro e o idioma da interface.',
      },
    },
  },
  appearance: {
    title: 'Aparência',
    mode: 'Esquema de cores',
    preset: 'Tema',
    light: 'Claro',
    dark: 'Escuro',
    system: 'Sistema',
    themes: {
      default: 'Espaçoso',
      compact: 'Compacto',
    },
    saveFailed: 'Não foi possível salvar sua preferência. Tente novamente.',
  },
  app: {
    title: 'NocoSupport',
  },
  actions: {
    done: 'Concluído',
    close: 'Fechar',
    save: 'Salvar',
    cancel: 'Cancelar',
    confirm: 'Confirmar',
    language: 'Idioma',
  },
  notices: {
    serverLocaleFallback:
      'O servidor não oferece suporte a este idioma, então as mensagens do servidor serão exibidas em inglês.',
    languageChangeFailed:
      'Não foi possível concluir a troca de idioma. Tente novamente.',
  },
  account: {
    signOutFailed: 'Não foi possível sair. Tente novamente.',
    openMenu: 'Abrir menu da conta',
    fallback: 'Conta',
    signOut: 'Sair',
    signingOut: 'Saindo…',
  },
  navigation: {
    resources: 'Recursos',
    home: 'Início',
    open: 'Abrir navegação',
    close: 'Fechar navegação',
    expand: 'Expandir navegação',
    collapse: 'Recolher navegação',
    toggle: 'Expandir ou recolher navegação',
    label: 'Navegação do aplicativo',
    description: 'Acesse uma página deste aplicativo.',
    breadcrumb: 'Trilha de navegação',
    breadcrumbMore: 'Mostrar os níveis intermediários',
    moreActions: 'Mais ações',
    back: 'Voltar',
    backTo: 'Voltar para {{label}}',
  },
  dataTable: {
    noResults: 'Nenhum resultado.',
    sortAscending: 'Crescente',
    sortDescending: 'Decrescente',
    sort: 'Ordenar',
    sortBy: 'Ordenar por',
    filters: 'Filtros',
    filtersApplied: 'Filtros ({{count}})',
    selectPage: 'Selecionar tudo nesta página',
    hideColumn: 'Ocultar',
    view: 'Exibir',
    toggleColumns: 'Alternar colunas',
    selectedCount: '{{selected}} de {{total}} linha(s) selecionada(s).',
    rowsPerPage: 'Linhas por página',
    pageOf: 'Página {{page}} de {{pageCount}}',
    firstPage: 'Ir para a primeira página',
    previousPage: 'Ir para a página anterior',
    nextPage: 'Ir para a próxima página',
    lastPage: 'Ir para a última página',
    filter: 'Filtrar',
    conditionField: 'Campo',
    conditionOp: 'Condição',
    conditionValue: 'Valor',
    addCondition: 'Adicionar filtro',
    removeCondition: 'Remover {{condition}}',
    ops: {
      eq: 'é',
      ne: 'não é',
      contains: 'contém',
      gte: 'é pelo menos',
      lte: 'é no máximo',
      empty: 'está vazio',
      notEmpty: 'não está vazio',
    },
    resizeColumn:
      'Arraste para redimensionar; clique duas vezes para ajustar ao conteúdo',
  },
  datePicker: {
    placeholder: 'Selecione uma data',
    rangePlaceholder: 'Selecione um intervalo de datas',
    clear: 'Limpar',
  },
  'network.offline': 'Você está offline. Verifique sua conexão de rede.',
  'network.unstable':
    'A conexão de rede está instável, então as páginas não podem ser atualizadas automaticamente por enquanto. Reconectando…',
  'network.retry': 'Tentar agora',
  'network.showMore': 'Mostrar o aviso completo',
  'network.showLess': 'Mostrar menos',
  'navigation.contentFailed': 'Não foi possível carregar esta navegação.',
};

export default system;
