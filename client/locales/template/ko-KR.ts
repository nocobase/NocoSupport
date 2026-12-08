import type { SystemResource } from '../system/en-US.js';

/**
 * The template's copy (`../system/en-US.ts`: the shell, the sign-in pages, shared components, the Settings pages and the
 * Database Explorer) in ko-KR. The template ships only English and Chinese, so this file is the application's own and a
 * template upgrade leaves it alone; one that adds keys to the English fails the type check here until they are
 * translated. Taken from NocoCRM's translation of the same template copy.
 */
const system: SystemResource = {
  databaseExplorer: {
    title: '데이터베이스 탐색기',
    description: '애플리케이션의 데이터베이스 연결, 테이블, 필드를 살펴봅니다.',
    connection: '연결',
    chooseConnection: '연결 선택',
    defaultConnection: '기본',
    schemaManagement: {
      managed: '애플리케이션에서 관리',
      external: '외부에서 관리',
    },
    tables: '테이블',
    tablesIn: '{{connection}}의 테이블',
    searchTables: '테이블 이름 또는 제목으로 검색',
    clearSearch: '검색 지우기',
    tableCount_one: '테이블 {{count}}개',
    tableCount_other: '테이블 {{count}}개',
    tablesMatched_one: '테이블 {{total}}개 중 {{count}}개 일치',
    tablesMatched_other: '테이블 {{total}}개 중 {{count}}개 일치',
    loadingTables_one: '테이블 불러오는 중… 지금까지 {{count}}개 읽음',
    loadingTables_other: '테이블 불러오는 중… 지금까지 {{count}}개 읽음',
    truncated_one:
      '처음 {{count}}개 테이블만 표시합니다. 검색은 이 테이블만 대상으로 합니다.',
    truncated_other:
      '처음 {{count}}개 테이블만 표시합니다. 검색은 이 테이블들만 대상으로 합니다.',
    partial_one:
      '테이블 {{count}}개에서 불러오기가 중단되었습니다. 검색은 이 테이블들만 대상으로 합니다.',
    partial_other:
      '테이블 {{count}}개에서 불러오기가 중단되었습니다. 검색은 이 테이블들만 대상으로 합니다.',
    selectedHidden:
      '열려 있는 테이블 “{{table}}”이(가) 검색 조건과 일치하지 않습니다.',
    kind: {
      table: '테이블',
      view: '뷰',
      materializedView: '구체화된 뷰',
    },
    kindLabel: '종류',
    collectionName: '이름',
    tableName: '테이블',
    schema: '스키마',
    fields: '필드',
    fieldsOf: '{{table}}의 필드',
    searchFields: '필드 이름, 제목 또는 유형으로 검색',
    fieldCount_one: '필드 {{count}}개',
    fieldCount_other: '필드 {{count}}개',
    fieldsMatched_one: '필드 {{total}}개 중 {{count}}개 일치',
    fieldsMatched_other: '필드 {{total}}개 중 {{count}}개 일치',
    column: {
      field: '필드',
      type: '유형',
      nullable: 'Null 허용',
      references: '참조 대상',
    },
    primaryKey: '기본 키',
    yes: '예',
    no: '아니요',
    notReported: '보고되지 않음',
    notApplicable: '해당 없음',
    relationNullable: '관계(열 아님)',
    nullableTag: {
      yes: 'Null 허용',
      no: 'Null 불허',
      unknown: 'Null 허용 여부 보고되지 않음',
    },
    none: '없음',
    warnings_one: '검사 메모 {{count}}개',
    warnings_other: '검사 메모 {{count}}개',
    warningDescription: '일부 세부 정보가 불완전할 수 있습니다.',
    backToTables: '모든 테이블',
    selectTable: '필드를 보려면 테이블을 선택하세요.',
    loading: '불러오는 중',
    signIn: '로그인',
    retry: '다시 시도',
    notice: {
      unauthenticated: '세션이 만료되었습니다',
      forbidden: '데이터베이스를 탐색할 권한이 없습니다',
      connectionNotFound: '이 연결이 존재하지 않습니다',
      tableNotFound: '이 테이블이 연결에 존재하지 않습니다',
      unavailable: '지금은 데이터베이스를 사용할 수 없습니다',
      failed: '데이터베이스 정보를 불러올 수 없습니다',
      noConnections: '구성된 데이터베이스 연결이 없습니다',
      noTables: '이 연결에는 테이블이 없습니다',
      noFields: '이 테이블에는 필드가 없습니다',
      noResults: '결과 없음',
    },
  },
  pendingFeedback: {
    working: '처리 중…',
    longWait: '평소보다 오래 걸리고 있습니다. 계속 기다리셔도 됩니다.',
  },
  taskProgress: {
    queued: '시작 대기 중',
    running: '진행 중',
    completed: '완료됨',
    failed: '실패',
    canceled: '취소됨',
    count: '{{total}}개 중 {{processed}}개',
    processed: '{{processed}}개 처리됨',
    background: '이 페이지를 떠나도 계속 실행됩니다.',
  },
  listFeedback: {
    loading: '불러오는 중',
    empty: '아직 데이터가 없습니다',
    noResults: '결과 없음',
    forbidden: '접근 권한 없음',
    unauthenticated: '세션이 만료되었습니다',
    failed: '목록을 불러오지 못했습니다',
    refreshFailed: '새로 고치지 못해 이전 데이터를 표시합니다',
    retry: '다시 시도',
    retrying: '다시 시도하는 중…',
    clear: '필터 지우기',
    signIn: '로그인',
  },
  flowDiagram: {
    controls: '다이어그램 컨트롤',
    fitView: '화면에 맞추기',
    fullscreen: '전체 화면',
    exitFullscreen: '전체 화면 종료',
    escapeHint: 'Esc 키를 눌러 종료',
    leavesTo: '다음으로 이동',
    arrivesFrom: '이전 상태',
    otherRoutes: '다른 경로',
    minimap: '다이어그램 개요',
    configure: '설정',
    overview: '다이어그램 개요',
    actualSize: '실제 크기',
    states: '상태',
    transitions: '전환',
    configurable: '매개변수',
    current: '현재',
    visited: '거쳐 감',
    initial: '시작',
    final: '최종',
    state: '상태',
    zoomOut: '축소',
    zoomIn: '확대',
    fit: '화면에 맞추기',
    empty: '표시할 상태가 없습니다.',
    loading: '다이어그램을 배치하는 중…',
    failed: '이 다이어그램을 배치할 수 없습니다.',
    nodeHelp: 'Enter 또는 Space 키를 눌러 상태를 선택하세요.',
    edgeHelp: 'Enter 또는 Space 키를 눌러 전환을 선택하세요.',
  },
  settings: {
    workflows: {
      title: '워크플로 관리',
      description: '워크플로 정의와 실행 기록을 봅니다.',
      definitions: '정의',
      executions: '실행 기록',
      managementHint:
        '프로젝트 저장소에서 만들거나 변경하거나 삭제할 워크플로를 Agent에게 알려 주세요.',
      documentation: '문서 보기',
      emptyExecutions: '아직 기록된 워크플로 실행이 없습니다.',
    },
    listChanged: '목록이 변경되었습니다. 다시 시도하세요.',
    setup: {
      title: '기능 사전 요구 사항',
      checking: '현재 설정을 확인하는 중…',
      checkAgain: '다시 확인',
      ready: '확인한 사전 요구 사항이 모두 준비되었습니다.',
      missing: '아래 설정 항목을 검토하세요.',
      manageMembers: '구성원 관리',
      manageMembersFor: '{{role}} 구성원 관리',
      unavailable: '지금은 확인할 수 없습니다. 다시 시도하세요.',
      signIn: '세션이 만료되었습니다. 설정을 확인하려면 다시 로그인하세요.',
      forbidden: '이 설정을 확인할 권한이 없습니다. 관리자에게 문의하세요.',
      invalid:
        '이 사전 요구 사항을 확인할 수 없습니다. 애플리케이션 관리자에게 설정을 확인하도록 요청하세요.',
    },
    permissionManagement: '권한 관리',
    defaultAccess: {
      kindBusiness: '비즈니스 작업',
      kindTable: '데이터 테이블',
      kindLabel: '{{title}} ({{kind}})',
      noResourcesShort: '설정할 수 있는 객체가 없습니다',
      scopeInvalid: '유효한 데이터 범위를 선택하거나 필터 조건을 완성하세요.',
      deleteChanged:
        '이 규칙이 변경되었거나 제거되었습니다. 목록을 새로고침했으니 삭제하기 전에 검토하세요.',
      filterDescription:
        '이 규칙 초안에 조건을 적용한 후 규칙을 저장해야 적용됩니다.',
      fieldLabels: {
        name: '이름',
        id: 'ID',
      },
      delete: '삭제',
      title: '기본 데이터 범위',
      description:
        '작업 권한이 있는 사용자에게 데이터 접근을 추가합니다. 역할이 부여한 범위와 결합되며 제한 규칙의 적용을 받습니다.',
      manage: '기본 데이터 범위 관리',
      new: '새 기본 범위',
      edit: '기본 범위 세부 정보',
      resource: '비즈니스 객체',
      chooseResource: '비즈니스 객체 선택',
      action: '작업',
      scope: '데이터 범위',
      scopes: '작업 및 데이터 범위',
      none: '기본 범위 없음',
      all: '모든 레코드',
      custom: '사용자 지정 필터',
      records: '선택한 레코드 ({{count}})',
      retained: '기존 설정 유지',
      search: '비즈니스 객체 또는 키 검색',
      noResources:
        '사용 가능한 모든 비즈니스 객체에 이미 기본 규칙이 있거나, 등록된 설정 가능 객체가 없습니다.',
      unsupported:
        '이 규칙에는 현재 플러그인 카탈로그에 없는 설정이 포함되어 있습니다. 설정은 보존되며 읽기 전용으로 표시됩니다.',
      changed:
        '편집하는 동안 이 규칙이 변경되었거나 제거되었습니다. 저장하기 전에 다시 불러오세요. 초안은 저장되지 않았습니다.',
      duplicate:
        '이 키 또는 비즈니스 객체에는 이미 기본 규칙이 있습니다. 다른 키를 사용하거나 기존 규칙을 편집하세요.',
      invalid:
        '설정이 허용되지 않습니다. 비즈니스 객체, 작업, 데이터 범위를 확인하세요.',
      keyRequired: 'options, subjects, records 이외의 키를 입력하세요.',
      resourceRequired: '비즈니스 객체를 선택하세요.',
      reload: '규칙 다시 불러오기',
      saved: '기본 범위 “{{name}}”을(를) 저장했습니다',
      deleted: '기본 범위 “{{name}}”을(를) 삭제했습니다',
      deleteTitle: '기본 범위 “{{name}}”을(를) 삭제할까요?',
      deleteHint:
        '이 규칙이 제공하는 기본 접근 권한이 제거됩니다. 기존 역할 권한과 다른 규칙은 유지됩니다. 이 작업은 되돌릴 수 없습니다.',
      back: '기본 범위로 돌아가기',
      open: '보기 / 편집',
    },
    scopeHintFor: '{{name}}의 데이터 범위 안내',
    scopeExplanation:
      '각 범위는 해당 데이터에 적용됩니다. 작업은 권한 확인도 통과해야 합니다.',
    noAdditionalScopeHint:
      '이 역할은 레코드를 추가하지 않습니다. 실제 접근 권한은 다른 역할과 기본, 공유, 제한 규칙에 따라서도 달라집니다.',
    systemToolsHint:
      '시스템 설정과 도구를 관리합니다. 접근 권한을 부여하기 전에 각 작업에 포함된 기능을 검토하세요.',
    userAccountsHint:
      '사용자 정보, 계정 보안, 역할 할당을 관리합니다. 각 권한을 개별적으로 검토하세요.',
    businessOperationsHint:
      '이 역할이 수행할 수 있는 작업과 각 작업이 사용할 수 있는 데이터를 선택하세요.',
    roleAssignment: '역할 할당',
    accountSecurity: '계정 보안',
    userInformation: '사용자 정보',
    unnamedPage: '이름 없는 페이지 ({{path}})',
    revokeRoles: '역할 회수',
    keyConflict: '이 역할 키는 이미 사용 중입니다.',
    userPermissions: '사용자 및 계정',
    readUsers: '사용자 보기',
    createUsers: '사용자 만들기',
    updateUsers: '사용자 편집',
    inviteUsers: '사용자 초대',
    deleteUsers: '사용자 삭제',
    resetUserPassword: '비밀번호 재설정',
    assignRole: '역할 할당',
    actionSaved: '"{{name}}"의 접근 권한을 업데이트했습니다',
    identityConflict: '이 이메일 또는 사용자 이름은 이미 사용 중입니다.',
    signInAgain: '다시 로그인',
    reload: '역할 다시 불러오기',
    title: '시스템 설정',
    back: '뒤로',
    navigation: '설정 탐색',
    personal: {
      title: '개인 설정',
      navigation: '개인 설정 탐색',
      empty: '아직 개인 설정이 없습니다.',
      appearance: {
        title: '환경설정',
        description:
          '계정 메뉴의 언어 및 테마와 같은 설정이며, 이 브라우저에서 본인에게만 적용됩니다.',
      },
    },
    home: {
      empty: '아직 사용할 수 있는 설정이 없습니다.',
    },
    permissionManagementDescription:
      '각 역할이 열 수 있는 페이지, 할 수 있는 작업, 볼 수 있는 데이터를 설정합니다.',
    users: '사용자',
    roles: '역할 및 권한',
    rolesDescription: '각 역할이 접근하고 수행할 수 있는 일을 정의합니다.',
    roleSearch: '역할 이름 검색',
    newUser: '새 사용자',
    editUserFor: '{{name}} 편집',
    newRole: '새 역할',
    editRole: '역할 편집',
    name: '이름',
    username: '사용자 이름',
    email: '이메일',
    password: '초기 비밀번호',
    roleType: '역할 유형',
    roleName: '역할 이름',
    key: '키',
    status: '상태',
    actions: '작업',
    actionsFor: '{{name}} 작업',
    all: '모든 상태',
    enabled: '사용',
    disabled: '사용 안 함',
    clear: '필터 지우기',
    noResults: '일치하는 결과가 없습니다',
    clearHint: '다른 검색어를 사용하거나 필터를 지우세요.',
    noUsers: '아직 사용자가 없습니다',
    noRoles: '아직 역할이 없습니다',
    create: '만들기',
    edit: '편집',
    save: '저장',
    cancel: '취소',
    saving: '저장 중…',
    confirm: '확인',
    enable: '사용',
    disable: '사용 중지',
    revokeSessions: '세션 종료',
    created: '사용자 "{{name}}"을(를) 만들었습니다',
    saved: '"{{name}}"을(를) 저장했습니다',
    rolesSaved: '"{{name}}"의 역할을 업데이트했습니다',
    required: '이 필드에 값을 입력하세요',
    protected: '보호됨',
    custom: '사용자 지정',
    protectedHint:
      '이 역할은 보호되어 있습니다. 명시적으로 허용된 변경만 할 수 있습니다.',
    unsaved: '저장되지 않은 변경 사항',
    discardTitle: '변경 사항을 취소할까요?',
    discardHint: '저장하지 않은 변경 사항이 사라집니다.',
    failed: '요청을 완료할 수 없습니다. 다시 시도하세요.',
    invalidRequest:
      '일부 값이 유효하지 않습니다. 입력이나 필터를 확인한 후 다시 시도하세요.',
    retry: '다시 시도',
    loading: '불러오는 중',
    denied: '접근 권한이 없습니다. 관리자에게 문의하세요.',
    missing: '이 레코드가 존재하지 않거나 삭제되었습니다.',
    conflict:
      '요청이 현재 데이터와 충돌합니다. 최신 레코드를 검토한 후 다시 시도하세요.',
    sessionEnded: '세션이 만료되었습니다. 다시 로그인하세요.',
    previous: '이전',
    next: '다음',
    total_one: '사용자 {{count}}명',
    total_other: '사용자 {{count}}명',
    access: '접근 권한',
    expandPermissionGroup: '{{name}} 펼치기',
    collapsePermissionGroup: '{{name}} 접기',
    pagesOutsideNavigation: '탐색 메뉴 밖의 페이지',
    configurationPermissions: '설정 권한',
    configurationPermissionsHint:
      '시스템 설정, 사용자 관리, 비즈니스 설정에 대한 접근과 작업을 제어합니다. 실제 애플리케이션 기능만 표시됩니다.',
    permissionSearch: '카테고리, 그룹 또는 권한 검색',
    permissionAll: '전체',
    permissionGranted: '부여됨',
    permissionUngranted: '미부여',
    permissionStatus: '부여 상태',
    permissionClearSearch: '검색 지우기',
    permissionCollapseAll: '모두 접기',
    permissionExpandAll: '모두 펼치기',
    enabledOnly: '사용 중인 항목만',
    noPermissions: '설정할 권한이 없습니다',
    permissionEmptyHint:
      '애플리케이션 개발자에게 이 역할이 설정할 수 있는 권한을 제공하도록 요청하세요.',
    permissionReadOnlyHint: '이 권한은 읽기 전용입니다.',
    permissionManagedHint: '이 권한은 애플리케이션에서 관리합니다.',
    permissionSaveHint: '권한 변경 사항은 저장한 후 적용됩니다.',
    permissionCategories: '권한 카테고리',
    selectAllPermissions: '전체',
    dataRanges: '데이터 범위 ({{count}})',
    selectVisiblePermissions: '{{name}}에서 표시된 권한 선택',
    permissionSummary: '{{total}}개 중 {{enabled}}개 사용',
    preservedRecordScope: '기존 설정 유지',
    noRecordScope: '기본 규칙 사용',
    permissionFilter: {
      limit: '최대 20개 조건',
      configure: '조건',
      title: '레코드 필터 설정',
      description: '역할 초안에 조건을 적용한 후 역할을 저장해야 적용됩니다.',
      all: '모든 조건 일치',
      any: '하나 이상의 조건 일치',
      field: '필드',
      operator: '연산자',
      valueType: '값 유형',
      value: '값',
      text: '텍스트',
      number: '숫자',
      boolean: '불리언',
      true: '예',
      false: '아니요',
      add: '조건 추가',
      remove: '제거',
      cancel: '취소',
      apply: '적용',
      invalid:
        '유효한 필드를 선택하고 모든 값을 입력하세요. 조건을 하나 이상 포함해야 합니다.',
      advanced:
        '기존 필터에 고급 조건이 사용되었습니다. 직접 다시 설정하지 않으면 그대로 보존됩니다.',
      reconfigure: '다시 설정',
      operators: {
        $eq: '같음',
        $ne: '같지 않음',
        $includes: '포함',
        $gt: '초과',
        $gte: '이상',
        $lt: '미만',
        $lte: '이하',
        $empty: '비어 있음',
        $notEmpty: '비어 있지 않음',
      },
    },
    copyOfRole: '{{name}} (사본)',
    selectRole: '역할 선택',
    duplicateRole: '새 역할로 복제',
    discardChanges: '변경 사항 취소',
    unrestrictedRole: '모든 권한',
    openPage: '페이지 열기',
    escalation: {
      roles:
        '역할을 생성하거나 변경할 수 있는 사람은 자신의 역할을 포함한 모든 역할에 어떤 권한이든 부여할 수 있습니다. 서버는 이를 본인이 가진 권한으로 제한하지 않으므로 신뢰할 수 있는 관리자에게만 부여하세요.',
      users:
        '역할을 할당하면 사용자는 관리자 역할을 포함해 해당 역할이 허용하는 모든 것을 갖게 됩니다. 신뢰할 수 있는 관리자에게만 부여하세요.',
    },
    permissionEditor: {
      menusTab: '페이지 접근',
      objectsTab: '작업',
      settingsTab: '시스템 설정',
      tabCount: '{{count}} / {{total}}',
      noMenus: '페이지 없음',
      emptyPage:
        '이 역할은 “{{menu}}”에 접근할 수 있지만 아직 {{object}}을(를) 볼 수 없어 페이지가 비어 있습니다.',
      openView: '“{{action}}” 켜기',
      opensWith: '“{{action}}”와(과) 함께 표시',
      attention_one: '주의가 필요한 페이지 {{count}}개',
      attention_other: '주의가 필요한 페이지 {{count}}개',
      objects: '작업',
      search: '객체 또는 작업 검색',
      clearSearch: '검색 지우기',
      noResults: '일치하는 객체 또는 작업이 없습니다',
      empty:
        '이 애플리케이션은 아직 작업을 선언하지 않았습니다. “고객 보기” 같은 작업은 비즈니스 기능을 개발할 때 선언되며, 그 후 여기에 표시되어 데이터 범위와 함께 켤 수 있습니다.',
      objectEnabled: '{{total}}개 중 {{enabled}}개 켜짐',
      objectOff: '꺼짐',
      enableAll: '모두 켜기',
      viewOnly: '보기만',
      disableAll: '모두 끄기',
      sameAsView: '보기와 동일 ({{scope}})',
      sameAsObjectView: '{{object}} 보기와 동일 ({{scope}})',
      needsView: '{{object}} 보기 필요',
      scopeFor: '{{action}}의 데이터 범위',
      scopeForSlot: '{{action}}: {{scope}}',
      managed: '애플리케이션에서 관리',
      unrestrictedTitle: '모든 권한 (제한 없음)',
      unrestrictedDescription:
        '이 역할은 나중에 추가되는 페이지와 작업을 포함해 모든 페이지를 열고 모든 데이터에 대해 모든 작업을 수행합니다. 설정할 항목이 없습니다.',
      confirmDisable_one:
        '{{actions}}을(를) 끄면 이에 의존하는 {{dependents}}도 꺼집니다.',
      confirmDisable_other:
        '{{actions}}을(를) 끄면 이에 의존하는 {{dependents}}도 꺼집니다.',
      confirm: '끄기',
      dismiss: '확인',
      noticeScopeReset_one:
        '{{actions}}이(가) 다시 보기 범위({{view}})를 따릅니다.',
      noticeScopeReset_other:
        '{{actions}}이(가) 다시 보기 범위({{view}})를 따릅니다.',
      noticeAutoEnabled: '필요한 {{actions}}도 함께 켰습니다.',
      noticeStaysOff: '{{action}}은(는) 꺼진 상태로 유지됩니다.',
      noticeTurnOnFirst_one:
        '{{actions}}이(가) 필요하지만 자동으로 켜지지 않습니다. 먼저 켜세요.',
      noticeTurnOnFirst_other:
        '{{actions}}이(가) 필요하지만 자동으로 켜지지 않습니다. 먼저 켜세요.',
      noticeManagedRequirement_one:
        '{{actions}}이(가) 필요하지만 애플리케이션에서 관리하므로 여기에서 켤 수 없습니다.',
      noticeManagedRequirement_other:
        '{{actions}}이(가) 필요하지만 애플리케이션에서 관리하므로 여기에서 켤 수 없습니다.',
      noticeManagedDependent_one:
        '아무것도 끄지 않았습니다: 애플리케이션에서 관리하는 {{actions}}이(가) 이를 필요로 합니다.',
      noticeManagedDependent_other:
        '아무것도 끄지 않았습니다: 애플리케이션에서 관리하는 {{actions}}이(가) 이를 필요로 합니다.',
    },
    recordScope: '레코드 범위',
    levelFor: '{{name}}의 범위',
  },
  'auth.preparingSession': '세션을 준비하는 중…',
  'auth.connectionFailed': '연결할 수 없습니다',
  'auth.connectionFailedDescription':
    '실시간 연결을 준비할 수 없습니다. 다시 시도해 애플리케이션에 들어가거나 로그아웃하세요.',
  'auth.passwordResetSuccess':
    '비밀번호가 재설정되었습니다. 새 비밀번호로 로그인하세요.',
  'auth.requestNewResetLink': '새 재설정 링크 요청',
  formFeedback: {
    field: '이 값이 거부되었습니다. 확인한 후 다시 시도하세요.',
    invalid: '표시된 항목을 확인한 후 다시 시도하세요.',
    failed:
      '저장하지 못했습니다. 입력한 내용은 유지되었습니다. 다시 시도하세요.',
    network:
      '연결할 수 없습니다. 연결을 확인한 후 다시 시도하세요. 입력한 내용은 유지되었습니다.',
    denied:
      '현재 권한으로는 이 양식을 제출할 수 없습니다. 입력한 내용은 유지되었습니다.',
  },
  'deviceApproval.title': '기기 인증',
  'deviceApproval.description':
    '명령줄이나 다른 기기에서 내 계정으로 로그인하려고 합니다. 직접 로그인을 시작한 경우에만 승인하세요.',
  'deviceApproval.enterCode': '기기에 표시된 코드를 입력하세요.',
  'deviceApproval.codeLabel': '코드',
  'deviceApproval.continue': '계속',
  'deviceApproval.checking': '코드를 확인하는 중…',
  'deviceApproval.confirm':
    '이 코드가 기기에 표시된 코드와 일치하는지 확인하세요.',
  'deviceApproval.client': '{{client}}에서 요청함',
  'deviceApproval.approve': '승인',
  'deviceApproval.approving': '승인하는 중…',
  'deviceApproval.deny': '거부',
  'deviceApproval.denying': '거부하는 중…',
  'deviceApproval.approved':
    '기기가 승인되었습니다. 터미널로 돌아가 계속하세요. 이 페이지는 닫아도 됩니다.',
  'deviceApproval.denied':
    '요청이 거부되었습니다. 기기는 로그인되지 않았습니다. 이 페이지는 닫아도 됩니다.',
  'deviceApproval.expired':
    '이 코드는 만료되었습니다. 기기에서 로그인을 다시 시작하세요.',
  'deviceApproval.invalid':
    '유효하지 않은 코드입니다. 기기에 표시된 코드와 비교한 후 다시 시도하세요.',
  'deviceApproval.notYours': '이 코드는 이미 다른 계정에서 승인 중입니다.',
  'deviceApproval.error': '문제가 발생했습니다. 다시 시도하세요.',
  'deviceApproval.retry': '다시 시도',
  'deviceApproval.otherCode': '다른 코드 입력',
  'auth.welcome': '다시 오신 것을 환영합니다',
  'auth.loginDescription': '사용자 이름 또는 이메일과 비밀번호로 로그인하세요.',
  'auth.registerTitle': '계정 만들기',
  'auth.registerDescription': '시작하려면 계정을 만드세요.',
  'auth.registrationAccepted': '가입 요청을 보냈습니다',
  'auth.registrationGuidance':
    '보낸 사용자 이름과 비밀번호로 로그인해 보세요. 이 이메일로 이미 계정이 있다면 새 정보는 적용되지 않습니다. 기존 계정으로 로그인하거나 비밀번호를 재설정하세요. 로그인하기 전에 애플리케이션이 안내하는 인증 절차를 따르세요.',
  'auth.forgotTitle': '비밀번호 찾기',
  'auth.forgotDescription':
    '이메일을 입력하면 계정이 있는 경우 재설정 링크를 보내 드립니다.',
  'auth.passwordResetUnavailable':
    '셀프 서비스 비밀번호 재설정이 활성화되어 있지 않습니다. 비밀번호를 재설정하려면 관리자에게 문의하세요.',
  'auth.capabilityLoadFailed':
    '비밀번호 재설정 사용 가능 여부를 확인할 수 없습니다.',
  'auth.retry': '다시 시도',
  'auth.loading': '불러오는 중',
  'auth.resetDescription': '계정의 새 비밀번호를 정하세요.',
  'auth.resetTitle': '비밀번호 재설정',
  'auth.identifier': '사용자 이름 또는 이메일',
  'auth.password': '비밀번호',
  'auth.signIn': '로그인',
  'auth.signingIn': '로그인하는 중…',
  'auth.hidePassword': '비밀번호 숨기기',
  'auth.showPassword': '비밀번호 표시',
  'auth.forgotLink': '비밀번호를 잊으셨나요?',
  'auth.noAccount': '계정이 없으신가요?',
  'auth.signUp': '가입하기',
  'auth.createAccount': '계정 만들기',
  'auth.creatingAccount': '계정을 만드는 중…',
  'auth.name': '이름',
  'auth.username': '사용자 이름',
  'auth.email': '이메일',
  'auth.confirmPassword': '비밀번호 확인',
  'auth.existingAccount': '이미 계정이 있으신가요?',
  'auth.passwordMismatch': '비밀번호가 일치하지 않습니다.',
  'auth.resetting': '재설정하는 중…',
  'auth.newPassword': '새 비밀번호',
  'auth.confirmNewPassword': '새 비밀번호 확인',
  'auth.invalidResetLink':
    '이 비밀번호 재설정 링크는 유효하지 않거나 만료되었습니다.',
  'auth.backToSignIn': '로그인으로 돌아가기',
  'auth.sendResetLink': '재설정 링크 보내기',
  'auth.sending': '보내는 중…',
  'auth.resetSent': '계정이 있는 경우 재설정 링크를 보냈습니다.',
  'auth.rememberPassword': '비밀번호가 기억나셨나요?',
  'auth.methods': '로그인 방법',
  'auth.or': '또는 다음으로 계속',
  'auth.continueWith': '{provider}(으)로 계속',
  'auth.about': '이 애플리케이션 정보',
  'auth.platform': 'AI 네이티브 애플리케이션 플랫폼',
  'auth.marketingTitleFirst': 'AI + NocoBase',
  'auth.marketingTitleSecond': '신뢰할 수 있는 비즈니스 시스템 구축',
  'auth.marketingDescription':
    'AI에게 유연한 프론트엔드 프레임워크를 제공해 모든 경험을 자유롭게 만들게 하고, 그 아래의 데이터, 권한, 거버넌스는 NocoBase가 지킵니다.',
  'auth.frontend': 'AI 네이티브 프론트엔드',
  'auth.frontendDescription':
    '유연한 프레임워크 위에서 자유롭게 인터페이스를 구성합니다.',
  'auth.foundation': 'NocoBase 기반',
  'auth.foundationDescription': '신뢰할 수 있는 데이터, 접근 제어, 거버넌스.',
  'auth.marketingFooter': '위에서는 자유롭게, 아래에서는 든든하게.',
  'status.loading': '불러오는 중',
  'status.refreshing': '새로 고치는 중',
  'status.loadingPage': '페이지를 불러오는 중',
  'status.denied': '접근 거부됨',
  'status.pageFailed': '페이지를 불러올 수 없습니다',
  'status.retry': '다시 시도',
  'status.reloadPage': '페이지 새로 고침',
  'status.retryFailedDescription':
    '여전히 불러올 수 없습니다. 페이지 전체를 새로 고치면 해결될 수 있지만, 이 페이지에서 저장하지 않은 변경 사항이 사라질 수 있습니다.',
  'navigation.brandHome': 'NocoSupport 홈',
  'navigation.brandApps': 'NocoBase 애플리케이션',
  'routeOverlay.close': '닫기',
  'routeOverlay.discardTitle': '변경 사항을 취소할까요?',
  'routeOverlay.discardDescription':
    '변경 사항이 저장되지 않았으며 사라집니다.',
  'routeOverlay.keepEditing': '계속 편집',
  'routeOverlay.discard': '취소하기',
  'status.deniedDescription': '{{label}}에 접근할 권한이 없습니다.',
  'status.routeFailedDescription':
    '{{packageName}}의 경로 {{label}}을(를) 불러올 수 없습니다.',
  shell: {
    basedOnTemplate: '{{name}} 템플릿 v{{version}} 기반',
    brandPartnership: 'AI + <brand>NocoBase</brand>',
    buildReliableSystems: '신뢰할 수 있는 비즈니스 시스템 구축',
  },
  home: {
    platform: 'NocoBase · AI 네이티브 애플리케이션 플랫폼',
    title: '설명하면 Agent가 만듭니다',
    description:
      '이 애플리케이션은 코딩 Agent와 대화하며 개발합니다. 비즈니스에 필요한 것을 쉬운 말로 설명하면, Agent가 이 프로젝트에 페이지, 데이터 모델, API, 비즈니스 프로세스를 작성합니다.',
    steps: {
      describe: {
        title: '요구 사항 설명',
        description:
          '누가 사용하는지, 어떤 데이터를 보관하는지, 무엇이 일어나야 하는지 설명하세요.',
      },
      build: {
        title: 'Agent가 만들기',
        description:
          'Agent가 이 프로젝트와 기본 제공 기능을 읽은 후 코드를 작성합니다.',
      },
      review: {
        title: '확인 및 개선',
        description:
          '페이지를 새로고침해 사용해 본 후, 같은 방식으로 변경을 요청하세요.',
      },
    },
    example: {
      title: '이런 요청을 해 보세요',
      text: '구매 주문 애플리케이션을 만들어 주세요.\n\n주문에는 번호, 품목, 신청자, 금액, 승인 상태가 있습니다. 신청자는 주문을 만들고 자신의 주문만 볼 수 있으며, 검토자는 대기 중인 모든 주문을 보고 승인하거나 반려합니다.\n결정 후에는 수신함으로 신청자에게 주문 링크와 함께 알림을 보내세요.',
      hint: '이 프로젝트에서 연 Claude Code, Codex, Cursor 또는 다른 코딩 Agent에 붙여 넣으세요.',
    },
    capabilitiesTitle: '기본 제공 기능',
    capabilitiesDescription:
      'Agent는 처음부터 만드는 대신 이 기능을 바로 사용합니다. 하나를 열면 편집하고 복사할 수 있는 프롬프트가 나옵니다.',
    viewPrompts: '프롬프트 보기 ({{count}})',
    prompt: {
      label: '프롬프트',
      hint: '복사하기 전에 비즈니스에 맞게 프롬프트를 편집하세요. 대화 상자를 닫으면 변경 사항은 저장되지 않습니다.',
      copy: '복사',
      copiedShort: '복사됨',
      copied: '프롬프트를 복사했습니다',
      copyFailed: '복사할 수 없습니다. 텍스트를 선택해 직접 복사하세요.',
      reset: '기본값으로 복원',
    },
    capabilities: {
      auth: {
        title: '인증',
        description: '로그인, 가입, 비밀번호 재설정, 회사 통합 로그인(SSO).',
        prompts: {
          disableSignUp: {
            label: '가입 닫기',
            text: '이 애플리케이션은 회사 직원 전용입니다. 모든 계정은 관리자가 만듭니다.\n셀프 가입을 비활성화하고 로그인 페이지에서 가입 링크를 제거하세요.\n기존 직원은 계속 자신의 계정과 비밀번호로 로그인할 수 있어야 합니다.\n비밀번호 찾기 링크는 유지하세요.',
          },
          companySso: {
            label: '회사 SSO',
            text: '직원이 OIDC를 사용해 회사 ID 플랫폼으로 로그인할 수 있게 해 주세요.\n\n계정-비밀번호 로그인은 유지하고 회사 계정 버튼을 추가하세요.\n이 버튼은 회사 ID 플랫폼을 엽니다. 로그인에 성공하면 애플리케이션의 홈페이지로 돌아갑니다.\n\n처음 로그인할 때 애플리케이션 계정을 만들 수 있게 하고, 플랫폼의 고정된 사용자 식별자로 식별하세요.\n이름이나 이메일을 비교해 계정을 자동으로 연결하지 마세요. 새 계정은 애플리케이션의 기본 권한을 사용합니다.\n\nID 플랫폼 관리자가 제공해야 하는 정보와 등록해야 하는 콜백 URL을 알려 주세요.',
          },
          apiKeys: {
            label: 'API 키',
            text: '애플리케이션의 기본 제공 API 키 기능을 사용해 사용자 메뉴에 통합 키 항목을 추가하세요.\n직원은 자신이 만든 키만 관리하며, 용도와 유효 기간(일)을 입력합니다.\n전체 키는 생성 직후 한 번만 표시하고, 바로 복사해 보관하라는 안내를 보여 주세요.\n각 키의 이름, 식별 가능한 일부, 상태, 만료일, 마지막 사용을 나열하고, 확인 후 키를 폐기할 수 있게 하세요.\n목록, 로그, 세부 정보에는 전체 키를 절대 표시하지 마세요.',
          },
        },
      },
      dataSources: {
        title: '데이터 소스',
        description:
          '애플리케이션 데이터베이스를 선택하고 기존 외부 데이터베이스의 비즈니스 데이터를 사용합니다.',
        prompts: {
          postgres: {
            label: '데이터베이스 전환',
            text: '애플리케이션 데이터베이스를 SQLite에서 PostgreSQL로 전환하세요.\n연결 정보는 소스 코드가 아닌 서버의 런타임 설정에서 읽으세요.\n설치할 데이터베이스 드라이버와 입력할 설정을 설명하고, 기존 데이터는 자동으로 마이그레이션되지 않는다는 점을 알려 주세요.',
          },
          externalDatabase: {
            label: '외부 데이터베이스',
            text: '회사의 기존 재무 데이터베이스를 읽기 전용 외부 데이터 소스로 연결하고, 테이블은 수정하지 마세요.\n공급업체 번호로 레코드를 매칭하고, 공급업체 세부 정보에 정산 주기, 신용 한도, 정산 상태를 보여 주는 정산 섹션을 추가하며 출처를 표시하세요.\n공급업체 연락처 정보는 계속 애플리케이션 데이터베이스에서 읽고, 정산 데이터는 가져오지 않고 외부 데이터베이스에서 직접 읽으세요.\n연결 자격 증명은 서버의 런타임 설정에서 읽으세요.',
          },
        },
      },
      authorization: {
        title: '권한',
        description:
          '누가 어떤 페이지를 열고, 어떤 작업을 실행하고, 어떤 레코드를 볼 수 있는지 제어합니다.',
        prompts: {
          jobs: {
            label: '직무',
            text: '애플리케이션에 구매 신청자와 주문 검토자 직무를 만드세요.\n구매 신청자는 주문 페이지에 들어가 자신이 신청한 주문을 볼 수 있습니다.\n주문 검토자는 주문 페이지에 들어가 주문을 보고, 대기 중인 주문을 승인하거나 반려할 수 있습니다.\n권한과 할당은 애플리케이션 관리자만 변경할 수 있습니다.\n애플리케이션의 기존 권한 기능을 사용해 관리자가 나중에 권한을 조정하고 사람을 할당할 수 있게 하세요.',
          },
          dataScopes: {
            label: '데이터 범위',
            text: '구매 신청자는 자신의 주문만 볼 수 있게 하고, 주문의 신청자 필드로 소유자를 판단하세요.\n주문 검토자는 모든 주문을 보고 대기 중인 승인을 처리할 수 있습니다.\n관리자는 각 직무의 권한 세트에서 주문 조회 범위를 조정할 수 있습니다.',
          },
          restrictions: {
            label: '제한',
            text: 'Bob은 임시로 구매 주문 검토를 돕고 있으며, 금액이 2,000 이하인 주문만 볼 수 있습니다.\n그의 주문 보기 작업에 금액 제한을 추가하되, 기존 직무와 데이터 범위는 유지하세요.\n제한은 그 자신의 주문과 그에게 공유된 주문에 적용하세요.\n관리자는 금액을 변경하거나 규칙을 제거할 수 있으며, 제거하기 전에 그가 볼 수 있는 범위가 넓어질 수 있다고 설명하세요.',
          },
        },
      },
      workflow: {
        title: '워크플로',
        description:
          '대기, 시간 초과, 재시도와 누가 무엇을 했는지에 대한 기록과 함께 비즈니스 레코드를 단계별로 진행합니다.',
        prompts: {
          stages: {
            label: '단계',
            text: '구매 주문에 프로세스를 추가하세요: 승인 대기 → 구매 대기 → 입고됨 → 완료.\n검토자는 승인하거나 반려하며, 반려할 때는 이유가 필요하고 주문은 신청자에게 돌아가 수정 후 다시 제출됩니다.\n구매 담당자가 구매를 진행하면 주문은 구매 대기 상태가 되고, 서명된 수령증으로 배송을 확인하면 입고됨으로 이동하며, 신청자가 확인하면 완료됩니다.\n주문 세부 정보에는 현재 단계의 작업만 표시하고, 일반 편집으로는 단계를 변경할 수 없게 하세요.\n단계와 필수 정보는 서버에서 확인하고, 다른 사람이 이미 제출한 결과를 절대 덮어쓰지 마세요.',
          },
          backgroundExport: {
            label: '백그라운드 내보내기',
            text: '기존 주문을 CSV로 내보내는 주문 보고서 페이지를 추가하세요.\n제출 후 내보내기는 처리 대기 상태가 되고, 백그라운드에서 생성되며, 다운로드 링크와 함께 완료됩니다.\n현재 단계, 파일 이름, 내보낸 주문 수, 제출 및 시스템 처리 기록을 표시하세요.\n생성에 실패하면 규칙에 따라 재시도하고, 최종 실패는 소유자가 처리하도록 남겨 두세요. 다시 실행해도 보고서 파일이 중복 생성되어서는 안 됩니다.\n페이지를 새로고침해도 진행 상황과 결과가 보이게 하고, 권한이 있는 사람만 주문을 내보낼 수 있게 하세요.',
          },
          history: {
            label: '기록',
            text: '주문 세부 정보에 현재 단계와 처리 기록을 표시하세요.\n각 항목에는 수행자, 시간, 작업, 이전 및 이후 단계, 반려 사유나 서명된 수령증을 표시합니다.\n자동으로 수행된 작업은 시스템이 수행한 것으로 표시하세요.\n페이지를 새로고침해도 진행 상황과 기록이 유지되어 완료 후 전체 프로세스를 검토할 수 있게 하세요.',
          },
        },
      },
      scheduler: {
        title: '예약 작업',
        description:
          '정해진 시간에 비즈니스 작업을 실행하고, 다음 실행과 결과를 확인합니다.',
        prompts: {
          reminder: {
            label: '일일 알림',
            text: '기존 주문 애플리케이션에 대기 중인 주문 알림을 추가하세요.\n\n평일 매일 베이징 시간 09:00에 승인 대기 중인 주문을 찾아 검토자별로 묶고, 각 검토자에게 앱 내 알림을 하나씩 보내세요.\n대기 중인 주문 수와 대기 중인 주문 목록 링크를 포함하세요. 대기 중인 주문이 없으면 아무것도 보내지 마세요.\n관리자는 일정과 실행 기록을 보고 알림을 일시 중지하거나 재개할 수 있습니다.',
          },
          weeklyReport: {
            label: '주간 보고서',
            text: '매주 월요일 베이징 시간 08:00에 지난주 영업 요약을 생성하고 영업 관리자에게 알리세요.\n매출, 주문 수, 지역별 합계를 포함하세요. 관리자는 작업과 실행 기록을 볼 수 있습니다.',
          },
        },
      },
      notification: {
        title: '알림',
        description:
          '어떤 일이 발생하면 앱 내 메시지, 이메일 또는 그룹 봇 메시지를 보냅니다.',
        prompts: {
          inApp: {
            label: '앱 내 메시지',
            text: '현재 애플리케이션에 주문 승인을 추가하고, 앱 내 메시지로 신청자에게 결과를 알리세요.\n\n주문에는 번호, 이름, 신청자, 금액, 승인 상태가 포함됩니다.\n신청자는 자신의 주문을 볼 수 있습니다. 검토자는 대기 중인 주문을 보고 승인하거나 반려할 수 있습니다. 기존 주문 및 승인 기능이 있다면 재사용하세요.\n\n승인 또는 반려 후에는 주문 신청자에게만 앱 내 메시지를 하나 보내세요.\n제목에는 주문이 승인되었는지 반려되었는지 표시합니다. 본문에는 주문 번호, 이름, 승인 결과를 포함합니다.\n메시지를 클릭하면 해당 주문 세부 정보가 열립니다.\n승인 대기 중에는 보내지 마세요. 같은 승인 결과에 대해서는 한 번만 알리세요.\n알림 실패는 저장된 승인 결과에 영향을 주지 않습니다.',
          },
          email: {
            label: '이메일',
            text: '애플리케이션에 설정된 이메일 채널을 사용해 기존 주문 승인 알림에 이메일을 추가하세요.\n\n주문이 승인되거나 반려되면 신청자의 계정 이메일로 결과를 보내세요.\n제목에는 주문 번호를, 본문에는 주문 이름과 결과를 포함하세요.\n기존 앱 내 메시지는 유지하세요. 신청자에게 이메일 주소가 없으면 앱 내 메시지만 보내세요.\n이메일 실패는 승인 결과나 앱 내 메시지에 영향을 주어서는 안 됩니다.',
          },
        },
      },
      mail: {
        title: '메일',
        description:
          '개인 메일함을 연결해 업무 이메일을 읽고, 답장하고, 보냅니다.',
        prompts: {
          providers: {
            label: '메일 제공업체',
            text: '서버 설정의 mail.providers에 애플리케이션용 mailbox.org를 설정하세요:\n- IMAP 수신 서버: imap.mailbox.org, 포트 993, SSL/TLS.\n- SMTP 발신 서버: smtp.mailbox.org, 포트 465, SSL/TLS.\n사용자는 메일함 계정 페이지에서 자신의 이메일 주소, 사용자 이름, 비밀번호를 입력하고 첫 동기화를 시작할 날짜를 선택합니다. 메일함 비밀번호를 설정이나 소스 코드에 절대 기록하지 마세요.',
          },
          mailCenter: {
            label: '메일 센터',
            text: '메일은 이 애플리케이션에 기본 제공됩니다. 다시 만들거나 다른 플러그인을 설치하지 말고 재사용하세요.\n메일 기능이 제공하는 메일 워크스페이스와 메일함 계정 페이지를 사용해 탐색 메뉴에 메일 센터와 메일함 계정 페이지를 추가하세요.\n사용자는 자신의 메일함을 연결하고, 수신 메시지를 동기화하고, 메시지와 첨부 파일을 읽고, 원래 제목과 대화 맥락을 유지한 채 원래 발신자에게 답장할 수 있습니다.\n각 사용자는 자신이 연결한 메일함으로 작업합니다.',
          },
          correspondence: {
            label: '고객 이메일',
            text: '애플리케이션의 기본 제공 메일 읽기 및 작성 컴포넌트를 재사용해 고객 세부 정보에 서신 섹션을 추가하세요.\n발신자나 수신자가 현재 고객의 연락처 이메일 주소와 일치하는 메시지를 표시하세요. 영업 사원은 자신이 연결한 메일함으로 메시지를 읽고, 첨부 파일을 보고, 답장할 수 있습니다.',
          },
        },
      },
      file: {
        title: '파일',
        description:
          '파일을 업로드해 레코드에 첨부하고, 미리 보거나 다운로드합니다.',
        prompts: {
          attachments: {
            label: '첨부 파일',
            text: '기존 주문 관리 애플리케이션에 구매 첨부 파일을 추가하세요.\n\n주문 세부 정보에 첨부 파일 영역을 추가하세요. 각 주문에는 PDF, 이미지, DOCX를 포함한 여러 파일을 첨부할 수 있습니다.\n파일 이름과 크기를 표시하고, 첨부 파일을 미리 보기, 다운로드, 제거하는 작업을 제공하세요.\n업로드 후 사용자가 첨부 파일을 현재 주문에 저장할 수 있게 하세요. 주문을 다시 열어도 첨부 파일을 사용할 수 있어야 합니다.\n주문에 접근할 수 있는 사람은 누구나 첨부 파일을 보고 다운로드할 수 있습니다. 신청자와 검토자는 첨부 파일을 추가하거나 제거할 수 있습니다.\n첨부 파일을 제거하면 현재 주문과의 연결만 해제되며, 파일은 유지됩니다.',
          },
          avatar: {
            label: '아바타',
            text: '각 직원에게 이미지 한 장으로 된 아바타를 추가하세요.\n아바타 업로드와 교체를 지원하고, 직원 목록과 세부 정보에 표시하세요.\n교체 후에는 새 아바타를 사용하고, 페이지를 새로고침해도 계속 보이게 하세요.',
          },
        },
      },
      i18n: {
        title: '언어',
        description:
          '인터페이스 언어를 전환하고, 언어를 추가하고, 기본 언어를 설정합니다.',
        prompts: {
          addLanguage: {
            label: '언어 추가',
            text: '내 애플리케이션에 스페인어를 추가하세요. 인터페이스와 서버 메시지를 번역하고, 언어 메뉴에 스페인어를 추가하세요.',
          },
          defaultLanguage: {
            label: '기본 언어',
            text: '언어를 선택하지 않은 사람을 위해 중국어 간체를 애플리케이션의 기본 언어로 설정하세요. 언어 메뉴에서 영어는 계속 사용할 수 있게 하세요.',
          },
        },
      },
      theme: {
        title: '테마',
        description:
          '색상, 글꼴, 밀도를 조정하고 라이트와 다크 모드를 전환합니다.',
        prompts: {
          changeTheme: {
            label: '테마 변경',
            text: 'Compact 테마를 업데이트하세요. 기본 색상으로 파란색을 사용하고 모서리 반경을 약간 늘리세요. 현재 글꼴, 글자 크기, 촘촘한 간격은 유지하세요.',
          },
          newTheme: {
            label: '새 테마',
            text: '녹색을 기본 색상으로 하고, 부드러운 배경, 적당히 둥근 모서리, 은은한 그림자를 가진 Forest 테마를 만드세요.',
          },
        },
      },
    },
  },
  appearance: {
    title: '화면 모양',
    mode: '색상 모드',
    preset: '테마',
    light: '라이트',
    dark: '다크',
    system: '시스템',
    themes: {
      default: '여유롭게',
      compact: '촘촘하게',
    },
  },
  app: {
    title: 'NocoSupport',
  },
  actions: {
    close: '닫기',
    save: '저장',
    cancel: '취소',
    confirm: '확인',
    language: '언어',
  },
  notices: {
    serverLocaleFallback:
      '서버가 이 언어를 지원하지 않아 서버 메시지는 영어로 표시됩니다.',
    languageChangeFailed: '언어를 변경할 수 없습니다. 다시 시도하세요.',
  },
  account: {
    signOutFailed: '로그아웃할 수 없습니다. 다시 시도하세요.',
    openMenu: '계정 메뉴 열기',
    fallback: '계정',
    signOut: '로그아웃',
    signingOut: '로그아웃하는 중…',
  },
  navigation: {
    resources: '리소스',
    home: '개요',
    open: '탐색 메뉴 열기',
    close: '탐색 메뉴 닫기',
    expand: '탐색 메뉴 펼치기',
    collapse: '탐색 메뉴 접기',
    toggle: '탐색 메뉴 펼치기 또는 접기',
    label: '애플리케이션 탐색',
    description: '이 애플리케이션의 페이지로 이동합니다.',
    breadcrumb: '이동 경로',
    breadcrumbMore: '중간 단계 표시',
    moreActions: '더 많은 작업',
    back: '뒤로',
    backTo: '{{label}}(으)로 돌아가기',
  },
  dataTable: {
    noResults: '결과가 없습니다.',
    sortAscending: '오름차순',
    sortDescending: '내림차순',
    sort: '정렬',
    sortBy: '정렬 기준',
    filters: '필터',
    filtersApplied: '필터 · {{count}}',
    selectPage: '이 페이지 모두 선택',
    hideColumn: '숨기기',
    view: '보기',
    toggleColumns: '열 표시 전환',
    selectedCount: '{{total}}개 행 중 {{selected}}개 선택됨.',
    rowsPerPage: '페이지당 행 수',
    pageOf: '{{page}} / {{pageCount}} 페이지',
    firstPage: '첫 페이지로 이동',
    previousPage: '이전 페이지로 이동',
    nextPage: '다음 페이지로 이동',
    lastPage: '마지막 페이지로 이동',
  },
  datePicker: {
    placeholder: '날짜 선택',
    rangePlaceholder: '날짜 범위 선택',
    clear: '지우기',
  },
};

export default system;
