import type { DiscordResource } from './en-US.js';

const viVN: DiscordResource = {
  messaging: {
    thread: 'Chủ đề',
  },
  connection: {
    title: 'Bot Discord',
    account: 'Bot',
    description:
      'Bot Discord: người dùng nhắc đến bot trong một kênh và trao đổi trong luồng bot mở.',
    servers_one: '{{count}} máy chủ',
    servers_other: '{{count}} máy chủ',
  },
  capabilities: {
    messaging: 'Nhận tin nhắn nhắc đến bot và trả lời trong luồng của chúng.',
    notifications: 'Đăng thông báo vào các kênh của máy chủ.',
  },
  webhook: {
    title: 'Discord Webhook',
    account: 'Webhook',
    description:
      'Webhook của một kênh Discord: thông báo được đăng vào kênh đó.',
    url: 'URL webhook',
    setup: {
      open: 'Trong Discord, mở Chỉnh sửa kênh › Tích hợp › Webhook của kênh.',
      create: 'Chọn Webhook mới, rồi Sao chép URL webhook.',
      save: 'Dán vào đây rồi lưu; khi lưu, URL sẽ được kiểm tra với Discord.',
    },
  },
  setup: {
    create: "Tạo ứng dụng trong cổng nhà phát triển Discord; trên trang Bot, chọn Reset Token rồi sao chép token.",
    portal: "cổng nhà phát triển Discord",
    intent: "Trên cùng trang, bật Message Content Intent, nếu không bot sẽ không đọc được tin nhắn.",
    save: "Nhập token bên dưới và lưu; khi lưu, token sẽ được kiểm tra với Discord.",
    invite: "Thêm bot vào máy chủ bằng liên kết mời bên dưới.",
    notifications: "Nếu bot đã ở trong máy chủ, hãy cho bot Gửi tin nhắn và Nhúng liên kết trong các kênh nó đăng thông báo.",
  },
  form: {
    botToken: 'Token của bot',
    botTokenHint: 'Được lưu mã hóa và không hiển thị lại.',
    staffRoles: 'Vai trò của thành viên nội bộ',
    staffRolesHint: "ID vai trò, phân tách bằng dấu phẩy. Người có một trong các vai trò này được tính là thành viên nội bộ; để trống thì mọi người đều được tính là bên ngoài. Để sao chép ID vai trò, bật Chế độ nhà phát triển trong cài đặt Discord rồi nhấp chuột phải vào vai trò.",
    staffRolesInvalid: 'ID vai trò gồm 17 đến 20 chữ số',
    servers: 'Máy chủ',
    serversNone: 'Chưa ở máy chủ nào. Thêm bot bằng liên kết mời bên dưới.',
    serversHint:
      'Cập nhật khi lưu hoặc kiểm tra kết nối. Thêm bot vào máy chủ bằng liên kết mời; các quyền cần thiết đã được chọn sẵn.',
    invite: 'Liên kết mời',
    inviteHint:
      'Thêm bot vào máy chủ bằng liên kết này; các quyền cần thiết đã được chọn sẵn. Bot có thể ở nhiều máy chủ.',
  },
};

export default viVN;
