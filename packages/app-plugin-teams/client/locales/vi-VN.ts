import type { TeamsResource } from './en-US.js';

const viVN: TeamsResource = {
  connection: {
    title: 'Microsoft Teams',
    description:
      'Một Azure Bot trong Microsoft Teams: người dùng nhắc đến nó trong một kênh và trao đổi trong luồng của tin nhắn đó.',
    account: 'Bot',
    tenant: 'tenant {{id}}',
  },
  capabilities: {
    messaging:
      'Nhận tin nhắn kênh nhắc đến bot và trả lời trong luồng của chúng.',
  },
  setup: {
    create: 'Tạo một Azure Bot đơn đối tượng thuê trong cổng Azure:',
    portal: 'Cổng Azure',
    ids: 'Trên trang Configuration, sao chép Microsoft App ID và App Tenant ID; các thành viên không phải khách của đối tượng thuê này được tính là người của bạn.',
    secret:
      'Trong Manage Password, thêm một client secret và sao chép giá trị.',
    channel: 'Trên trang Channels, thêm Microsoft Teams.',
    endpoint:
      'Sau khi lưu, đặt messaging endpoint là địa chỉ của ứng dụng này kèm theo {{endpoint}}.',
    endpointLater: 'địa chỉ hiện ra sau khi lưu',
    save: 'Nhập chúng vào đây và lưu; Kiểm tra sẽ đăng nhập bot với Microsoft. Chỉ chọn nhiều đối tượng thuê cho bot được tạo như vậy trước tháng 8 năm 2025.',
  },
  form: {
    appId: 'Microsoft App ID',
    tenantId: 'Tenant ID',
    guidInvalid: 'Đây là một GUID, ví dụ 00000000-0000-0000-0000-000000000000',
    appSecret: 'Client secret',
    multiTenant: 'Bot này được tạo ở chế độ nhiều đối tượng thuê',
  },
};

export default viVN;
