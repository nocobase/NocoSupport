import type { FeishuResource } from './en-US.js';

const viVN: FeishuResource = {
  connection: {
    title: 'Lark / Feishu',
    description:
      'Bot của một ứng dụng Feishu hoặc Lark: khách hàng nhắc đến bot trong nhóm, hoặc mở chủ đề trong nhóm chủ đề, rồi trao đổi trong luồng.',
  },
  setup: {
    create:
      'Tạo ứng dụng tùy chỉnh trong bảng điều khiển nhà phát triển và thêm khả năng bot:',
    console: 'bảng điều khiển nhà phát triển',
    permissions:
      'Trong Quyền, thêm im:message.group_at_msg:readonly, im:message:send_as_bot, im:chat:readonly, im:message.group_msg, im:resource và im:message:readonly.',
    credentials:
      'Trong Thông tin xác thực và thông tin cơ bản, sao chép App ID và App Secret.',
    events:
      'Trong Sự kiện và callback, chọn nhận sự kiện qua kết nối dài và thêm im.message.receive_v1, im.chat.member.bot.added_v1, im.chat.member.bot.deleted_v1, im.chat.disbanded_v1 và im.chat.updated_v1; sau đó phát hành một phiên bản.',
    save: 'Nhập App ID và App Secret vào đây rồi lưu; Kiểm tra sẽ xác minh với Feishu.',
  },
  form: {
    domain: 'Phiên bản',
    domains: {
      feishu: 'Feishu',
      lark: 'Lark (quốc tế)',
    },
    appId: 'App ID',
    appSecret: 'App Secret',
    appSecretHint: 'Được lưu mã hóa; sẽ không hiển thị lại.',
    longConnectionHint:
      'Sự kiện đến qua kết nối dài do máy chủ này mở, nên không cần địa chỉ công khai.',
  },
};

export default viVN;
