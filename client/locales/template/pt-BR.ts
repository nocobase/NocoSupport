import type { SystemResource } from '../system/en-US.js';

/**
 * The template's copy (`../system/en-US.ts`: the shell, the sign-in pages, shared components, the Settings pages and the
 * Database Explorer) in pt-BR. The template ships only English and Chinese, so this file is the application's own and a
 * template upgrade leaves it alone; one that adds keys to the English fails the type check here until they are
 * translated. Taken from NocoCRM's translation of the same template copy.
 */
const system: SystemResource = {
  databaseExplorer: {
    title: 'Explorador de banco de dados',
    description:
      'Navegue pelas conexões de banco de dados, tabelas e campos da aplicação.',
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
    tablesMatched_one: '{{count}} de {{total}} tabelas corresponde',
    tablesMatched_other: '{{count}} de {{total}} tabelas correspondem',
    loadingTables_one: 'Carregando tabelas… {{count}} lidas até agora',
    loadingTables_other: 'Carregando tabelas… {{count}} lidas até agora',
    truncated_one:
      'Apenas a primeira tabela ({{count}}) é listada; a pesquisa abrange somente ela.',
    truncated_other:
      'Apenas as primeiras {{count}} tabelas são listadas; a pesquisa abrange somente essas tabelas.',
    partial_one:
      'O carregamento parou após {{count}} tabela; a pesquisa abrange somente essas tabelas.',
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
    searchFields: 'Pesquisar por nome, título ou tipo do campo',
    fieldCount_one: '{{count}} campo',
    fieldCount_other: '{{count}} campos',
    fieldsMatched_one: '{{count}} de {{total}} campos corresponde',
    fieldsMatched_other: '{{count}} de {{total}} campos correspondem',
    column: {
      field: 'Campo',
      type: 'Tipo',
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
      noResults: 'Nenhum resultado',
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
    empty: 'Ainda não há dados',
    noResults: 'Nenhum resultado',
    forbidden: 'Acesso negado',
    unauthenticated: 'A sessão expirou',
    failed: 'Não foi possível carregar a lista',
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
    workflows: {
      title: 'Gestão de fluxos de trabalho',
      description:
        'Veja as definições de fluxos de trabalho e o histórico de execuções.',
      definitions: 'Definições',
      executions: 'Execuções',
      managementHint:
        'No repositório do seu projeto, diga ao Agente qual fluxo de trabalho você quer criar, alterar ou excluir.',
      documentation: 'Ver documentação',
      emptyExecutions:
        'Nenhuma execução de fluxo de trabalho foi registrada ainda.',
    },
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
      kindBusiness: 'operações de negócio',
      kindTable: 'tabela de dados',
      kindLabel: '{{title}} ({{kind}})',
      noResourcesShort: 'Nenhum objeto configurável disponível',
      scopeInvalid:
        'Escolha um escopo de dados válido ou complete as condições do filtro.',
      deleteChanged:
        'Esta regra foi alterada ou removida. A lista foi atualizada; revise-a antes de excluir.',
      filterDescription:
        'Aplique as condições a este rascunho de regra e depois salve a regra para que entrem em vigor.',
      fieldLabels: {
        name: 'Nome',
        id: 'ID',
      },
      delete: 'Excluir',
      title: 'Escopos de dados padrão',
      description:
        'Concede acesso a dados a usuários com permissão de operação, somado aos escopos concedidos pelas funções e sujeito às regras de restrição.',
      manage: 'Gerenciar escopos de dados padrão',
      new: 'Novo escopo padrão',
      edit: 'Detalhes do escopo padrão',
      resource: 'Objeto de negócio',
      chooseResource: 'Escolha um objeto de negócio',
      action: 'Operação',
      scope: 'Escopo de dados',
      scopes: 'Operações e escopos de dados',
      none: 'Sem escopo padrão',
      all: 'Todos os registros',
      custom: 'Filtro personalizado',
      records: 'Registros selecionados ({{count}})',
      retained: 'Manter a configuração existente',
      search: 'Pesquisar objetos de negócio ou chaves',
      noResources:
        'Todos os objetos de negócio disponíveis já têm uma regra padrão, ou nenhum objeto configurável está registrado.',
      unsupported:
        'Esta regra inclui configurações ausentes do catálogo atual de plugins. Ela é mantida e exibida somente para leitura.',
      changed:
        'Esta regra foi alterada ou removida enquanto você a editava. Recarregue-a antes de salvar. Seu rascunho não foi salvo.',
      duplicate:
        'Esta chave ou objeto de negócio já tem uma regra padrão. Use outra chave ou edite a regra existente.',
      invalid:
        'A configuração não foi aceita. Verifique o objeto de negócio, a operação e o escopo de dados.',
      keyRequired:
        'Informe uma chave diferente de options, subjects ou records.',
      resourceRequired: 'Escolha um objeto de negócio.',
      reload: 'Recarregar regra',
      saved: 'Escopo padrão “{{name}}” salvo',
      deleted: 'Escopo padrão “{{name}}” excluído',
      deleteTitle: 'Excluir o escopo padrão “{{name}}”?',
      deleteHint:
        'Isto remove o acesso básico concedido por esta regra. As concessões das funções e as outras regras continuam valendo. Esta ação não pode ser desfeita.',
      back: 'Voltar aos escopos padrão',
      open: 'Ver / editar',
    },
    scopeHintFor: 'Sobre o alcance dos dados de {{name}}',
    scopeExplanation:
      'Cada alcance se aplica aos dados correspondentes. A operação também precisa passar pelas próprias verificações de autorização.',
    noAdditionalScopeHint:
      'Esta função não adiciona registros. O acesso efetivo também depende de outras funções e das regras padrão, de compartilhamento e de restrição.',
    systemToolsHint:
      'Gerencie a configuração e as ferramentas do sistema. Revise os recursos que cada ação inclui antes de conceder acesso.',
    userAccountsHint:
      'Gerencie as informações dos usuários, a segurança das contas e a atribuição de funções. Revise cada permissão separadamente.',
    businessOperationsHint:
      'Escolha as operações que esta função pode realizar e os dados que cada operação pode usar.',
    roleAssignment: 'Atribuição de funções',
    accountSecurity: 'Segurança da conta',
    userInformation: 'Informações do usuário',
    unnamedPage: 'Página sem nome ({{path}})',
    revokeRoles: 'Revogar funções',
    keyConflict: 'Esta chave de função já está em uso.',
    userPermissions: 'Usuários e contas',
    readUsers: 'Ver usuários',
    createUsers: 'Criar usuários',
    updateUsers: 'Editar usuários',
    inviteUsers: 'Convidar usuários',
    deleteUsers: 'Excluir usuários',
    resetUserPassword: 'Redefinir senha',
    assignRole: 'Atribuir funções',
    actionSaved: 'Acesso de "{{name}}" atualizado',
    identityConflict: 'Este e-mail ou nome de usuário já está em uso.',
    signInAgain: 'Entrar novamente',
    reload: 'Recarregar função',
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
          'As mesmas opções de Idioma e Tema no menu da conta; valem para você neste navegador.',
      },
    },
    home: {
      empty: 'Ainda não há configurações disponíveis para você.',
    },
    permissionManagementDescription:
      'Defina o que cada função pode abrir e fazer, e os dados que pode ver.',
    users: 'Usuários',
    roles: 'Funções e permissões',
    rolesDescription: 'Defina o que cada função pode acessar e fazer.',
    roleSearch: 'Pesquisar nomes de funções',
    newUser: 'Novo usuário',
    editUserFor: 'Editar {{name}}',
    newRole: 'Nova função',
    editRole: 'Editar função',
    name: 'Nome',
    username: 'Nome de usuário',
    email: 'E-mail',
    password: 'Senha inicial',
    roleType: 'Tipo de função',
    roleName: 'Nome da função',
    key: 'Chave',
    status: 'Status',
    actions: 'Ações',
    actionsFor: 'Ações de {{name}}',
    all: 'Todos os status',
    enabled: 'Ativado',
    disabled: 'Desativado',
    clear: 'Limpar filtros',
    noResults: 'Nenhum resultado correspondente',
    clearHint: 'Tente outra pesquisa ou limpe os filtros.',
    noUsers: 'Nenhum usuário ainda',
    noRoles: 'Nenhuma função ainda',
    create: 'Criar',
    edit: 'Editar',
    save: 'Salvar',
    cancel: 'Cancelar',
    saving: 'Salvando…',
    confirm: 'Confirmar',
    enable: 'Ativar',
    disable: 'Desativar',
    revokeSessions: 'Revogar sessões',
    created: 'Usuário "{{name}}" criado',
    saved: '"{{name}}" salvo',
    rolesSaved: 'Funções de "{{name}}" atualizadas',
    required: 'Informe um valor para este campo',
    protected: 'Protegida',
    custom: 'Personalizada',
    protectedHint:
      'Esta função é protegida. Apenas as alterações explicitamente permitidas estão disponíveis.',
    unsaved: 'Alterações não salvas',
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
    previous: 'Anterior',
    next: 'Próxima',
    total_one: '{{count}} usuário',
    total_other: '{{count}} usuários',
    access: 'Acesso',
    expandPermissionGroup: 'Expandir {{name}}',
    collapsePermissionGroup: 'Recolher {{name}}',
    pagesOutsideNavigation: 'Páginas fora da navegação',
    configurationPermissions: 'Permissões de configuração',
    configurationPermissionsHint:
      'Controla o acesso e as ações das configurações do sistema, do gerenciamento de usuários e da configuração do negócio. Só aparecem recursos reais do aplicativo.',
    permissionSearch: 'Pesquisar categorias, grupos ou permissões',
    permissionAll: 'Todos',
    permissionGranted: 'Concedido',
    permissionUngranted: 'Não concedido',
    permissionStatus: 'Status da autorização',
    permissionClearSearch: 'Limpar pesquisa',
    permissionCollapseAll: 'Recolher tudo',
    permissionExpandAll: 'Expandir tudo',
    enabledOnly: 'Somente ativadas',
    noPermissions: 'Nenhuma permissão para configurar',
    permissionEmptyHint:
      'Peça ao desenvolvedor do aplicativo para expor as permissões que esta função pode configurar.',
    permissionReadOnlyHint: 'Estas permissões são somente leitura.',
    permissionManagedHint: 'Esta permissão é gerenciada pelo aplicativo.',
    permissionSaveHint: 'As alterações de permissões valem depois de salvar.',
    permissionCategories: 'Categorias de permissões',
    selectAllPermissions: 'Todas',
    dataRanges: 'Alcances de dados ({{count}})',
    selectVisiblePermissions: 'Selecionar as permissões visíveis em {{name}}',
    permissionSummary: '{{enabled}} de {{total}} ativadas',
    preservedRecordScope: 'Manter a configuração existente',
    noRecordScope: 'Usar as regras padrão',
    permissionFilter: {
      limit: 'Até 20 condições',
      configure: 'Condições',
      title: 'Configurar o filtro de registros',
      description:
        'Aplique as condições ao rascunho da função e depois salve a função para que entrem em vigor.',
      all: 'Atender a todas as condições',
      any: 'Atender a qualquer condição',
      field: 'Campo',
      operator: 'Operador',
      valueType: 'Tipo de valor',
      value: 'Valor',
      text: 'Texto',
      number: 'Número',
      boolean: 'Booleano',
      true: 'Sim',
      false: 'Não',
      add: 'Adicionar condição',
      remove: 'Remover',
      cancel: 'Cancelar',
      apply: 'Aplicar',
      invalid:
        'Escolha campos válidos e preencha todos os valores. Inclua pelo menos uma condição.',
      advanced:
        'Este filtro existente usa condições avançadas. Ele será mantido, a menos que você o reconfigure explicitamente.',
      reconfigure: 'Reconfigurar',
      operators: {
        $eq: 'É igual a',
        $ne: 'É diferente de',
        $includes: 'Contém',
        $gt: 'Maior que',
        $gte: 'No mínimo',
        $lt: 'Menor que',
        $lte: 'No máximo',
        $empty: 'Está vazio',
        $notEmpty: 'Não está vazio',
      },
    },
    copyOfRole: '{{name}} (cópia)',
    selectRole: 'Selecione uma função',
    duplicateRole: 'Duplicar como nova função',
    discardChanges: 'Descartar alterações',
    unrestrictedRole: 'Todas as permissões',
    openPage: 'Abrir página',
    escalation: {
      roles:
        'Quem pode criar ou alterar funções pode dar qualquer permissão a qualquer função, inclusive à sua. O servidor não limita isso às permissões que a pessoa tem, então conceda apenas a administradores de confiança.',
      users:
        'Atribuir funções dá aos usuários tudo o que essas funções permitem, inclusive funções de administrador. Conceda apenas a administradores de confiança.',
    },
    permissionEditor: {
      menusTab: 'Acesso a páginas',
      objectsTab: 'Operações',
      settingsTab: 'Configurações do sistema',
      tabCount: '{{count}} / {{total}}',
      noMenus: 'Nenhuma página',
      emptyPage:
        '“{{menu}}” está liberada para esta função, mas ela ainda não pode visualizar {{object}}, então a página abre vazia.',
      openView: 'Ativar “{{action}}”',
      opensWith: 'Exibido com “{{action}}”',
      attention_one: '{{count}} página precisa de atenção',
      attention_other: '{{count}} páginas precisam de atenção',
      objects: 'Operações',
      search: 'Pesquisar objetos ou operações',
      clearSearch: 'Limpar pesquisa',
      noResults: 'Nenhum objeto ou operação correspondente',
      empty:
        'Esta aplicação ainda não declara operações. Operações como “Visualizar clientes” são declaradas quando uma funcionalidade de negócio é desenvolvida e então aparecem aqui para serem ativadas com um escopo de dados.',
      objectEnabled: '{{enabled}} de {{total}} ativadas',
      objectOff: 'Desativado',
      enableAll: 'Ativar tudo',
      viewOnly: 'Somente visualizar',
      disableAll: 'Desativar tudo',
      sameAsView: 'Igual a visualizar ({{scope}})',
      sameAsObjectView: 'Igual a visualizar {{object}} ({{scope}})',
      needsView: 'Requer visualizar {{object}}',
      scopeFor: 'Escopo de dados de {{action}}',
      scopeForSlot: '{{action}}: {{scope}}',
      managed: 'Gerenciado pela aplicação',
      unrestrictedTitle: 'Todas as permissões (sem restrição)',
      unrestrictedDescription:
        'Esta função abre todas as páginas e executa todas as operações em todos os dados, inclusive páginas e operações adicionadas depois. Não há nada a configurar.',
      confirmDisable_one:
        'Desativar {{actions}} também desativa {{dependents}}, que depende disso.',
      confirmDisable_other:
        'Desativar {{actions}} também desativa {{dependents}}, que dependem disso.',
      confirm: 'Desativar',
      dismiss: 'Entendi',
      noticeScopeReset_one:
        '{{actions}} volta a seguir o escopo de visualização ({{view}}).',
      noticeScopeReset_other:
        '{{actions}} voltam a seguir o escopo de visualização ({{view}}).',
      noticeAutoEnabled: 'Também foi ativado o que isto exige: {{actions}}.',
      noticeStaysOff: '{{action}} continua desativado.',
      noticeTurnOnFirst_one:
        'Isto requer {{actions}}, que nunca é ativado automaticamente. Ative-o primeiro.',
      noticeTurnOnFirst_other:
        'Isto requer {{actions}}, que nunca são ativados automaticamente. Ative-os primeiro.',
      noticeManagedRequirement_one:
        'Isto requer {{actions}}, que é gerenciado pela aplicação e não pode ser ativado aqui.',
      noticeManagedRequirement_other:
        'Isto requer {{actions}}, que são gerenciados pela aplicação e não podem ser ativados aqui.',
      noticeManagedDependent_one:
        'Nada foi desativado: {{actions}} é gerenciado pela aplicação e depende disso.',
      noticeManagedDependent_other:
        'Nada foi desativado: {{actions}} são gerenciados pela aplicação e dependem disso.',
      attention_many: '{{count}} páginas precisam de atenção',
      confirmDisable_many:
        'Desativar {{actions}} também desativa {{dependents}}, que dependem disso.',
      noticeScopeReset_many:
        '{{actions}} voltam a seguir o escopo de visualização ({{view}}).',
      noticeTurnOnFirst_many:
        'Isto requer {{actions}}, que nunca são ativados automaticamente. Ative-os primeiro.',
      noticeManagedRequirement_many:
        'Isto requer {{actions}}, que são gerenciados pela aplicação e não podem ser ativados aqui.',
      noticeManagedDependent_many:
        'Nada foi desativado: {{actions}} são gerenciados pela aplicação e dependem disso.',
    },
    recordScope: 'Escopo de registros',
    levelFor: 'Alcance de {{name}}',
  },
  'auth.preparingSession': 'Preparando sua sessão…',
  'auth.connectionFailed': 'Não foi possível conectar',
  'auth.connectionFailedDescription':
    'Não foi possível preparar a conexão em tempo real. Tente novamente para entrar no aplicativo ou saia.',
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
  'navigation.brandHome': 'Início do NocoSupport',
  'navigation.brandApps': 'Aplicativos NocoBase',
  'routeOverlay.close': 'Fechar',
  'routeOverlay.discardTitle': 'Descartar alterações?',
  'routeOverlay.discardDescription':
    'Suas alterações não foram salvas e serão perdidas.',
  'routeOverlay.keepEditing': 'Continuar editando',
  'routeOverlay.discard': 'Descartar',
  'status.deniedDescription': 'Você não tem permissão para acessar {{label}}.',
  'status.routeFailedDescription':
    'Não foi possível carregar a rota {{label}} de {{packageName}}.',
  shell: {
    basedOnTemplate: 'Baseado no modelo {{name}} v{{version}}',
    brandPartnership: 'AI + <brand>NocoBase</brand>',
    buildReliableSystems: 'Construa sistemas de negócio confiáveis',
  },
  home: {
    platform: 'NocoBase · Plataforma de aplicativos nativa de IA',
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
      'O seu Agent usa estes recursos diretamente, em vez de construí-los do zero. Abra um para obter um prompt que você pode editar e copiar.',
    viewPrompts: 'Ver prompts ({{count}})',
    prompt: {
      label: 'Prompt',
      hint: 'Edite o prompt para adequá-lo ao seu negócio antes de copiar. As alterações não são salvas quando a caixa de diálogo é fechada.',
      copy: 'Copiar',
      copiedShort: 'Copiado',
      copied: 'Prompt copiado',
      copyFailed:
        'Não foi possível copiar. Selecione o texto e copie manualmente.',
      reset: 'Restaurar padrão',
    },
    capabilities: {
      auth: {
        title: 'Autenticação',
        description:
          'Login, cadastro, redefinição de senha e login único (SSO) da empresa.',
        prompts: {
          disableSignUp: {
            label: 'Desativar cadastro',
            text: 'Este aplicativo é exclusivo para funcionários da empresa. Os administradores criam todas as contas.\nDesative o autocadastro e remova o link de cadastro da página de login.\nOs funcionários existentes devem continuar conseguindo entrar com suas contas e senhas.\nMantenha o link de esqueci a senha.',
          },
          companySso: {
            label: 'SSO da empresa',
            text: 'Permita que os funcionários entrem com a plataforma de identidade da empresa usando OIDC.\n\nMantenha o login com conta e senha e adicione um botão Conta da empresa.\nO botão abre a plataforma de identidade da empresa. Após o login bem-sucedido, volte para a página inicial do aplicativo.\n\nPermita que o primeiro login crie uma conta no aplicativo, identificada pelo identificador de usuário estável da plataforma.\nNão vincule contas automaticamente por nomes ou e-mails iguais. As novas contas usam as permissões padrão do aplicativo.\n\nListe as informações que o administrador da plataforma de identidade deve fornecer e a URL de callback que ele precisa registrar.',
          },
          apiKeys: {
            label: 'Chaves de API',
            text: 'Adicione uma entrada Chaves de integração ao menu do usuário, usando o recurso de chaves de API integrado do aplicativo.\nOs funcionários gerenciam apenas as chaves que criaram, informando uma finalidade e um prazo de validade em dias.\nMostre a chave completa apenas uma vez após a criação, com um aviso para copiá-la e guardá-la imediatamente.\nListe o nome de cada chave, um fragmento identificável, o status, a validade e o último uso, e permita revogá-la após confirmação.\nNunca mostre a chave completa na lista, nos logs ou nos detalhes.',
          },
        },
      },
      dataSources: {
        title: 'Fontes de dados',
        description:
          'Escolha o banco de dados do aplicativo e use dados de negócio de bancos de dados externos existentes.',
        prompts: {
          postgres: {
            label: 'Trocar banco de dados',
            text: 'Troque o banco de dados do aplicativo de SQLite para PostgreSQL.\nLeia os dados de conexão da configuração de execução do servidor, não do código-fonte.\nExplique qual driver de banco de dados instalar e quais configurações preencher, e me lembre de que os dados existentes não são migrados automaticamente.',
          },
          externalDatabase: {
            label: 'Banco de dados externo',
            text: 'Conecte o banco de dados financeiro existente da empresa como uma fonte de dados externa somente leitura; não modifique as tabelas dele.\nRelacione os registros pelo número do fornecedor e adicione uma seção Liquidação aos detalhes do fornecedor, mostrando o ciclo de liquidação, o limite de crédito e o status de liquidação, com a indicação da origem.\nContinue lendo os dados de contato do fornecedor do banco de dados do aplicativo e leia os dados de liquidação diretamente do banco de dados externo, sem importá-los.\nLeia as credenciais de conexão da configuração de execução do servidor.',
          },
        },
      },
      authorization: {
        title: 'Permissões',
        description:
          'Controle quem pode abrir quais páginas, executar quais ações e ver quais registros.',
        prompts: {
          jobs: {
            label: 'Cargos',
            text: 'Crie os cargos Solicitante de compras e Revisor de pedidos para o aplicativo.\nOs solicitantes de compras podem acessar a página de pedidos e ver os pedidos que solicitaram.\nOs revisores de pedidos podem acessar a página de pedidos, ver os pedidos e aprovar ou rejeitar pedidos pendentes.\nSomente os administradores do aplicativo podem alterar permissões e atribuições.\nUse o recurso de autorização existente do aplicativo para que os administradores possam ajustar permissões e atribuir pessoas depois.',
          },
          dataScopes: {
            label: 'Escopos de dados',
            text: 'Permita que os solicitantes de compras vejam apenas os próprios pedidos, usando o campo de solicitante do pedido para determinar a quem ele pertence.\nOs revisores de pedidos podem ver todos os pedidos e processar as aprovações pendentes.\nOs administradores podem ajustar o escopo de visualização de pedidos de cada cargo no respectivo conjunto de permissões.',
          },
          restrictions: {
            label: 'Restrições',
            text: 'Bob está ajudando temporariamente a revisar pedidos de compra e só pode ver pedidos de até 2.000.\nAdicione um limite de valor à ação Ver pedidos dele, mantendo o cargo e os escopos de dados existentes.\nAplique o limite aos pedidos dele e aos pedidos compartilhados com ele.\nOs administradores podem alterar o valor ou remover a regra; antes da remoção, explique que o escopo visível dele pode aumentar.',
          },
        },
      },
      workflow: {
        title: 'Fluxos de trabalho',
        description:
          'Faça os registros de negócio avançarem por etapas, com espera, tempos limite, novas tentativas e um histórico de quem fez o quê.',
        prompts: {
          stages: {
            label: 'Etapas',
            text: 'Adicione um processo aos pedidos de compra: Aguardando aprovação → Aguardando compra → Recebido → Concluído.\nOs revisores aprovam ou rejeitam; uma rejeição exige um motivo e devolve o pedido ao solicitante para revisão e reenvio.\nDepois que o comprador efetua a compra, o pedido fica aguardando compra; confirmar a entrega com um comprovante de recebimento assinado o move para Recebido, e a confirmação do solicitante o conclui.\nOs detalhes do pedido oferecem apenas as ações da etapa atual, e edições comuns não podem alterar a etapa.\nVerifique as etapas e as informações obrigatórias no servidor e nunca sobrescreva um resultado que outra pessoa já enviou.',
          },
          backgroundExport: {
            label: 'Exportação em segundo plano',
            text: 'Adicione uma página de relatório de pedidos que exporte os pedidos existentes para CSV.\nApós o envio, a exportação aguarda processamento, é gerada em segundo plano e é concluída com um link de download.\nMostre a etapa atual, o nome do arquivo, o número de pedidos exportados e os registros de envio e de processamento do sistema.\nRepita a geração com falha de acordo com regras e mantenha uma falha definitiva para o responsável tratar; executá-la novamente não deve criar arquivos de relatório duplicados.\nMantenha o progresso e o resultado visíveis após atualizar a página e permita que apenas pessoas autorizadas exportem pedidos.',
          },
          history: {
            label: 'Histórico',
            text: 'Mostre a etapa atual e o histórico de processamento nos detalhes do pedido.\nCada entrada mostra quem agiu, quando, a ação, a etapa antes e depois, e o motivo da rejeição ou o comprovante de recebimento assinado, se houver.\nMarque as ações executadas automaticamente como feitas pelo sistema.\nMantenha o progresso e o histórico após atualizar a página, para que todo o processo possa ser revisado depois de concluído.',
          },
        },
      },
      scheduler: {
        title: 'Tarefas agendadas',
        description:
          'Execute trabalhos de negócio em horários definidos e veja a próxima execução e os resultados.',
        prompts: {
          reminder: {
            label: 'Lembrete diário',
            text: 'Adicione um lembrete de Pedidos pendentes ao aplicativo de pedidos existente.\n\nÀs 09:00, horário de Pequim, todo dia útil, encontre os pedidos aguardando aprovação, agrupe-os por revisor e envie a cada revisor uma notificação no aplicativo.\nInclua a quantidade de pedidos pendentes e um link para a lista de pedidos pendentes. Não envie nada quando não houver pedidos pendentes.\nOs administradores podem ver o agendamento e os registros de execução, e pausar ou retomar os lembretes.',
          },
          weeklyReport: {
            label: 'Relatório semanal',
            text: 'Às 08:00, horário de Pequim, toda segunda-feira, gere o resumo de vendas da semana anterior e notifique o gerente de vendas.\nInclua a receita de vendas, a quantidade de pedidos e os totais por região. Os administradores podem ver a tarefa e os registros de execução.',
          },
        },
      },
      notification: {
        title: 'Notificações',
        description:
          'Envie mensagens no aplicativo, e-mails ou mensagens de bot de grupo quando algo acontecer.',
        prompts: {
          inApp: {
            label: 'Mensagem no aplicativo',
            text: 'Adicione a aprovação de pedidos ao aplicativo atual e notifique os solicitantes sobre os resultados por mensagens no aplicativo.\n\nOs pedidos incluem número, nome, solicitante, valor e status de aprovação.\nOs solicitantes podem ver os próprios pedidos. Os revisores podem ver os pedidos pendentes e aprová-los ou rejeitá-los. Reutilize os recursos de pedidos e aprovações existentes, se houver.\n\nApós a aprovação ou rejeição, envie uma mensagem no aplicativo apenas ao solicitante do pedido.\nO título indica se o pedido foi aprovado ou rejeitado. O corpo inclui o número do pedido, o nome e o resultado da aprovação.\nClicar na mensagem abre os detalhes do pedido correspondente.\nNão envie enquanto a aprovação estiver pendente. Notifique apenas uma vez para o mesmo resultado de aprovação.\nUma falha na notificação não afeta o resultado de aprovação salvo.',
          },
          email: {
            label: 'E-mail',
            text: 'Adicione e-mail às notificações de aprovação de pedidos existentes, usando o canal de e-mail configurado no aplicativo.\n\nDepois que um pedido for aprovado ou rejeitado, envie o resultado para o e-mail da conta do solicitante.\nInclua o número do pedido no assunto e o nome do pedido e o resultado no corpo.\nMantenha as mensagens no aplicativo existentes. Se o solicitante não tiver endereço de e-mail, envie apenas a mensagem no aplicativo.\nUma falha no e-mail não deve afetar o resultado da aprovação nem a mensagem no aplicativo.',
          },
        },
      },
      mail: {
        title: 'E-mail',
        description:
          'Conecte caixas de e-mail pessoais e leia, responda e envie e-mails de negócio.',
        prompts: {
          providers: {
            label: 'Provedor de e-mail',
            text: 'Configure o mailbox.org para o aplicativo em mail.providers, na configuração do servidor:\n- Servidor de entrada IMAP: imap.mailbox.org, porta 993, SSL/TLS.\n- Servidor de saída SMTP: smtp.mailbox.org, porta 465, SSL/TLS.\nOs usuários informam o próprio endereço de e-mail, nome de usuário e senha na página de contas de e-mail e escolhem a data a partir da qual a primeira sincronização começa; nunca grave senhas de e-mail na configuração ou no código-fonte.',
          },
          mailCenter: {
            label: 'Central de e-mail',
            text: 'O e-mail já vem integrado a este aplicativo; reutilize-o em vez de construí-lo novamente ou instalar outro plugin.\nAdicione as páginas Central de e-mail e Contas de e-mail à navegação, usando o espaço de trabalho de e-mail e as páginas de contas de e-mail fornecidas pelo recurso de e-mail.\nOs usuários podem conectar as próprias caixas de e-mail, sincronizar as mensagens recebidas, ler mensagens e anexos e responder, mantendo o assunto original e o contexto da conversa e endereçando a resposta ao remetente original.\nCada usuário trabalha com as próprias caixas de e-mail conectadas.',
          },
          correspondence: {
            label: 'E-mails do cliente',
            text: 'Adicione uma seção de correspondência aos detalhes do cliente, reutilizando os componentes integrados de leitura e redação de e-mail do aplicativo.\nMostre as mensagens cujo remetente ou destinatário corresponda aos endereços de e-mail dos contatos do cliente atual. Os vendedores podem ler mensagens, ver anexos e responder usando as próprias caixas de e-mail conectadas.',
          },
        },
      },
      file: {
        title: 'Arquivos',
        description:
          'Envie arquivos, anexe-os a registros e visualize ou baixe-os.',
        prompts: {
          attachments: {
            label: 'Anexos',
            text: 'Adicione anexos de compra ao meu aplicativo de gestão de pedidos existente.\n\nAdicione uma área de anexos aos detalhes do pedido. Cada pedido pode ter vários arquivos, incluindo PDF, imagens e DOCX.\nMostre os nomes e tamanhos dos arquivos, com ações para visualizar, baixar e remover anexos.\nApós o upload, permita que os usuários salvem os anexos no pedido atual. Mantenha-os disponíveis quando o pedido for reaberto.\nQualquer pessoa com acesso a um pedido pode ver e baixar os anexos dele. Solicitantes e revisores podem adicionar ou remover anexos.\nRemover um anexo apenas o desvincula do pedido atual; mantenha o arquivo.',
          },
          avatar: {
            label: 'Avatar',
            text: 'Adicione um avatar a cada funcionário, com uma imagem por funcionário.\nPermita enviar e substituir o avatar e mostre-o nas listas e nos detalhes de funcionários.\nUse o novo avatar após a substituição e mantenha-o visível após atualizar a página.',
          },
        },
      },
      i18n: {
        title: 'Idiomas',
        description:
          'Troque o idioma da interface, adicione idiomas e defina o padrão.',
        prompts: {
          addLanguage: {
            label: 'Adicionar um idioma',
            text: 'Adicione o espanhol ao meu aplicativo. Traduza a interface e as mensagens do servidor e inclua o espanhol no menu de idiomas.',
          },
          defaultLanguage: {
            label: 'Idioma padrão',
            text: 'Defina o chinês simplificado como idioma padrão do aplicativo para quem ainda não escolheu um. Mantenha o inglês disponível no menu de idiomas.',
          },
        },
      },
      theme: {
        title: 'Temas',
        description:
          'Ajuste cores, fontes e densidade, e alterne entre claro e escuro.',
        prompts: {
          changeTheme: {
            label: 'Alterar um tema',
            text: 'Atualize o tema Compacto: use azul como cor principal e aumente levemente o raio dos cantos. Mantenha as fontes, os tamanhos de texto e o espaçamento compacto atuais.',
          },
          newTheme: {
            label: 'Novo tema',
            text: 'Crie um tema Floresta com verde como cor principal, fundos suaves, cantos moderadamente arredondados e sombras sutis.',
          },
        },
      },
    },
  },
  appearance: {
    title: 'Aparência',
    mode: 'Modo de cor',
    preset: 'Tema',
    light: 'Claro',
    dark: 'Escuro',
    system: 'Sistema',
    themes: {
      default: 'Espaçoso',
      compact: 'Compacto',
    },
  },
  app: {
    title: 'NocoSupport',
  },
  actions: {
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
    filtersApplied: 'Filtros · {{count}}',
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
};

export default system;
