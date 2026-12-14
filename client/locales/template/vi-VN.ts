import type { SystemResource } from '../system/en-US.js';

/**
 * The template's copy (`../system/en-US.ts`: the shell, the sign-in pages, shared components, the Settings pages and the
 * Database Explorer) in vi-VN. The template ships only English and Chinese, so this file is the application's own and a
 * template upgrade leaves it alone; one that adds keys to the English fails the type check here until they are
 * translated. Taken from NocoCRM's translation of the same template copy.
 */
const system: SystemResource = {
  databaseExplorer: {
    title: 'Trình duyệt cơ sở dữ liệu',
    description:
      'Duyệt các kết nối cơ sở dữ liệu, bảng và trường của ứng dụng.',
    connection: 'Kết nối',
    chooseConnection: 'Chọn kết nối',
    defaultConnection: 'Mặc định',
    schemaManagement: {
      managed: 'Do ứng dụng quản lý',
      external: 'Được quản lý bên ngoài',
    },
    tables: 'Bảng',
    tablesIn: 'Các bảng trong {{connection}}',
    searchTables: 'Tìm theo tên hoặc tiêu đề bảng',
    clearSearch: 'Xóa tìm kiếm',
    tableCount_one: '{{count}} bảng',
    tableCount_other: '{{count}} bảng',
    tablesMatched_one: '{{count}} trên {{total}} bảng khớp',
    tablesMatched_other: '{{count}} trên {{total}} bảng khớp',
    loadingTables_one: 'Đang tải bảng… đã đọc {{count}}',
    loadingTables_other: 'Đang tải bảng… đã đọc {{count}}',
    truncated_one:
      'Chỉ liệt kê {{count}} bảng đầu tiên; tìm kiếm chỉ bao gồm bảng này.',
    truncated_other:
      'Chỉ liệt kê {{count}} bảng đầu tiên; tìm kiếm chỉ bao gồm các bảng này.',
    partial_one:
      'Việc tải dừng sau {{count}} bảng; tìm kiếm chỉ bao gồm các bảng này.',
    partial_other:
      'Việc tải dừng sau {{count}} bảng; tìm kiếm chỉ bao gồm các bảng này.',
    selectedHidden: 'Bảng đang mở “{{table}}” không khớp với tìm kiếm.',
    kind: {
      table: 'Bảng',
      view: 'Khung nhìn',
      materializedView: 'View cụ thể hóa',
    },
    kindLabel: 'Loại',
    collectionName: 'Tên',
    tableName: 'Bảng',
    schema: 'Lược đồ',
    fields: 'Trường',
    fieldsOf: 'Các trường của {{table}}',
    searchFields: 'Tìm theo tên, tiêu đề hoặc kiểu trường',
    fieldCount_one: '{{count}} trường',
    fieldCount_other: '{{count}} trường',
    fieldsMatched_one: '{{count}} trên {{total}} trường khớp',
    fieldsMatched_other: '{{count}} trên {{total}} trường khớp',
    column: {
      field: 'Trường',
      type: 'Kiểu',
      nullable: 'Cho phép null',
      references: 'Tham chiếu đến',
    },
    primaryKey: 'Khóa chính',
    yes: 'Có',
    no: 'Không',
    notReported: 'Không được báo cáo',
    notApplicable: 'Không áp dụng',
    relationNullable: 'Quan hệ, không phải cột',
    nullableTag: {
      yes: 'Cho phép null',
      no: 'Không null',
      unknown: 'Không báo cáo khả năng null',
    },
    none: 'Không có',
    warnings_one: '{{count}} ghi chú kiểm tra',
    warnings_other: '{{count}} ghi chú kiểm tra',
    warningDescription: 'Một số chi tiết có thể chưa đầy đủ.',
    backToTables: 'Tất cả bảng',
    selectTable: 'Chọn một bảng để xem các trường của nó.',
    loading: 'Đang tải',
    signIn: 'Đăng nhập',
    retry: 'Thử lại',
    notice: {
      unauthenticated: 'Phiên đã hết hạn',
      forbidden: 'Bạn không có quyền duyệt cơ sở dữ liệu',
      connectionNotFound: 'Kết nối này không tồn tại',
      tableNotFound: 'Bảng này không tồn tại trong kết nối',
      unavailable: 'Cơ sở dữ liệu hiện không khả dụng',
      failed: 'Không thể tải thông tin cơ sở dữ liệu',
      noConnections: 'Chưa cấu hình kết nối cơ sở dữ liệu nào',
      noTables: 'Kết nối này không có bảng nào',
      noFields: 'Bảng này không có trường nào',
      noResults: 'Không có kết quả',
    },
  },
  pendingFeedback: {
    working: 'Đang xử lý…',
    longWait:
      'Việc này mất nhiều thời gian hơn bình thường. Bạn có thể tiếp tục chờ.',
  },
  taskProgress: {
    queued: 'Đang chờ bắt đầu',
    running: 'Đang chạy',
    completed: 'Đã hoàn tất',
    failed: 'Thất bại',
    canceled: 'Đã hủy',
    count: '{{processed}} / {{total}}',
    processed: 'Đã xử lý {{processed}}',
    background: 'Tác vụ vẫn chạy nếu bạn rời trang này.',
  },
  listFeedback: {
    loading: 'Đang tải',
    empty: 'Chưa có dữ liệu',
    noResults: 'Không có kết quả',
    forbidden: 'Không có quyền truy cập',
    unauthenticated: 'Phiên đã hết hạn',
    failed: 'Không thể tải danh sách',
    refreshFailed: 'Làm mới thất bại; đang hiển thị dữ liệu cũ',
    retry: 'Thử lại',
    retrying: 'Đang thử lại…',
    clear: 'Xóa bộ lọc',
    signIn: 'Đăng nhập',
  },
  flowDiagram: {
    controls: 'Điều khiển sơ đồ',
    fitView: 'Vừa khung nhìn',
    fullscreen: 'Toàn màn hình',
    exitFullscreen: 'Thoát toàn màn hình',
    escapeHint: 'Nhấn Esc để thoát',
    leavesTo: 'Dẫn đến',
    arrivesFrom: 'Đến từ',
    otherRoutes: 'Đường khác',
    minimap: 'Tổng quan sơ đồ',
    configure: 'Cấu hình',
    overview: 'Tổng quan sơ đồ',
    actualSize: 'Kích thước thực',
    states: 'Trạng thái',
    transitions: 'Chuyển tiếp',
    configurable: 'Tham số',
    current: 'Hiện tại',
    visited: 'Đã qua',
    initial: 'Ban đầu',
    final: 'Kết thúc',
    state: 'Trạng thái',
    zoomOut: 'Thu nhỏ',
    zoomIn: 'Phóng to',
    fit: 'Vừa khung nhìn',
    empty: 'Không có trạng thái nào để hiển thị.',
    loading: 'Đang sắp xếp sơ đồ…',
    failed: 'Không thể sắp xếp sơ đồ này.',
    nodeHelp: 'Nhấn Enter hoặc Space để chọn một trạng thái.',
    edgeHelp: 'Nhấn Enter hoặc Space để chọn một bước chuyển.',
  },
  settings: {
    workflows: {
      title: 'Quản lý quy trình',
      description: 'Xem định nghĩa quy trình và lịch sử thực thi.',
      definitions: 'Định nghĩa',
      executions: 'Lần thực thi',
      managementHint:
        'Trong kho mã của dự án, hãy cho Agent biết quy trình bạn muốn tạo, sửa hoặc xóa.',
      documentation: 'Xem tài liệu',
      emptyExecutions: 'Chưa có lần thực thi quy trình nào được ghi lại.',
    },
    listChanged: 'Danh sách đã thay đổi. Hãy thử lại.',
    setup: {
      title: 'Điều kiện tiên quyết của tính năng',
      checking: 'Đang kiểm tra cấu hình hiện tại…',
      checkAgain: 'Kiểm tra lại',
      ready: 'Các điều kiện đã kiểm tra đều sẵn sàng.',
      missing: 'Hãy xem lại các mục cấu hình bên dưới.',
      manageMembers: 'Quản lý thành viên',
      manageMembersFor: 'Quản lý thành viên của {{role}}',
      unavailable: 'Hiện không thể kiểm tra. Hãy thử lại.',
      signIn:
        'Phiên của bạn đã hết hạn. Hãy đăng nhập lại để kiểm tra cấu hình.',
      forbidden:
        'Bạn không có quyền kiểm tra cấu hình này. Hãy liên hệ quản trị viên.',
      invalid:
        'Không thể xác minh điều kiện này. Hãy nhờ người duy trì ứng dụng kiểm tra cấu hình.',
    },
    permissionManagement: 'Quản lý quyền',
    defaultAccess: {
      kindBusiness: 'thao tác nghiệp vụ',
      kindTable: 'bảng dữ liệu',
      kindLabel: '{{title}} ({{kind}})',
      noResourcesShort: 'Không có đối tượng nào để cấu hình',
      scopeInvalid:
        'Chọn một phạm vi dữ liệu hợp lệ hoặc hoàn tất các điều kiện lọc của nó.',
      deleteChanged:
        'Quy tắc này đã thay đổi hoặc bị gỡ bỏ. Danh sách đã được làm mới; hãy xem lại trước khi xóa.',
      filterDescription:
        'Áp dụng điều kiện vào bản nháp quy tắc này, rồi lưu quy tắc để chúng có hiệu lực.',
      fieldLabels: {
        name: 'Tên',
        id: 'ID',
      },
      delete: 'Xóa',
      title: 'Phạm vi dữ liệu mặc định',
      description:
        'Bổ sung quyền truy cập dữ liệu cho người dùng có quyền thao tác, kết hợp với phạm vi do vai trò cấp và tuân theo các quy tắc hạn chế.',
      manage: 'Quản lý phạm vi dữ liệu mặc định',
      new: 'Phạm vi mặc định mới',
      edit: 'Chi tiết phạm vi mặc định',
      resource: 'Đối tượng nghiệp vụ',
      chooseResource: 'Chọn một đối tượng nghiệp vụ',
      action: 'Thao tác',
      scope: 'Phạm vi dữ liệu',
      scopes: 'Thao tác và phạm vi dữ liệu',
      none: 'Không có phạm vi mặc định',
      all: 'Tất cả bản ghi',
      custom: 'Bộ lọc tùy chỉnh',
      records: 'Bản ghi đã chọn ({{count}})',
      retained: 'Giữ cấu hình hiện có',
      search: 'Tìm đối tượng nghiệp vụ hoặc mã',
      noResources:
        'Mọi đối tượng nghiệp vụ hiện có đều đã có quy tắc mặc định, hoặc chưa có đối tượng nào để cấu hình.',
      unsupported:
        'Quy tắc này có cấu hình không có trong danh mục plugin hiện tại. Cấu hình được giữ nguyên và chỉ hiển thị để xem.',
      changed:
        'Quy tắc này đã thay đổi hoặc bị gỡ bỏ trong lúc bạn chỉnh sửa. Hãy tải lại trước khi lưu. Bản nháp của bạn chưa được lưu.',
      duplicate:
        'Mã hoặc đối tượng nghiệp vụ này đã có quy tắc mặc định. Hãy dùng mã khác hoặc sửa quy tắc hiện có.',
      invalid:
        'Cấu hình không được chấp nhận. Hãy kiểm tra đối tượng nghiệp vụ, thao tác và phạm vi dữ liệu.',
      keyRequired: 'Nhập một mã khác options, subjects hoặc records.',
      resourceRequired: 'Chọn một đối tượng nghiệp vụ.',
      reload: 'Tải lại quy tắc',
      saved: 'Đã lưu phạm vi mặc định “{{name}}”',
      deleted: 'Đã xóa phạm vi mặc định “{{name}}”',
      deleteTitle: 'Xóa phạm vi mặc định “{{name}}”?',
      deleteHint:
        'Thao tác này gỡ bỏ quyền truy cập cơ bản do quy tắc này cung cấp. Quyền do vai trò cấp và các quy tắc khác vẫn được giữ. Không thể hoàn tác.',
      back: 'Quay lại phạm vi mặc định',
      open: 'Xem / sửa',
    },
    scopeHintFor: 'Về phạm vi dữ liệu của {{name}}',
    scopeExplanation:
      'Mỗi phạm vi áp dụng cho dữ liệu tương ứng. Thao tác cũng phải vượt qua các bước kiểm tra quyền của nó.',
    noAdditionalScopeHint:
      'Vai trò này không thêm bản ghi nào. Quyền truy cập thực tế còn phụ thuộc vào các vai trò khác và các quy tắc mặc định, chia sẻ và hạn chế.',
    systemToolsHint:
      'Quản lý cấu hình hệ thống và công cụ. Hãy xem lại các khả năng mà mỗi thao tác bao gồm trước khi cấp quyền.',
    userAccountsHint:
      'Quản lý thông tin người dùng, bảo mật tài khoản và việc gán vai trò. Hãy xem xét riêng từng quyền.',
    businessOperationsHint:
      'Chọn các thao tác mà vai trò này được thực hiện và dữ liệu mà mỗi thao tác được dùng.',
    roleAssignment: 'Gán vai trò',
    accountSecurity: 'Bảo mật tài khoản',
    userInformation: 'Thông tin người dùng',
    unnamedPage: 'Trang chưa đặt tên ({{path}})',
    revokeRoles: 'Thu hồi vai trò',
    keyConflict: 'Mã vai trò này đã được sử dụng.',
    userPermissions: 'Người dùng và tài khoản',
    readUsers: 'Xem người dùng',
    createUsers: 'Tạo người dùng',
    updateUsers: 'Sửa người dùng',
    inviteUsers: 'Mời người dùng',
    deleteUsers: 'Xóa người dùng',
    resetUserPassword: 'Đặt lại mật khẩu',
    assignRole: 'Gán vai trò',
    actionSaved: 'Đã cập nhật quyền truy cập của "{{name}}"',
    identityConflict: 'Email hoặc tên người dùng này đã được sử dụng.',
    signInAgain: 'Đăng nhập lại',
    reload: 'Tải lại vai trò',
    title: 'Cài đặt hệ thống',
    back: 'Quay lại',
    navigation: 'Điều hướng cài đặt',
    personal: {
      title: 'Cài đặt cá nhân',
      navigation: 'Điều hướng cài đặt cá nhân',
      empty: 'Chưa có cài đặt cá nhân nào.',
      appearance: {
        title: 'Tùy chọn',
        description:
          'Giống các lựa chọn Ngôn ngữ và Giao diện trong menu tài khoản; chỉ áp dụng cho bạn trên trình duyệt này.',
      },
    },
    home: {
      empty: 'Chưa có cài đặt nào dành cho bạn.',
    },
    permissionManagementDescription:
      'Đặt những gì mỗi vai trò có thể mở, thực hiện và dữ liệu có thể xem.',
    users: 'Người dùng',
    roles: 'Vai trò và quyền',
    rolesDescription:
      'Xác định những gì mỗi vai trò được truy cập và thực hiện.',
    roleSearch: 'Tìm tên vai trò',
    newUser: 'Người dùng mới',
    editUserFor: 'Sửa {{name}}',
    newRole: 'Vai trò mới',
    editRole: 'Sửa vai trò',
    name: 'Tên',
    username: 'Tên người dùng',
    email: 'Email',
    password: 'Mật khẩu ban đầu',
    roleType: 'Loại vai trò',
    roleName: 'Tên vai trò',
    key: 'Mã',
    status: 'Trạng thái',
    actions: 'Thao tác',
    actionsFor: 'Thao tác cho {{name}}',
    all: 'Tất cả trạng thái',
    enabled: 'Đã bật',
    disabled: 'Đã tắt',
    clear: 'Xóa bộ lọc',
    noResults: 'Không có kết quả phù hợp',
    clearHint: 'Hãy thử tìm kiếm khác hoặc xóa bộ lọc.',
    noUsers: 'Chưa có người dùng',
    noRoles: 'Chưa có vai trò',
    create: 'Tạo',
    edit: 'Sửa',
    save: 'Lưu',
    cancel: 'Hủy',
    saving: 'Đang lưu…',
    confirm: 'Xác nhận',
    enable: 'Bật',
    disable: 'Tắt',
    revokeSessions: 'Thu hồi phiên',
    created: 'Đã tạo người dùng "{{name}}"',
    saved: 'Đã lưu "{{name}}"',
    rolesSaved: 'Đã cập nhật vai trò của "{{name}}"',
    required: 'Nhập giá trị cho trường này',
    protected: 'Được bảo vệ',
    custom: 'Tùy chỉnh',
    protectedHint:
      'Vai trò này được bảo vệ. Chỉ có thể thực hiện những thay đổi được cho phép rõ ràng.',
    unsaved: 'Có thay đổi chưa lưu',
    discardTitle: 'Hủy các thay đổi?',
    discardHint: 'Các thay đổi chưa lưu của bạn sẽ bị mất.',
    failed: 'Không thể hoàn tất yêu cầu. Hãy thử lại.',
    invalidRequest:
      'Một số giá trị không hợp lệ. Hãy kiểm tra dữ liệu nhập hoặc bộ lọc rồi thử lại.',
    retry: 'Thử lại',
    loading: 'Đang tải',
    denied: 'Bạn không có quyền truy cập. Hãy liên hệ quản trị viên.',
    missing: 'Bản ghi này không tồn tại hoặc đã bị xóa.',
    conflict:
      'Yêu cầu xung đột với dữ liệu hiện tại. Hãy xem bản ghi mới nhất trước khi thử lại.',
    sessionEnded: 'Phiên của bạn đã kết thúc. Hãy đăng nhập lại.',
    previous: 'Trước',
    next: 'Tiếp',
    total_one: '{{count}} người dùng',
    total_other: '{{count}} người dùng',
    access: 'Quyền truy cập',
    expandPermissionGroup: 'Mở rộng {{name}}',
    collapsePermissionGroup: 'Thu gọn {{name}}',
    pagesOutsideNavigation: 'Trang ngoài thanh điều hướng',
    configurationPermissions: 'Quyền cấu hình',
    configurationPermissionsHint:
      'Kiểm soát quyền truy cập và thao tác với thiết lập hệ thống, quản lý người dùng và cấu hình nghiệp vụ. Chỉ hiển thị các tính năng thực có của ứng dụng.',
    permissionSearch: 'Tìm danh mục, nhóm hoặc quyền',
    permissionAll: 'Tất cả',
    permissionGranted: 'Đã cấp',
    permissionUngranted: 'Chưa cấp',
    permissionStatus: 'Trạng thái cấp quyền',
    permissionClearSearch: 'Xóa tìm kiếm',
    permissionCollapseAll: 'Thu gọn tất cả',
    permissionExpandAll: 'Mở rộng tất cả',
    enabledOnly: 'Chỉ mục đã bật',
    noPermissions: 'Không có quyền nào để cấu hình',
    permissionEmptyHint:
      'Hãy nhờ nhà phát triển ứng dụng mở các quyền mà vai trò này có thể cấu hình.',
    permissionReadOnlyHint: 'Các quyền này chỉ đọc.',
    permissionManagedHint: 'Quyền này do ứng dụng quản lý.',
    permissionSaveHint: 'Thay đổi quyền có hiệu lực sau khi lưu.',
    permissionCategories: 'Danh mục quyền',
    selectAllPermissions: 'Tất cả',
    dataRanges: 'Phạm vi dữ liệu ({{count}})',
    selectVisiblePermissions: 'Chọn các quyền đang hiển thị trong {{name}}',
    permissionSummary: 'Đã bật {{enabled}}/{{total}}',
    preservedRecordScope: 'Giữ cấu hình hiện có',
    noRecordScope: 'Dùng quy tắc mặc định',
    permissionFilter: {
      limit: 'Tối đa 20 điều kiện',
      configure: 'Điều kiện',
      title: 'Cấu hình bộ lọc bản ghi',
      description:
        'Áp dụng điều kiện vào bản nháp vai trò, rồi lưu vai trò để chúng có hiệu lực.',
      all: 'Khớp tất cả điều kiện',
      any: 'Khớp bất kỳ điều kiện nào',
      field: 'Trường',
      operator: 'Toán tử',
      valueType: 'Kiểu giá trị',
      value: 'Giá trị',
      text: 'Văn bản',
      number: 'Số',
      boolean: 'Đúng/Sai',
      true: 'Có',
      false: 'Không',
      add: 'Thêm điều kiện',
      remove: 'Gỡ',
      cancel: 'Hủy',
      apply: 'Áp dụng',
      invalid:
        'Chọn các trường hợp lệ và điền đầy đủ giá trị. Cần ít nhất một điều kiện.',
      advanced:
        'Bộ lọc hiện có này dùng điều kiện nâng cao. Nó sẽ được giữ nguyên trừ khi bạn chủ động cấu hình lại.',
      reconfigure: 'Cấu hình lại',
      operators: {
        $eq: 'Bằng',
        $ne: 'Không bằng',
        $includes: 'Chứa',
        $gt: 'Lớn hơn',
        $gte: 'Tối thiểu',
        $lt: 'Nhỏ hơn',
        $lte: 'Tối đa',
        $empty: 'Trống',
        $notEmpty: 'Không trống',
      },
    },
    copyOfRole: '{{name}} (bản sao)',
    selectRole: 'Chọn vai trò',
    duplicateRole: 'Nhân bản thành vai trò mới',
    discardChanges: 'Hủy các thay đổi',
    unrestrictedRole: 'Tất cả quyền',
    openPage: 'Mở trang',
    escalation: {
      roles:
        'Bất kỳ ai có thể tạo hoặc sửa vai trò đều có thể cấp bất kỳ quyền nào cho bất kỳ vai trò nào, kể cả vai trò của chính họ. Máy chủ không giới hạn họ trong các quyền họ đang có, vì vậy chỉ cấp quyền này cho quản trị viên đáng tin cậy.',
      users:
        'Gán vai trò sẽ trao cho người dùng mọi thứ mà các vai trò đó cho phép, kể cả vai trò quản trị viên. Chỉ cấp quyền này cho quản trị viên đáng tin cậy.',
    },
    permissionEditor: {
      menusTab: 'Truy cập trang',
      objectsTab: 'Thao tác',
      settingsTab: 'Cài đặt hệ thống',
      tabCount: '{{count}} / {{total}}',
      noMenus: 'Không có trang',
      emptyPage:
        '“{{menu}}” đã mở cho vai trò này, nhưng vai trò này chưa thể xem {{object}}, nên trang sẽ trống.',
      openView: 'Bật “{{action}}”',
      opensWith: 'Hiển thị cùng “{{action}}”',
      attention_one: '{{count}} trang cần chú ý',
      attention_other: '{{count}} trang cần chú ý',
      objects: 'Thao tác',
      search: 'Tìm đối tượng hoặc thao tác',
      clearSearch: 'Xóa tìm kiếm',
      noResults: 'Không có đối tượng hoặc thao tác phù hợp',
      empty:
        'Ứng dụng này chưa khai báo thao tác nào. Các thao tác như “Xem khách hàng” được khai báo khi xây dựng một tính năng nghiệp vụ, sau đó hiển thị ở đây để bật cùng phạm vi dữ liệu.',
      objectEnabled: 'Đã bật {{enabled}}/{{total}}',
      objectOff: 'Tắt',
      enableAll: 'Bật tất cả',
      viewOnly: 'Chỉ xem',
      disableAll: 'Tắt tất cả',
      sameAsView: 'Giống quyền xem ({{scope}})',
      sameAsObjectView: 'Giống quyền xem {{object}} ({{scope}})',
      needsView: 'Cần quyền xem {{object}}',
      scopeFor: 'Phạm vi dữ liệu của {{action}}',
      scopeForSlot: '{{action}}: {{scope}}',
      managed: 'Do ứng dụng quản lý',
      unrestrictedTitle: 'Tất cả quyền (không giới hạn)',
      unrestrictedDescription:
        'Vai trò này mở mọi trang và thực hiện mọi thao tác trên tất cả dữ liệu, kể cả các trang và thao tác được thêm sau này. Không có gì cần thiết lập.',
      confirmDisable_one:
        'Tắt {{actions}} cũng sẽ tắt {{dependents}} phụ thuộc vào nó.',
      confirmDisable_other:
        'Tắt {{actions}} cũng sẽ tắt {{dependents}} phụ thuộc vào nó.',
      confirm: 'Tắt',
      dismiss: 'Đã hiểu',
      noticeScopeReset_one:
        '{{actions}} lại theo phạm vi của quyền xem ({{view}}).',
      noticeScopeReset_other:
        '{{actions}} lại theo phạm vi của quyền xem ({{view}}).',
      noticeAutoEnabled: 'Đã bật thêm {{actions}} mà thao tác này cần.',
      noticeStaysOff: '{{action}} vẫn tắt.',
      noticeTurnOnFirst_one:
        'Cần có {{actions}}, nhưng mục này không bao giờ được bật tự động. Hãy bật trước.',
      noticeTurnOnFirst_other:
        'Cần có {{actions}}, nhưng các mục này không bao giờ được bật tự động. Hãy bật trước.',
      noticeManagedRequirement_one:
        'Cần có {{actions}}, nhưng mục này do ứng dụng quản lý nên không thể bật ở đây.',
      noticeManagedRequirement_other:
        'Cần có {{actions}}, nhưng các mục này do ứng dụng quản lý nên không thể bật ở đây.',
      noticeManagedDependent_one:
        'Không tắt gì cả: {{actions}} do ứng dụng quản lý và cần đến nó.',
      noticeManagedDependent_other:
        'Không tắt gì cả: {{actions}} do ứng dụng quản lý và cần đến nó.',
    },
    recordScope: 'Phạm vi bản ghi',
    levelFor: 'Phạm vi của {{name}}',
  },
  'auth.preparingSession': 'Đang chuẩn bị phiên của bạn…',
  'auth.connectionFailed': 'Không thể kết nối',
  'auth.connectionFailedDescription':
    'Không thể chuẩn bị kết nối thời gian thực. Hãy thử lại để vào ứng dụng hoặc đăng xuất.',
  'auth.passwordResetSuccess':
    'Mật khẩu của bạn đã được đặt lại. Hãy đăng nhập bằng mật khẩu mới.',
  'auth.requestNewResetLink': 'Yêu cầu liên kết đặt lại mới',
  formFeedback: {
    required: 'Hãy điền trường này.',
    invalidValue: 'Hãy kiểm tra giá trị này.',
    field: 'Giá trị này đã bị từ chối. Hãy kiểm tra và thử lại.',
    invalid: 'Hãy kiểm tra các trường được đánh dấu rồi thử lại.',
    failed: 'Không thể lưu. Nội dung bạn nhập vẫn được giữ lại. Hãy thử lại.',
    network:
      'Không thể kết nối. Hãy kiểm tra kết nối rồi thử lại. Nội dung bạn nhập vẫn được giữ lại.',
    denied:
      'Với quyền truy cập hiện tại, bạn không thể gửi biểu mẫu này. Nội dung bạn nhập vẫn được giữ lại.',
  },
  'deviceApproval.title': 'Cấp quyền cho thiết bị',
  'deviceApproval.description':
    'Một dòng lệnh hoặc thiết bị khác đang yêu cầu đăng nhập bằng tài khoản của bạn. Chỉ chấp thuận nếu chính bạn đã bắt đầu đăng nhập.',
  'deviceApproval.enterCode': 'Nhập mã hiển thị trên thiết bị của bạn.',
  'deviceApproval.codeLabel': 'Mã',
  'deviceApproval.continue': 'Tiếp tục',
  'deviceApproval.checking': 'Đang kiểm tra mã…',
  'deviceApproval.confirm':
    'Kiểm tra xem mã này có khớp với mã hiển thị trên thiết bị của bạn không.',
  'deviceApproval.client': 'Yêu cầu bởi {{client}}',
  'deviceApproval.approve': 'Chấp thuận',
  'deviceApproval.approving': 'Đang chấp thuận…',
  'deviceApproval.deny': 'Từ chối',
  'deviceApproval.denying': 'Đang từ chối…',
  'deviceApproval.approved':
    'Đã chấp thuận thiết bị. Quay lại terminal để tiếp tục; bạn có thể đóng trang này.',
  'deviceApproval.denied':
    'Đã từ chối yêu cầu. Thiết bị chưa được đăng nhập; bạn có thể đóng trang này.',
  'deviceApproval.expired':
    'Mã này đã hết hạn. Hãy bắt đầu đăng nhập lại trên thiết bị của bạn.',
  'deviceApproval.invalid':
    'Mã này không hợp lệ. Hãy đối chiếu với thiết bị của bạn và thử lại.',
  'deviceApproval.notYours': 'Mã này đang được một tài khoản khác chấp thuận.',
  'deviceApproval.error': 'Đã xảy ra lỗi. Hãy thử lại.',
  'deviceApproval.retry': 'Thử lại',
  'deviceApproval.otherCode': 'Nhập mã khác',
  'auth.welcome': 'Chào mừng trở lại',
  'auth.loginDescription':
    'Đăng nhập bằng tên người dùng hoặc email và mật khẩu.',
  'auth.registerTitle': 'Tạo tài khoản',
  'auth.registerDescription': 'Tạo tài khoản để bắt đầu.',
  'auth.registrationAccepted': 'Đã gửi yêu cầu đăng ký',
  'auth.registrationGuidance':
    'Hãy thử đăng nhập bằng tên người dùng và mật khẩu bạn đã gửi. Nếu email này đã có tài khoản, thông tin mới sẽ không có hiệu lực. Hãy đăng nhập bằng tài khoản ban đầu hoặc khôi phục mật khẩu. Làm theo mọi hướng dẫn xác minh của ứng dụng trước khi đăng nhập.',
  'auth.forgotTitle': 'Quên mật khẩu',
  'auth.forgotDescription':
    'Nhập email của bạn, chúng tôi sẽ gửi liên kết đặt lại nếu tài khoản tồn tại.',
  'auth.passwordResetUnavailable':
    'Tính năng tự đặt lại mật khẩu chưa được bật. Hãy liên hệ quản trị viên để đặt lại mật khẩu.',
  'auth.capabilityLoadFailed': 'Không thể kiểm tra tính năng đặt lại mật khẩu.',
  'auth.retry': 'Thử lại',
  'auth.loading': 'Đang tải',
  'auth.resetDescription': 'Chọn mật khẩu mới cho tài khoản của bạn.',
  'auth.resetTitle': 'Đặt lại mật khẩu',
  'auth.identifier': 'Tên người dùng hoặc email',
  'auth.password': 'Mật khẩu',
  'auth.signIn': 'Đăng nhập',
  'auth.signingIn': 'Đang đăng nhập…',
  'auth.hidePassword': 'Ẩn mật khẩu',
  'auth.showPassword': 'Hiện mật khẩu',
  'auth.forgotLink': 'Quên mật khẩu?',
  'auth.noAccount': 'Chưa có tài khoản?',
  'auth.signUp': 'Đăng ký',
  'auth.createAccount': 'Tạo tài khoản',
  'auth.creatingAccount': 'Đang tạo tài khoản…',
  'auth.name': 'Họ tên',
  'auth.username': 'Tên người dùng',
  'auth.email': 'Email',
  'auth.confirmPassword': 'Xác nhận mật khẩu',
  'auth.existingAccount': 'Đã có tài khoản?',
  'auth.passwordMismatch': 'Mật khẩu không khớp.',
  'auth.resetting': 'Đang đặt lại…',
  'auth.newPassword': 'Mật khẩu mới',
  'auth.confirmNewPassword': 'Xác nhận mật khẩu mới',
  'auth.invalidResetLink':
    'Liên kết đặt lại mật khẩu này không hợp lệ hoặc đã hết hạn.',
  'auth.backToSignIn': 'Quay lại đăng nhập',
  'auth.sendResetLink': 'Gửi liên kết đặt lại',
  'auth.sending': 'Đang gửi…',
  'auth.resetSent': 'Nếu tài khoản tồn tại, liên kết đặt lại đã được gửi.',
  'auth.rememberPassword': 'Bạn đã nhớ mật khẩu?',
  'auth.methods': 'Phương thức đăng nhập',
  'auth.or': 'Hoặc tiếp tục với',
  'auth.continueWith': 'Tiếp tục với {provider}',
  'auth.about': 'Giới thiệu ứng dụng',
  'auth.platform': 'Nền tảng ứng dụng AI-native',
  'auth.marketingTitleFirst': 'AI + NocoBase',
  'auth.marketingTitleSecond': 'Xây dựng hệ thống nghiệp vụ đáng tin cậy',
  'auth.marketingDescription':
    'Trao cho AI một framework frontend linh hoạt để định hình từng trải nghiệm, trong khi NocoBase bảo vệ dữ liệu, quyền hạn và quản trị bên dưới.',
  'auth.frontend': 'Frontend AI-native',
  'auth.frontendDescription':
    'Tự do tạo giao diện trên một framework linh hoạt.',
  'auth.foundation': 'Nền tảng NocoBase',
  'auth.foundationDescription':
    'Dữ liệu, kiểm soát truy cập và quản trị đáng tin cậy.',
  'auth.marketingFooter': 'Tự do ở trên. Vững chắc bên dưới.',
  'status.loading': 'Đang tải',
  'status.refreshing': 'Đang làm mới',
  'status.loadingPage': 'Đang tải trang',
  'status.denied': 'Truy cập bị từ chối',
  'status.pageFailed': 'Không thể tải trang',
  'status.retry': 'Thử lại',
  'status.reloadPage': 'Tải lại trang',
  'status.retryFailedDescription':
    'Vẫn không tải được. Tải lại toàn bộ trang có thể giúp ích; các thay đổi chưa lưu trên trang này có thể bị mất.',
  'navigation.brandHome': 'Trang chủ NocoSupport',
  'navigation.brandApps': 'Ứng dụng NocoBase',
  'routeOverlay.close': 'Đóng',
  'routeOverlay.discardTitle': 'Bỏ các thay đổi?',
  'routeOverlay.discardDescription': 'Các thay đổi chưa được lưu và sẽ bị mất.',
  'routeOverlay.keepEditing': 'Tiếp tục chỉnh sửa',
  'routeOverlay.discard': 'Bỏ',
  'status.deniedDescription': 'Bạn không có quyền truy cập {{label}}.',
  'status.routeFailedDescription':
    'Không thể tải route {{label}} từ {{packageName}}.',
  shell: {
    basedOnTemplate: 'Dựa trên mẫu {{name}} v{{version}}',
    brandPartnership: 'AI + <brand>NocoBase</brand>',
    buildReliableSystems: 'Xây dựng hệ thống nghiệp vụ đáng tin cậy',
  },
  home: {
    platform: 'NocoBase · Nền tảng ứng dụng AI-native',
    title: 'Hãy mô tả, agent của bạn sẽ xây dựng',
    description:
      'Ứng dụng này được phát triển bằng cách trò chuyện với coding agent của bạn. Hãy nói nhu cầu nghiệp vụ bằng lời đơn giản, agent sẽ viết các trang, mô hình dữ liệu, API và quy trình nghiệp vụ trong dự án này.',
    steps: {
      describe: {
        title: 'Mô tả nhu cầu',
        description:
          'Cho biết ai sử dụng, lưu trữ dữ liệu gì và điều gì cần xảy ra.',
      },
      build: {
        title: 'Để agent xây dựng',
        description:
          'Agent đọc dự án này cùng các tính năng có sẵn, rồi viết mã.',
      },
      review: {
        title: 'Kiểm tra và tinh chỉnh',
        description:
          'Làm mới trang để dùng thử, rồi yêu cầu thay đổi theo cách tương tự.',
      },
    },
    example: {
      title: 'Thử một yêu cầu như sau',
      text: 'Xây dựng ứng dụng đơn mua hàng.\n\nMỗi đơn có số đơn, mặt hàng, người đề nghị, số tiền và trạng thái phê duyệt. Người đề nghị tạo đơn và chỉ xem đơn của mình; người duyệt xem mọi đơn đang chờ và phê duyệt hoặc từ chối.\nSau khi có quyết định, thông báo cho người đề nghị trong hộp thư đến kèm liên kết đến đơn.',
      hint: 'Dán vào Claude Code, Codex, Cursor hoặc bất kỳ coding agent nào được mở trong dự án này.',
    },
    capabilitiesTitle: 'Tính năng có sẵn',
    capabilitiesDescription:
      'Agent của bạn dùng trực tiếp các tính năng này thay vì xây dựng từ đầu. Mở một mục để lấy prompt bạn có thể chỉnh sửa và sao chép.',
    viewPrompts: 'Xem prompt ({{count}})',
    prompt: {
      label: 'Prompt',
      hint: 'Chỉnh sửa prompt cho phù hợp với doanh nghiệp trước khi sao chép. Thay đổi không được lưu sau khi đóng hộp thoại.',
      copy: 'Sao chép',
      copiedShort: 'Đã sao chép',
      copied: 'Đã sao chép prompt',
      copyFailed: 'Không thể sao chép. Hãy chọn văn bản và sao chép thủ công.',
      reset: 'Khôi phục mặc định',
    },
    capabilities: {
      auth: {
        title: 'Xác thực',
        description:
          'Đăng nhập, đăng ký, đặt lại mật khẩu và đăng nhập một lần (SSO) của công ty.',
        prompts: {
          disableSignUp: {
            label: 'Đóng đăng ký',
            text: 'Ứng dụng này chỉ dành cho nhân viên công ty. Quản trị viên tạo tất cả tài khoản.\nTắt tính năng tự đăng ký và bỏ liên kết đăng ký khỏi trang đăng nhập.\nNhân viên hiện có vẫn phải đăng nhập được bằng tài khoản và mật khẩu của mình.\nGiữ liên kết quên mật khẩu.',
          },
          companySso: {
            label: 'SSO của công ty',
            text: 'Cho phép nhân viên đăng nhập bằng nền tảng định danh của công ty qua OIDC.\n\nGiữ đăng nhập bằng tài khoản và mật khẩu, đồng thời thêm nút Tài khoản công ty.\nNút này mở nền tảng định danh của công ty. Sau khi đăng nhập thành công, quay về trang chủ của ứng dụng.\n\nCho phép lần đăng nhập đầu tiên tạo tài khoản ứng dụng, được nhận diện bằng mã định danh người dùng cố định của nền tảng.\nKhông tự động liên kết tài khoản theo tên hoặc email trùng khớp. Tài khoản mới dùng quyền mặc định của ứng dụng.\n\nLiệt kê các thông tin mà quản trị viên nền tảng định danh phải cung cấp và URL callback họ cần đăng ký.',
          },
          apiKeys: {
            label: 'Khóa API',
            text: 'Thêm mục Khóa tích hợp vào menu người dùng, dùng tính năng khóa API có sẵn của ứng dụng.\nNhân viên chỉ quản lý các khóa do mình tạo, nhập mục đích và thời hạn hiệu lực tính theo ngày.\nChỉ hiển thị toàn bộ khóa một lần sau khi tạo, kèm lời nhắc sao chép và lưu lại ngay.\nLiệt kê tên, một đoạn nhận dạng, trạng thái, ngày hết hạn và lần dùng gần nhất của mỗi khóa, và cho phép thu hồi sau khi xác nhận.\nKhông bao giờ hiển thị toàn bộ khóa trong danh sách, nhật ký hay chi tiết.',
          },
        },
      },
      dataSources: {
        title: 'Nguồn dữ liệu',
        description:
          'Chọn cơ sở dữ liệu của ứng dụng và dùng dữ liệu nghiệp vụ từ các cơ sở dữ liệu bên ngoài hiện có.',
        prompts: {
          postgres: {
            label: 'Đổi cơ sở dữ liệu',
            text: 'Chuyển cơ sở dữ liệu của ứng dụng từ SQLite sang PostgreSQL.\nĐọc thông tin kết nối từ cấu hình chạy của máy chủ, không phải từ mã nguồn.\nGiải thích cần cài driver cơ sở dữ liệu nào và cần điền những thiết lập nào, đồng thời nhắc tôi rằng dữ liệu hiện có không được tự động di chuyển.',
          },
          externalDatabase: {
            label: 'Cơ sở dữ liệu ngoài',
            text: 'Kết nối cơ sở dữ liệu tài chính hiện có của công ty làm nguồn dữ liệu bên ngoài chỉ đọc; không sửa đổi các bảng của nó.\nĐối chiếu bản ghi theo mã nhà cung cấp và thêm mục Thanh toán vào chi tiết nhà cung cấp, hiển thị chu kỳ thanh toán, hạn mức tín dụng và trạng thái thanh toán, có ghi rõ nguồn.\nTiếp tục đọc thông tin liên hệ của nhà cung cấp từ cơ sở dữ liệu của ứng dụng, và đọc dữ liệu thanh toán trực tiếp từ cơ sở dữ liệu bên ngoài mà không nhập vào.\nĐọc thông tin xác thực kết nối từ cấu hình chạy của máy chủ.',
          },
        },
      },
      authorization: {
        title: 'Phân quyền',
        description:
          'Kiểm soát ai được mở trang nào, thực hiện thao tác nào và xem bản ghi nào.',
        prompts: {
          jobs: {
            label: 'Vị trí công việc',
            text: 'Tạo các vị trí Người đề nghị mua hàng và Người duyệt đơn cho ứng dụng.\nNgười đề nghị mua hàng được vào trang đơn hàng và xem các đơn do mình đề nghị.\nNgười duyệt đơn được vào trang đơn hàng, xem đơn và phê duyệt hoặc từ chối các đơn đang chờ.\nChỉ quản trị viên ứng dụng được thay đổi quyền và phân công.\nDùng tính năng phân quyền có sẵn của ứng dụng để quản trị viên có thể điều chỉnh quyền và phân công người sau này.',
          },
          dataScopes: {
            label: 'Phạm vi dữ liệu',
            text: 'Chỉ cho người đề nghị mua hàng xem đơn của chính mình, dùng trường người đề nghị của đơn để xác định quyền sở hữu.\nNgười duyệt đơn được xem mọi đơn và xử lý các phê duyệt đang chờ.\nQuản trị viên có thể điều chỉnh phạm vi xem đơn của từng vị trí trong bộ quyền của vị trí đó.',
          },
          restrictions: {
            label: 'Giới hạn',
            text: 'Bob tạm thời hỗ trợ duyệt đơn mua hàng và chỉ được xem các đơn từ 2.000 trở xuống.\nThêm giới hạn số tiền vào thao tác Xem đơn của anh ấy, giữ nguyên vị trí và phạm vi dữ liệu hiện có.\nÁp dụng giới hạn cho đơn của chính anh ấy và các đơn được chia sẻ với anh ấy.\nQuản trị viên có thể đổi số tiền hoặc gỡ quy tắc; trước khi gỡ, hãy giải thích rằng phạm vi anh ấy xem được có thể rộng hơn.',
          },
        },
      },
      workflow: {
        title: 'Quy trình',
        description:
          'Đưa bản ghi nghiệp vụ qua các giai đoạn, có chờ đợi, hết thời gian, thử lại và lịch sử ai đã làm gì.',
        prompts: {
          stages: {
            label: 'Giai đoạn',
            text: 'Thêm quy trình cho đơn mua hàng: Chờ phê duyệt → Chờ mua → Đã nhận hàng → Hoàn tất.\nNgười duyệt phê duyệt hoặc từ chối; từ chối phải có lý do và trả đơn về cho người đề nghị để sửa và gửi lại.\nSau khi người mua hàng đặt mua, đơn ở trạng thái chờ mua; xác nhận giao hàng kèm biên nhận có chữ ký sẽ chuyển đơn sang Đã nhận hàng, và xác nhận của người đề nghị sẽ hoàn tất đơn.\nChi tiết đơn chỉ hiển thị các thao tác của giai đoạn hiện tại, và chỉnh sửa thông thường không thể thay đổi giai đoạn.\nKiểm tra giai đoạn và thông tin bắt buộc trên máy chủ, và không bao giờ ghi đè kết quả người khác đã gửi.',
          },
          backgroundExport: {
            label: 'Xuất dữ liệu nền',
            text: 'Thêm trang báo cáo đơn hàng để xuất các đơn hiện có ra CSV.\nSau khi gửi, yêu cầu xuất chờ được xử lý, được tạo ở chế độ nền và hoàn tất kèm liên kết tải xuống.\nHiển thị giai đoạn hiện tại, tên tệp, số đơn đã xuất, cùng bản ghi gửi và bản ghi xử lý của hệ thống.\nThử lại việc tạo bị lỗi theo quy tắc, và giữ lỗi cuối cùng để người phụ trách xử lý; chạy lại không được tạo trùng tệp báo cáo.\nGiữ tiến độ và kết quả hiển thị sau khi làm mới trang, và chỉ cho phép người được cấp quyền xuất đơn.',
          },
          history: {
            label: 'Lịch sử',
            text: 'Hiển thị giai đoạn hiện tại và lịch sử xử lý trong chi tiết đơn.\nMỗi mục cho biết ai đã thực hiện, khi nào, thao tác gì, giai đoạn trước và sau, cùng lý do từ chối hoặc biên nhận có chữ ký nếu có.\nĐánh dấu các thao tác tự động là do hệ thống thực hiện.\nGiữ tiến độ và lịch sử sau khi làm mới trang, để có thể xem lại toàn bộ quy trình khi đã hoàn tất.',
          },
        },
      },
      scheduler: {
        title: 'Tác vụ định kỳ',
        description:
          'Chạy công việc nghiệp vụ vào thời điểm định sẵn, xem lần chạy kế tiếp và kết quả.',
        prompts: {
          reminder: {
            label: 'Nhắc nhở hằng ngày',
            text: 'Thêm lời nhắc Đơn đang chờ vào ứng dụng đơn hàng hiện có.\n\nLúc 09:00 giờ Bắc Kinh mỗi ngày làm việc, tìm các đơn đang chờ phê duyệt, nhóm theo người duyệt và gửi cho mỗi người duyệt một thông báo trong ứng dụng.\nNêu số đơn đang chờ và liên kết đến danh sách đơn đang chờ. Không gửi gì khi không có đơn đang chờ.\nQuản trị viên có thể xem lịch chạy và bản ghi thực thi, cũng như tạm dừng hoặc tiếp tục lời nhắc.',
          },
          weeklyReport: {
            label: 'Báo cáo tuần',
            text: 'Lúc 08:00 giờ Bắc Kinh mỗi thứ Hai, tạo bản tổng hợp doanh số tuần trước và thông báo cho quản lý bán hàng.\nBao gồm doanh thu bán hàng, số đơn và tổng theo khu vực. Quản trị viên có thể xem tác vụ và bản ghi thực thi.',
          },
        },
      },
      notification: {
        title: 'Thông báo',
        description:
          'Gửi tin nhắn trong ứng dụng, email hoặc tin nhắn bot nhóm khi có sự kiện xảy ra.',
        prompts: {
          inApp: {
            label: 'Tin nhắn trong ứng dụng',
            text: 'Thêm phê duyệt đơn hàng vào ứng dụng hiện tại và thông báo kết quả cho người đề nghị qua tin nhắn trong ứng dụng.\n\nĐơn hàng gồm số đơn, tên, người đề nghị, số tiền và trạng thái phê duyệt.\nNgười đề nghị có thể xem đơn của mình. Người duyệt có thể xem các đơn đang chờ và phê duyệt hoặc từ chối. Dùng lại tính năng đơn hàng và phê duyệt hiện có nếu có.\n\nSau khi phê duyệt hoặc từ chối, chỉ gửi một tin nhắn trong ứng dụng cho người đề nghị của đơn.\nTiêu đề cho biết đơn được phê duyệt hay bị từ chối. Nội dung gồm số đơn, tên đơn và kết quả phê duyệt.\nNhấp vào tin nhắn sẽ mở chi tiết đơn tương ứng.\nKhông gửi khi phê duyệt còn đang chờ. Chỉ thông báo một lần cho cùng một kết quả phê duyệt.\nLỗi gửi thông báo không ảnh hưởng đến kết quả phê duyệt đã lưu.',
          },
          email: {
            label: 'Email',
            text: 'Thêm email vào các thông báo phê duyệt đơn hàng hiện có, dùng kênh email đã cấu hình của ứng dụng.\n\nSau khi đơn được phê duyệt hoặc bị từ chối, gửi kết quả đến email tài khoản của người đề nghị.\nĐưa số đơn vào tiêu đề, tên đơn và kết quả vào nội dung.\nGiữ các tin nhắn trong ứng dụng hiện có. Nếu người đề nghị không có địa chỉ email, chỉ gửi tin nhắn trong ứng dụng.\nLỗi gửi email không được ảnh hưởng đến kết quả phê duyệt hay tin nhắn trong ứng dụng.',
          },
        },
      },
      mail: {
        title: 'Email',
        description:
          'Kết nối hộp thư cá nhân, rồi đọc, trả lời và gửi email công việc.',
        prompts: {
          providers: {
            label: 'Nhà cung cấp email',
            text: 'Cấu hình mailbox.org cho ứng dụng trong mail.providers của cấu hình máy chủ:\n- Máy chủ nhận thư IMAP: imap.mailbox.org, cổng 993, SSL/TLS.\n- Máy chủ gửi thư SMTP: smtp.mailbox.org, cổng 465, SSL/TLS.\nNgười dùng tự nhập địa chỉ email, tên người dùng và mật khẩu của mình trên trang tài khoản hộp thư và chọn ngày bắt đầu đồng bộ lần đầu; không bao giờ ghi mật khẩu hộp thư vào cấu hình hay mã nguồn.',
          },
          mailCenter: {
            label: 'Trung tâm email',
            text: 'Email được tích hợp sẵn trong ứng dụng này; hãy dùng lại thay vì xây dựng lại hay cài thêm plugin khác.\nThêm các trang Trung tâm email và Tài khoản hộp thư vào thanh điều hướng, dùng trang làm việc email và trang tài khoản hộp thư mà tính năng email cung cấp.\nNgười dùng có thể kết nối hộp thư của mình, đồng bộ thư đến, đọc thư và tệp đính kèm, và trả lời, giữ nguyên tiêu đề gốc và ngữ cảnh cuộc hội thoại, gửi thư trả lời đến người gửi ban đầu.\nMỗi người dùng làm việc với các hộp thư đã kết nối của riêng mình.',
          },
          correspondence: {
            label: 'Email khách hàng',
            text: 'Thêm mục thư từ vào chi tiết khách hàng, dùng lại các thành phần đọc và soạn email có sẵn của ứng dụng.\nHiển thị các thư có người gửi hoặc người nhận trùng với địa chỉ email liên hệ của khách hàng hiện tại. Nhân viên bán hàng có thể đọc thư, xem tệp đính kèm và trả lời bằng hộp thư đã kết nối của mình.',
          },
        },
      },
      file: {
        title: 'Tệp',
        description:
          'Tải tệp lên, đính kèm vào bản ghi, xem trước hoặc tải xuống.',
        prompts: {
          attachments: {
            label: 'Tệp đính kèm',
            text: 'Thêm tệp đính kèm mua hàng vào ứng dụng quản lý đơn hàng hiện có của tôi.\n\nThêm khu vực tệp đính kèm vào chi tiết đơn. Mỗi đơn có thể có nhiều tệp, gồm PDF, hình ảnh và DOCX.\nHiển thị tên tệp và kích thước, kèm các thao tác xem trước, tải xuống và gỡ tệp đính kèm.\nSau khi tải lên, cho phép người dùng lưu tệp đính kèm vào đơn hiện tại. Giữ chúng khi mở lại đơn.\nBất kỳ ai có quyền truy cập đơn đều có thể xem và tải xuống tệp đính kèm của đơn. Người đề nghị và người duyệt có thể thêm hoặc gỡ tệp đính kèm.\nGỡ tệp đính kèm chỉ hủy liên kết tệp với đơn hiện tại; vẫn giữ lại tệp.',
          },
          avatar: {
            label: 'Ảnh đại diện',
            text: 'Thêm ảnh đại diện cho mỗi nhân viên, mỗi nhân viên một ảnh.\nHỗ trợ tải lên và thay ảnh đại diện, và hiển thị ảnh trong danh sách và chi tiết nhân viên.\nDùng ảnh đại diện mới sau khi thay và giữ ảnh hiển thị sau khi làm mới trang.',
          },
        },
      },
      i18n: {
        title: 'Ngôn ngữ',
        description:
          'Chuyển ngôn ngữ giao diện, thêm ngôn ngữ và đặt ngôn ngữ mặc định.',
        prompts: {
          addLanguage: {
            label: 'Thêm ngôn ngữ',
            text: 'Thêm tiếng Tây Ban Nha vào ứng dụng của tôi. Dịch giao diện và thông báo của máy chủ, và thêm tiếng Tây Ban Nha vào menu ngôn ngữ.',
          },
          defaultLanguage: {
            label: 'Ngôn ngữ mặc định',
            text: 'Đặt tiếng Trung giản thể làm ngôn ngữ mặc định của ứng dụng cho những người chưa chọn ngôn ngữ. Giữ tiếng Anh trong menu ngôn ngữ.',
          },
        },
      },
      theme: {
        title: 'Giao diện',
        description:
          'Điều chỉnh màu sắc, phông chữ và mật độ, và chuyển giữa chế độ sáng và tối.',
        prompts: {
          changeTheme: {
            label: 'Đổi giao diện',
            text: 'Cập nhật giao diện Gọn: dùng màu xanh dương làm màu chính và tăng nhẹ độ bo góc. Giữ nguyên phông chữ, cỡ chữ và khoảng cách gọn hiện tại.',
          },
          newTheme: {
            label: 'Giao diện mới',
            text: 'Tạo giao diện Rừng xanh với màu xanh lá làm màu chính, nền dịu, góc bo vừa phải và đổ bóng nhẹ.',
          },
        },
      },
    },
  },
  appearance: {
    title: 'Hiển thị',
    mode: 'Chế độ màu',
    preset: 'Giao diện',
    light: 'Sáng',
    dark: 'Tối',
    system: 'Theo hệ thống',
    themes: {
      default: 'Rộng rãi',
      compact: 'Gọn',
    },
  },
  app: {
    title: 'NocoSupport',
  },
  actions: {
    close: 'Đóng',
    save: 'Lưu',
    cancel: 'Hủy',
    confirm: 'Xác nhận',
    language: 'Ngôn ngữ',
  },
  notices: {
    serverLocaleFallback:
      'Máy chủ không hỗ trợ ngôn ngữ này, nên thông báo của máy chủ sẽ dùng tiếng Anh.',
    languageChangeFailed:
      'Không thể hoàn tất việc đổi ngôn ngữ. Vui lòng thử lại.',
  },
  account: {
    signOutFailed: 'Không thể đăng xuất. Vui lòng thử lại.',
    openMenu: 'Mở menu tài khoản',
    fallback: 'Tài khoản',
    signOut: 'Đăng xuất',
    signingOut: 'Đang đăng xuất…',
  },
  navigation: {
    resources: 'Tài nguyên',
    home: 'Tổng quan',
    open: 'Mở thanh điều hướng',
    close: 'Đóng thanh điều hướng',
    expand: 'Mở rộng thanh điều hướng',
    collapse: 'Thu gọn thanh điều hướng',
    toggle: 'Mở rộng hoặc thu gọn thanh điều hướng',
    label: 'Điều hướng ứng dụng',
    description: 'Đi đến một trang của ứng dụng này.',
    breadcrumb: 'Đường dẫn',
    breadcrumbMore: 'Hiện các cấp ở giữa',
    moreActions: 'Thao tác khác',
    back: 'Quay lại',
    backTo: 'Quay lại {{label}}',
  },
  dataTable: {
    noResults: 'Không có kết quả.',
    sortAscending: 'Tăng dần',
    sortDescending: 'Giảm dần',
    sort: 'Sắp xếp',
    sortBy: 'Sắp xếp theo',
    filters: 'Bộ lọc',
    filtersApplied: 'Bộ lọc · {{count}}',
    selectPage: 'Chọn tất cả trên trang này',
    hideColumn: 'Ẩn',
    view: 'Hiển thị',
    toggleColumns: 'Ẩn/hiện cột',
    selectedCount: 'Đã chọn {{selected}} trên {{total}} hàng.',
    rowsPerPage: 'Số hàng mỗi trang',
    pageOf: 'Trang {{page}} / {{pageCount}}',
    firstPage: 'Đến trang đầu',
    previousPage: 'Đến trang trước',
    nextPage: 'Đến trang sau',
    lastPage: 'Đến trang cuối',
    filter: 'Lọc',
    conditionField: 'Trường',
    conditionOp: 'Điều kiện',
    conditionValue: 'Giá trị',
    addCondition: 'Thêm bộ lọc',
    removeCondition: 'Xóa {{condition}}',
    ops: {
      eq: 'là',
      ne: 'không là',
      contains: 'chứa',
      gte: 'ít nhất',
      lte: 'nhiều nhất',
      empty: 'trống',
      notEmpty: 'không trống',
    },
    resizeColumn: 'Kéo để đổi độ rộng; nhấp đúp để vừa nội dung',
  },
  datePicker: {
    placeholder: 'Chọn ngày',
    rangePlaceholder: 'Chọn khoảng ngày',
    clear: 'Xóa',
  },
};

export default system;
