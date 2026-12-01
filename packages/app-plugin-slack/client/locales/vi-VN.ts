import type { SlackResource } from './en-US.js';

const viVN: SlackResource = {
  connection: {
    title: 'Slack',
    description:
      'Ứng dụng Slack ở Socket Mode: khách hàng nhắc đến bot trong kênh và trao đổi trong luồng của tin nhắn đó.',
  },
  setup: {
    create: 'Tạo ứng dụng từ manifest, dán nội dung này:',
    apps: 'Ứng dụng Slack',
    appToken:
      'Trong Basic Information, tạo token cấp ứng dụng có quyền connections:write (bắt đầu bằng xapp-).',
    install:
      'Cài ứng dụng vào workspace và sao chép Bot User OAuth Token (bắt đầu bằng xoxb-).',
    save: 'Nhập cả hai token ở đây rồi lưu; Kiểm tra sẽ xác minh với Slack.',
    invite: 'Mời bot vào từng kênh mà khách hàng cần liên hệ với bạn.',
  },
  form: {
    botToken: 'Token bot',
    botTokenHint:
      'Bot User OAuth Token, xoxb-. Được lưu mã hóa và không hiển thị lại.',
    appToken: 'Token cấp ứng dụng',
    appTokenHint:
      'Có connections:write, xapp-. Được lưu mã hóa và không hiển thị lại.',
    workspace: 'Workspace: {{name}}',
  },
};

export default viVN;
