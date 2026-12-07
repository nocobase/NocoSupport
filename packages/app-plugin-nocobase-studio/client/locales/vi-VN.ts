import type { StudioResource } from './en-US.js';

const viVN: StudioResource = {
  connection: {
    title: 'NocoBase Studio',
    description:
      'Các issue NocoBase Studio mà bản ghi có thể theo dõi: tiêu đề, mô tả và trạng thái của từng issue được đọc từ Studio vài phút một lần, vì Studio không gửi webhook.',
  },
  capabilities: {
    issues: 'Theo dõi issue và tạo issue mới trong một dự án.',
  },
  setup: {
    key: 'Trong Studio, tạo một khóa API tại Settings › API keys. Khóa của một người sẽ mở issue với tư cách người đó; khóa của tổ chức cần một người phụ trách mặc định bên dưới.',
    server:
      'Nhập địa chỉ máy chủ Studio kèm đường dẫn ứng dụng, ví dụ studio.example.com/main.',
    owner:
      'Tùy chọn: chỉ định người dùng Studio phụ trách issue mới khi người liên quan không có tài khoản Studio cùng email.',
    save: 'Lưu; Kiểm tra sẽ hỏi máy chủ khóa này thuộc về ai.',
  },
  form: {
    server: 'Địa chỉ máy chủ',
    serverHint:
      'Nguồn gốc (origin) và đường dẫn ứng dụng, nơi chứa các trang và API của Studio.',
    serverInvalid: 'Hãy nhập địa chỉ máy chủ, ví dụ studio.example.com/main.',
    token: 'Khóa API',
    tokenHint: 'Được lưu mã hóa; sẽ không bao giờ hiển thị lại.',
    defaultOwner: 'Người phụ trách mặc định',
    defaultOwnerHint:
      'ID người dùng Studio. Nếu để trống, issue mới thuộc về người có email trùng khớp, nếu không thì thuộc về chủ của khóa.',
  },
};

export default viVN;
