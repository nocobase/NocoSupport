import type { ConnectionsResource } from './en-US.js';

const viVN: ConnectionsResource = {
  navigation: {
    integrations: 'Tích hợp',
    connections: 'Kết nối',
    connectionsDescription:
      'Thông tin xác thực, trạng thái và lần chạy của mỗi kết nối tới nền tảng bên ngoài',
  },
  page: {
    title: 'Kết nối',
    description:
      'Mỗi kết nối tới nền tảng bên ngoài: có hoạt động không, lỗi gần nhất và những gì đã chạy.',
    add: 'Thêm kết nối',
    loading: 'Đang tải kết nối…',
    loadFailed: 'Không thể tải các kết nối.',
    empty: 'Chưa có kết nối nào.',
    platformMissing: 'Plugin của nền tảng chưa được đăng ký',
  },
  actions: {
    retry: 'Thử lại',
    test: 'Kiểm tra',
    runs: 'Lần chạy',
    edit: 'Sửa',
    delete: 'Xóa',
    cancel: 'Hủy',
    save: 'Lưu',
    close: 'Đóng',
  },
  columns: {
    name: 'Tên',
    platform: 'Nền tảng',
    state: 'Trạng thái',
    lastError: 'Lỗi gần nhất',
    checkedAt: 'Đã kiểm tra',
    actions: 'Thao tác',
  },
  state: {
    disabled: 'Đã tắt',
    ok: 'Hoạt động',
    error: 'Lỗi',
    off: 'Chưa kiểm tra',
    pausedUntil: 'Tạm dừng đến {{time}}',
  },
  test: {
    succeeded: 'Kết nối hoạt động.',
    failed: 'Kiểm tra kết nối thất bại.',
    skipped: 'Một lần chạy khác đang diễn ra; vui lòng thử lại sau.',
  },
  form: {
    createTitle: 'Thêm kết nối',
    editTitle: 'Sửa kết nối',
    platform: 'Nền tảng',
    choosePlatform: 'Chọn nền tảng',
    platformRequired: 'Hãy chọn một nền tảng.',
    name: 'Tên',
    nameRequired: 'Hãy nhập tên.',
    enabled: 'Bật',
    noForm:
      'Plugin của nền tảng này không cung cấp biểu mẫu cài đặt tại đây, nên chỉ có thể đổi tên và bật hoặc tắt.',
    saved: 'Đã lưu kết nối.',
    saveFailed: 'Không thể lưu kết nối.',
    forbidden: 'Bạn không có quyền thay đổi kết nối.',
    invalidSettings: 'Một số cài đặt không hợp lệ.',
    secretsNotConfigured:
      'Máy chủ chưa cấu hình khóa bí mật (SECRETS_KEYS), nên không thể lưu thông tin xác thực.',
    secretUnavailable:
      'Không thể mở thông tin xác thực đã lưu bằng các khóa đã cấu hình. Hãy nhập lại.',
  },
  secret: {
    set: 'Đã đặt',
    notSet: 'Chưa đặt',
    cleared: 'Sẽ bị xóa',
    keepPlaceholder: 'Đã lưu. Để trống để giữ nguyên.',
    clear: 'Xóa',
    undoClear: 'Giữ lại',
  },
  runs: {
    title: 'Lần chạy của {{name}}',
    description:
      'Các lần kiểm tra, đồng bộ và lấy dữ liệu gần đây, lưu trong 30 ngày.',
    loadFailed: 'Không thể tải các lần chạy.',
    empty: 'Chưa có lần chạy nào.',
    kind: 'Loại',
    state: 'Trạng thái',
    startedAt: 'Bắt đầu',
    detail: 'Kết quả',
    states: {
      running: 'Đang chạy',
      succeeded: 'Thành công',
      failed: 'Thất bại',
      skipped: 'Bỏ qua',
    },
  },
  delete: {
    title: 'Xóa {{name}}?',
    description:
      'Kết nối, thông tin xác thực đã lưu, các lần chạy và hộp thư webhook của nó sẽ bị xóa. Không thể hoàn tác.',
    done: 'Đã xóa kết nối.',
    failed: 'Không thể xóa kết nối.',
  },
};

export default viVN;
