import type { SystemResource } from '../system/en-US.js';

/**
 * The template's copy (`../system/en-US.ts`: the shell, the sign-in pages, shared components, the Settings pages and the
 * Database Explorer) in vi-VN. The template does not ship this language, so this file is the application's own and a
 * template upgrade leaves it alone; one that adds keys to the English fails the type check here until they are
 * translated. Taken from NocoCRM's translation of the same template copy.
 */
const system: SystemResource = {
  databaseExplorer: {
    title: 'Trình duyệt cơ sở dữ liệu',
    description:
      'Xem kết nối cơ sở dữ liệu, cấu trúc bảng, chỉ mục và ràng buộc (chỉ đọc).',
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
    tablesMatched_one: '{{count}} bảng khớp trên {{total}}',
    tablesMatched_other: '{{count}} bảng khớp trên {{total}}',
    loadingTables_one: 'Đang tải bảng… đã đọc {{count}}',
    loadingTables_other: 'Đang tải bảng… đã đọc {{count}}',
    truncated_one:
      'Chỉ liệt kê {{count}} bảng đầu tiên; tìm kiếm chỉ áp dụng cho bảng đó.',
    truncated_other:
      'Chỉ liệt kê {{count}} bảng đầu tiên; tìm kiếm chỉ bao gồm các bảng này.',
    partial_one:
      'Quá trình tải dừng sau {{count}} bảng; tìm kiếm chỉ áp dụng cho bảng đó.',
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
    searchFields: 'Tìm theo tên, tiêu đề, mô tả hoặc kiểu trường',
    fieldCount_one: '{{count}} trường',
    fieldCount_other: '{{count}} trường',
    fieldsMatched_one: '{{count}} trường khớp trên {{total}}',
    fieldsMatched_other: '{{count}} trường khớp trên {{total}}',
    column: {
      field: 'Trường',
      type: 'Kiểu và thuộc tính',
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
      unresolvable:
        'Định nghĩa đã lưu của bảng này không khớp với cơ sở dữ liệu nên không thể hiển thị. Hãy nhờ quản trị viên đối chiếu.',
      nameConflict:
        'Tên của một bảng không phù hợp quy tắc đặt tên của kết nối, hoặc hai bảng bị trùng tên theo quy tắc đó, nên không thể liệt kê các bảng. Hãy đổi tên bảng hoặc thay đổi cài đặt đặt tên của kết nối.',
      tableNameConflict:
        'Tên bảng này không phù hợp quy tắc đặt tên của kết nối hoặc trùng với bảng khác nên không thể hiển thị chi tiết. Hãy đổi tên bảng hoặc thay đổi cài đặt đặt tên của kết nối.',
      readDenied: 'Tài khoản cơ sở dữ liệu không được phép đọc schema này',
      invalidRequest: 'Cơ sở dữ liệu đã từ chối yêu cầu này',
      timeout: 'Cơ sở dữ liệu không phản hồi kịp thời',
    },
    hint: {
      noConnections:
        'Hãy thêm một kết nối trong database.connections của config.yml rồi khởi động lại ứng dụng.',
      noTables:
        'Các bảng sẽ xuất hiện ở đây sau khi được tạo trong cơ sở dữ liệu này.',
      noFields: 'Các trường sẽ xuất hiện ở đây sau khi được thêm vào bảng này.',
    },
    refresh: 'Làm mới',
    tableComment: 'Ghi chú:',
    structureView: 'Dạng xem cấu trúc',
    view: { logical: 'Định nghĩa logic', physical: 'Cấu trúc vật lý' },
    attribute: {
      default: 'Mặc định {{value}}',
      autoIncrement: 'Tự tăng',
      unique: 'Duy nhất',
      length: 'Độ dài {{value}}',
      precision: 'Độ chính xác {{value}}',
      values_one: '{{count}} tùy chọn',
      values_other: '{{count}} tùy chọn',
    },
    relation: {
      belongsTo: 'Nhiều-một',
      hasOne: 'Một-một',
      hasMany: 'Một-nhiều',
      belongsToMany: 'Nhiều-nhiều',
    },
    indexes: 'Chỉ mục',
    constraints: 'Ràng buộc',
    itemCount_one: '{{count}} mục',
    itemCount_other: '{{count}} mục',
    index: { partial: 'Một phần', valid: 'Hợp lệ', invalid: 'Không hợp lệ' },
    sql: {
      viewDefinition: 'Định nghĩa view (SQL chỉ đọc)',
      copy: 'Sao chép SQL',
      copied: 'Đã sao chép SQL',
      copyFailed: 'Không thể sao chép SQL',
      expand: 'Hiện tất cả',
      collapse: 'Thu gọn',
    },
    physical: {
      loading: 'Đang đọc cấu trúc vật lý',
      columns: 'Cột',
      foreignKeys: 'Khóa ngoại',
      indexes: 'Chỉ mục',
      constraints: 'Ràng buộc duy nhất và kiểm tra',
      noDefault: 'Không có mặc định',
    },
    warning: {
      partial: 'Chỉ đọc được một phần {{aspect}}.',
      incomplete: 'Chỉ đọc được một phần {{aspect}}.',
      unsupported: 'Cơ sở dữ liệu này không cung cấp {{aspect}}.',
      jsonDefault:
        'Giá trị mặc định của trường JSON không phải JSON hợp lệ; hiển thị đúng như cơ sở dữ liệu ghi.',
    },
    aspect: {
      columns: 'cột',
      primaryKey: 'khóa chính',
      uniqueConstraints: 'ràng buộc duy nhất',
      indexes: 'chỉ mục',
      foreignKeys: 'khóa ngoại',
      checkConstraints: 'ràng buộc kiểm tra',
      comments: 'chú thích',
      viewDefinition: 'định nghĩa view',
      unknown: 'cấu trúc',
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
    forbidden: 'Không có quyền truy cập',
    unauthenticated: 'Phiên đã hết hạn',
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
      title: 'Phạm vi dữ liệu mặc định',
    },
    identityConflict: 'Email hoặc tên người dùng này đã được sử dụng.',
    signInAgain: 'Đăng nhập lại',
    title: 'Cài đặt hệ thống',
    back: 'Quay lại',
    navigation: 'Điều hướng cài đặt',
    personal: {
      title: 'Cài đặt cá nhân',
      navigation: 'Điều hướng cài đặt cá nhân',
      empty: 'Chưa có cài đặt cá nhân nào.',
      appearance: {
        title: 'Tùy chọn',
        description: 'Chọn ngôn ngữ giao diện, bảng màu và giao diện của bạn.',
        pageDescription:
          'Chọn ngôn ngữ giao diện, bảng màu và giao diện của riêng bạn. Thay đổi chỉ áp dụng cho tài khoản của bạn.',
        languageSection: 'Ngôn ngữ',
        language: 'Ngôn ngữ giao diện',
        appearanceSection: 'Bảng màu và giao diện',
        preset: 'Giao diện',
      },
    },
    home: {
      empty: 'Chưa có cài đặt nào dành cho bạn.',
    },
    permissionManagementDescription:
      'Đặt những gì mỗi vai trò có thể mở, thực hiện và dữ liệu có thể xem.',
    users: 'Người dùng',
    roles: 'Vai trò và quyền',
    newUser: 'Người dùng mới',
    newRole: 'Vai trò mới',
    editRole: 'Sửa vai trò',
    name: 'Tên',
    enabled: 'Đã bật',
    disabled: 'Đã tắt',
    cancel: 'Hủy',
    saving: 'Đang lưu…',
    confirm: 'Xác nhận',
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
    access: 'Quyền truy cập',
    open: 'Mở cài đặt hệ thống',
    leave: 'Thoát cài đặt hệ thống',
    search: 'Tìm cài đặt',
    clearSearch: 'Xóa tìm kiếm',
    noMatches: 'Không có cài đặt phù hợp',
  },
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
  'auth.extensible': 'Dễ mở rộng',
  'auth.extensibleDescription':
    'Tùy chỉnh qua cấu hình, điểm mở rộng, plugin hoặc tiếp quản từng tệp mã nguồn.',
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
  'navigation.brandHome': 'Trang chủ {{title}}',
  'routeOverlay.close': 'Đóng',
  'routeOverlay.discardTitle': 'Bỏ các thay đổi?',
  'routeOverlay.discardDescription': 'Các thay đổi chưa được lưu và sẽ bị mất.',
  'routeOverlay.keepEditing': 'Tiếp tục chỉnh sửa',
  'routeOverlay.discard': 'Bỏ',
  'status.deniedDescription': 'Bạn không có quyền truy cập {{label}}.',
  'status.deniedPage': 'Bạn không có quyền mở trang này.',
  'status.routeFailedDescription':
    'Không thể tải route {{label}} từ {{packageName}}.',
  shell: {
    basedOnTemplate: 'Dựa trên mẫu {{name}} v{{version}}',
    brandPartnership: 'AI + <brand>NocoBase</brand>',
    buildReliableSystems: 'Xây dựng với AI. Xây dựng trên NocoBase.',
  },
  home: {
    platform: 'Xây dựng hệ thống nghiệp vụ đáng tin cậy với AI + NocoBase',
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
      'Các tính năng này đã sẵn sàng để dùng, và agent của bạn sẽ tái sử dụng chúng khi xây dựng nghiệp vụ.',
    prompt: {
      copy: 'Sao chép',
      copiedShort: 'Đã sao chép',
      copied: 'Đã sao chép prompt',
      copyFailed: 'Không thể sao chép. Hãy chọn văn bản và sao chép thủ công.',
    },
    capabilitiesDescriptionWithNotEnabled:
      'Các tính năng này đi kèm ứng dụng và agent của bạn dùng lại chúng khi phát triển. Tính năng có nhãn “Chưa bật” đã được cài sẵn: hãy mở để xem cách bật.',
    notEnabled: 'Chưa bật',
    notEnabledLabel: '{{title}}, chưa bật. Xem cách bật',
    capabilities: {
      approvals: {
        title: 'Phê duyệt',
        description:
          'Gửi và xử lý phê duyệt, xem hồ sơ và quản lý quy trình phê duyệt có phiên bản.',
      },
      auth: {
        title: 'Xác thực',
        description:
          'Đăng nhập, đăng ký, đặt lại mật khẩu, xác minh hai bước và đăng nhập một lần (SSO) của công ty.',
      },
      authorization: {
        title: 'Phân quyền',
        description:
          'Kiểm soát ai được mở trang nào, thực hiện thao tác nào và xem dữ liệu nào.',
      },
      workflow: {
        title: 'Quy trình',
        description:
          'Chuyển bản ghi nghiệp vụ qua các giai đoạn, có chờ, hết thời gian và thử lại.',
      },
      scheduler: {
        title: 'Tác vụ theo lịch',
        description:
          'Chạy công việc nghiệp vụ theo lịch, xem lần chạy tiếp theo và kết quả của từng tác vụ.',
      },
      notification: {
        title: 'Thông báo',
        description:
          'Gửi tin nhắn qua hộp thư đến, email hoặc bot chat khi có sự kiện nghiệp vụ.',
      },
      mail: {
        title: 'Email',
        description:
          'Kết nối hộp thư Gmail, Microsoft 365 hoặc IMAP để đọc, trả lời và gửi email nghiệp vụ.',
      },
      file: {
        title: 'Lưu trữ tệp',
        description: 'Chọn nơi lưu tệp đính kèm và tệp đã tải lên.',
      },
      agents: {
        title: 'AI Agent',
        description:
          'Trợ lý tích hợp để trò chuyện, có kỹ năng, lựa chọn mô hình và theo dõi mức sử dụng.',
      },
      knowledge: {
        title: 'Cơ sở tri thức',
        description:
          'Sắp xếp tài liệu và quy chuẩn của nhóm, tìm kiếm theo ngữ nghĩa và cung cấp làm ngữ cảnh cho AI Agent.',
      },
      users: {
        title: 'Người dùng',
        description: 'Mời thành viên, quản lý tài khoản và phòng ban.',
      },
      apiKeys: {
        title: 'Khóa API',
        description:
          'Cấp khóa cho tích hợp và tập lệnh, xem hoặc thu hồi bất cứ lúc nào.',
      },
      databaseExplorer: {
        title: 'Trình khám phá cơ sở dữ liệu',
        description:
          'Xem bảng, trường, chỉ mục và ràng buộc của các cơ sở dữ liệu ứng dụng (chỉ đọc).',
      },
      appearance: {
        title: 'Giao diện và ngôn ngữ',
        description:
          'Chuyển giao diện, chế độ sáng hoặc tối và ngôn ngữ giao diện.',
      },
    },
  },
  appearance: {
    title: 'Hiển thị',
    mode: 'Bảng màu',
    preset: 'Giao diện',
    light: 'Sáng',
    dark: 'Tối',
    system: 'Theo hệ thống',
    themes: {
      default: 'Rộng rãi',
      compact: 'Gọn',
    },
    saveFailed: 'Không thể lưu tùy chọn của bạn. Vui lòng thử lại.',
  },
  app: {
    title: 'NocoSupport',
  },
  actions: {
    done: 'Xong',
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
    filtersApplied: 'Bộ lọc ({{count}})',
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
  'network.offline': 'Bạn đang ngoại tuyến. Hãy kiểm tra kết nối mạng.',
  'network.unstable':
    'Kết nối mạng không ổn định nên trang tạm thời không tự cập nhật được. Đang kết nối lại…',
  'network.retry': 'Thử lại ngay',
  'network.showMore': 'Hiện toàn bộ thông báo',
  'network.showLess': 'Thu gọn',
  'navigation.contentFailed': 'Không thể tải điều hướng này.',
};

export default system;
