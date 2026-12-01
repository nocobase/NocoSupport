import type { DiscordResource } from './en-US.js';

const viVN: DiscordResource = {
  connection: {
    title: 'Discord',
    description:
      'Bot Discord: khách hàng nhắc đến bot trong một kênh và trao đổi trong luồng bot mở.',
  },
  setup: {
    create: 'Tạo ứng dụng trong cổng nhà phát triển Discord:',
    portal: 'cổng nhà phát triển Discord',
    token: 'Trên trang Bot, chọn Reset Token và sao chép token của bot.',
    intent:
      'Trên cùng trang, bật Message Content Intent trong Privileged Gateway Intents, nếu không bot sẽ không đọc được nội dung tin nhắn.',
    save: 'Nhập token vào đây và lưu; Kiểm tra sẽ xác nhận với Discord.',
    invite:
      'Sau khi lưu và kiểm tra, mở liên kết mời bên dưới để thêm bot vào máy chủ.',
  },
  form: {
    botToken: 'Token của bot',
    botTokenHint: 'Được lưu mã hóa và không hiển thị lại.',
    staffRoles: 'Vai trò của đồng nghiệp',
    staffRolesHint:
      'ID vai trò, cách nhau bằng dấu phẩy. Người có một trong các vai trò này được tính là người của bạn; để trống thì mọi người đều là khách hàng. Để sao chép ID, bật Chế độ nhà phát triển trong Discord rồi nhấp chuột phải vào vai trò.',
    staffRolesInvalid: 'ID vai trò gồm 17 đến 20 chữ số',
    invite: 'Liên kết mời',
    inviteHint:
      'Thêm bot vào máy chủ với các quyền cần thiết. Bot có thể ở trong nhiều máy chủ.',
  },
};

export default viVN;
