import type { DiscordResource } from './en-US.js';

const viVN: DiscordResource = {
  messaging: {
    thread: 'Chủ đề',
  },
  connection: {
    title: 'Discord',
    account: 'Bot',
    description:
      'Bot Discord: người dùng nhắc đến bot trong một kênh và trao đổi trong luồng bot mở.',
  },
  setup: {
    create: 'Tạo ứng dụng trong cổng nhà phát triển Discord:',
    portal: 'cổng nhà phát triển Discord',
    token: 'Trên trang Bot, chọn Reset Token và sao chép token của bot.',
    intent:
      'Trên cùng trang, bật Message Content Intent trong Privileged Gateway Intents, nếu không bot sẽ không đọc được nội dung tin nhắn.',
    save: 'Nhập token tại đây và lưu; khi lưu, token sẽ được kiểm tra với Discord.',
    invite:
      'Khi kiểm tra thành công, dùng liên kết mời bên dưới để thêm bot vào máy chủ.',
    roleId:
      'Để điền vai trò của thành viên nội bộ, bật Chế độ nhà phát triển trong cài đặt Discord rồi nhấp chuột phải vào vai trò để sao chép ID.',
  },
  form: {
    botToken: 'Token của bot',
    botTokenHint: 'Được lưu mã hóa và không hiển thị lại.',
    staffRoles: 'Vai trò của thành viên nội bộ',
    staffRolesHint:
      'ID vai trò, phân tách bằng dấu phẩy. Người có một trong các vai trò này được tính là thành viên nội bộ; để trống thì mọi người đều được tính là bên ngoài.',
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
