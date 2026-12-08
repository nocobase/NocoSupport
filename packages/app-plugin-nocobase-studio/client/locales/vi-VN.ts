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
      'Tùy chọn: nhập ID của người dùng Studio phụ trách issue mới khi người liên quan không có tài khoản Studio cùng email; nếu để trống, chủ của khóa sẽ phụ trách.',
    save: 'Lưu; Kiểm tra sẽ hỏi máy chủ khóa này thuộc về ai.',
  },
  form: {
    server: 'Địa chỉ máy chủ',
    serverInvalid: 'Hãy nhập địa chỉ máy chủ, ví dụ studio.example.com/main.',
    token: 'Khóa API',
    defaultOwner: 'Người phụ trách mặc định',
  },
};

export default viVN;
