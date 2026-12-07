import type { JiraResource } from './en-US.js';

const viVN: JiraResource = {
  connection: {
    title: 'Jira',
    description:
      'Các work item trên Jira Cloud mà bản ghi có thể theo dõi: tóm tắt, mô tả và trạng thái của từng mục được đọc từ Jira.',
  },
  capabilities: {
    issues: 'Theo dõi work item và tạo work item mới trong một dự án.',
  },
  setup: {
    token:
      'Đăng nhập Atlassian bằng tài khoản mà kết nối đại diện và tạo một API token:',
    tokensPage: 'API token của Atlassian',
    webhook:
      'Trong Jira, tại Settings › System › WebHooks, tạo một webhook tới địa chỉ của ứng dụng này kèm theo {{endpoint}}, với secret được tạo ở mục Secret của webhook bên dưới.',
    events:
      'Đánh dấu các sự kiện Issue created, updated và deleted. Webhook là tùy chọn: nếu không có, các work item sẽ được đọc lại sau mỗi vài phút.',
    endpointLater: 'địa chỉ hiển thị sau khi lưu',
    save: 'Nhập site, email của tài khoản, token và cùng secret đó vào đây rồi lưu; Kiểm tra sẽ đăng nhập vào Jira.',
  },
  form: {
    webhook:
      'Khi có webhook, thay đổi của hạng mục công việc đến trong vài giây; nếu không, các mục đã liên kết được đọc lại sau mỗi vài phút.',
    site: 'Site',
    siteHint: 'Site Jira Cloud của bạn, ví dụ acme.atlassian.net.',
    email: 'Email tài khoản',
    emailHint: 'Email của tài khoản sở hữu API token.',
    token: 'API token',
    tokenHint: 'Được lưu mã hóa; sẽ không bao giờ hiển thị lại.',
    webhookSecret: 'Secret của webhook',
    webhookSecretHint:
      'Secret mà Jira dùng để ký mỗi lần gửi, giống nhau ở cả hai nơi: tạo ở đây rồi sao chép sang Jira.',
  },
};

export default viVN;
