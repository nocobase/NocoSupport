import type { WhatsappResource } from './en-US.js';

const viVN: WhatsappResource = {
  connection: {
    title: 'WhatsApp',
    description:
      'Một số WhatsApp Business trên Cloud API của Meta: người dùng nhắn tin tới số này và nhận trả lời trên cùng số.',
    account: 'Số',
  },
  capabilities: {
    messaging: 'Nhận tin nhắn gửi tới số này và trả lời từ chính số đó.',
  },
  setup: {
    create:
      'Tạo một ứng dụng loại Business trong bảng điều khiển nhà phát triển Meta và thêm WhatsApp:',
    portal: 'Bảng điều khiển nhà phát triển Meta',
    number:
      'Trong WhatsApp › API Setup, sao chép ID số điện thoại và ID tài khoản WhatsApp Business.',
    token:
      'Tạo người dùng hệ thống với mã truy cập vĩnh viễn có quyền quản lý tài khoản và gửi tin nhắn.',
    secret:
      'Trong Cài đặt ứng dụng › Cơ bản, sao chép khóa bí mật ứng dụng: nó chứng minh mỗi lần gửi webhook là của Meta.',
    webhook:
      'Tự đặt một mã xác minh, rồi đăng ký webhook cho messages tại địa chỉ gọi lại mà ứng dụng của bạn cung cấp, với mã đó.',
  },
  form: {
    phoneNumberId: 'ID số điện thoại',
    phoneNumberIdHint: 'ID của số trong Meta, không phải chính số điện thoại.',
    wabaId: 'ID tài khoản WhatsApp Business',
    wabaIdHint:
      'Tài khoản dùng để đọc mẫu tin nhắn; không có thì không sao chép mẫu nào.',
    accessToken: 'Mã truy cập',
    accessTokenHint:
      'Mã vĩnh viễn của người dùng hệ thống. Được lưu mã hóa và không hiển thị lại.',
    appSecret: 'Khóa bí mật ứng dụng',
    appSecretHint:
      'Kiểm tra chữ ký của mỗi lần gửi webhook. Được lưu mã hóa và không hiển thị lại.',
    verifyToken: 'Mã xác minh',
    verifyTokenHint:
      'Thứ Meta phải xuất trình khi kiểm tra địa chỉ webhook. Được lưu mã hóa.',
    number: 'Số',
    numberHint: 'Như Meta đặt tên ở lần kiểm tra gần nhất.',
  },
};

export default viVN;
