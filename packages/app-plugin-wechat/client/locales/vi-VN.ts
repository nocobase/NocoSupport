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
    api: 'Trong bảng quản trị WeCom, mở Quản lý ứng dụng → Chăm sóc khách hàng WeChat → API, chọn ứng dụng tự xây được phép gọi, rồi giao cho nó các tài khoản chăm sóc khách hàng cần kết nối.',
    console: 'bảng quản trị WeCom',
    corpId:
      'Sao chép Corp ID ở cuối Doanh nghiệp của tôi → Thông tin doanh nghiệp.',
    secret:
      'Mở ứng dụng trong Quản lý ứng dụng → Tự xây và sao chép Secret. Phạm vi hiển thị phải gồm các đồng nghiệp tiếp khách.',
    callback:
      'Không bắt buộc: trong Nhận tin nhắn → Thiết lập nhận qua API của ứng dụng, tạo Token và EncodingAESKey rồi nhập vào đây.',
    url: 'Ở URL, hãy đặt địa chỉ mà ứng dụng của bạn cung cấp cho WeCom: WeCom kiểm tra URL bằng yêu cầu GET mà địa chỉ webhook bên dưới không trả lời.',
    ip: 'Thêm IP công khai của máy chủ này vào danh sách IP tin cậy của ứng dụng, nếu không lệnh gọi sẽ lỗi 60020.',
  },
  form: {
    webhook:
      'Khi cấu hình, tin nhắn mới của khách đến trong vài giây; nếu không, tin nhắn được lấy về mỗi 10 phút.',
    corpId: 'Corp ID',
    appSecret: 'Secret của ứng dụng',
    callbackToken: 'Token callback',
    encodingAesKey: 'EncodingAESKey',
  },
};

export default viVN;
