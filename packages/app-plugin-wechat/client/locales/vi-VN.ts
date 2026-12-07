import type { WechatResource } from './en-US.js';

const viVN: WechatResource = {
  connection: {
    title: 'WeCom',
    description:
      'Chăm sóc khách hàng WeChat qua ứng dụng tự xây của WeCom: khách hàng nhắn cho tài khoản của bạn trên WeChat.',
    account: 'Tổ chức',
    accounts_one: '{{count}} tài khoản chăm sóc khách hàng',
    accounts_other: '{{count}} tài khoản chăm sóc khách hàng',
  },
  capabilities: {
    messaging:
      'Nhận tin khách hàng nhắn cho tài khoản của bạn trên WeChat và trả lời.',
  },
  setup: {
    api: 'Trong bảng quản trị WeCom, mở Quản lý ứng dụng → Chăm sóc khách hàng WeChat, chọn API, chọn một ứng dụng tự xây để gọi và liên kết các tài khoản cần kết nối.',
    console: 'bảng quản trị WeCom',
    corpId:
      'Sao chép Corp ID ở cuối Doanh nghiệp của tôi → Thông tin doanh nghiệp.',
    secret:
      'Mở ứng dụng trong Quản lý ứng dụng → Tự xây và sao chép Secret. Phạm vi hiển thị phải gồm các đồng nghiệp tiếp khách.',
    callback:
      'Trong Nhận tin nhắn → Thiết lập nhận qua API của ứng dụng, tạo Token và EncodingAESKey, nhập vào đây và đặt URL bên dưới.',
    ip: 'Thêm IP công khai của máy chủ này vào danh sách IP tin cậy của ứng dụng, nếu không lệnh gọi sẽ lỗi 60020.',
  },
  form: {
    corpId: 'Corp ID',
    appSecret: 'Secret của ứng dụng',
    secretHint: 'Được lưu mã hóa; sẽ không hiển thị lại.',
    callbackToken: 'Token callback',
    encodingAesKey: 'EncodingAESKey',
    callbackHint: 'Giống thiết lập nhận qua API của ứng dụng; được lưu mã hóa.',
    callbackUrl: 'URL callback',
    callbackUrlHint:
      'Sau khi lưu, WeCom gửi POST đến /api/connections/{ID kết nối}/webhook. WeCom cũng kiểm tra địa chỉ bằng yêu cầu GET mà địa chỉ này không trả lời: ứng dụng kết nối WeCom cung cấp cho WeCom một địa chỉ riêng trả lời được.',
  },
};

export default viVN;
