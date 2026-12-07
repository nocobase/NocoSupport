import type { SlackResource } from './en-US.js';

const viVN: SlackResource = {
  messaging: {
    thread: 'Luồng',
  },
  connection: {
    title: 'Slack',
    account: 'Bot',
    description:
      'Ứng dụng Slack ở Socket Mode: người dùng nhắc đến bot trong kênh và trao đổi trong luồng của tin nhắn đó.',
  },
  capabilities: {
    messaging: 'Nhận tin nhắn nhắc đến bot và trả lời trong luồng của chúng.',
  },
  setup: {
    create: 'Tạo ứng dụng từ manifest, dán nội dung này:',
    apps: 'Ứng dụng Slack',
    appToken:
      'Trong Basic Information, tạo token cấp ứng dụng có quyền connections:write (bắt đầu bằng xapp-).',
    install:
      'Cài ứng dụng vào workspace và sao chép Bot User OAuth Token (bắt đầu bằng xoxb-).',
    save: 'Nhập cả hai token ở đây rồi lưu; khi lưu, chúng sẽ được kiểm tra với Slack.',
    invite: 'Mời bot vào từng kênh mà bot cần hoạt động.',
  },
  form: {
    botToken: 'Token bot',
    botTokenHint:
      'Bot User OAuth Token, xoxb-. Được lưu mã hóa và không hiển thị lại.',
    appToken: 'Token cấp ứng dụng',
    appTokenHint:
      'Có connections:write, xapp-. Được lưu mã hóa và không hiển thị lại.',
    channels: 'Kênh',
    channelsNone:
      'Chưa ở trong kênh nào. Mời bot bằng cách gõ /invite và tên bot trong kênh, rồi lưu hoặc kiểm tra kết nối.',
    channelsHint:
      'Cập nhật khi lưu hoặc kiểm tra kết nối. Mời bot vào kênh bằng cách gõ /invite và tên bot.',
  },
};

export default viVN;
