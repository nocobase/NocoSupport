import type { LinearResource } from './en-US.js';

const viVN: LinearResource = {
  connection: {
    title: 'Linear',
    description:
      'Các issue trên Linear mà bản ghi có thể theo dõi: tiêu đề, mô tả và trạng thái của từng mục được đọc từ Linear.',
  },
  capabilities: {
    issues: 'Theo dõi issue và tạo issue mới trong một nhóm.',
  },
  setup: {
    token:
      'Tạo một API key cá nhân trong Linear tại Settings › Account › Security & access:',
    settingsPage: 'Cài đặt bảo mật Linear',
    webhook:
      'Trong Linear, tại Settings › API › Webhooks, thêm một webhook tới địa chỉ của ứng dụng này kèm theo {{endpoint}}, cho các sự kiện Issue.',
    secret:
      'Sao chép signing secret mà Linear hiển thị cho webhook. Webhook là tùy chọn: nếu không có, các issue sẽ được đọc lại sau mỗi vài phút.',
    endpointLater: 'địa chỉ hiển thị sau khi lưu',
    save: 'Nhập API key và signing secret vào đây rồi lưu; Kiểm tra sẽ xác minh key với Linear.',
  },
  form: {
    webhook:
      'Khi có webhook, thay đổi của issue đến trong vài giây; nếu không, các issue đã liên kết được đọc lại sau mỗi vài phút.',
    token: 'API key',
    tokenHint: 'Được lưu mã hóa; sẽ không bao giờ hiển thị lại.',
    webhookSecret: 'Signing secret của webhook',
    webhookSecretHint:
      'Secret mà Linear tạo cho webhook và dùng để ký mỗi lần gửi.',
  },
};

export default viVN;
