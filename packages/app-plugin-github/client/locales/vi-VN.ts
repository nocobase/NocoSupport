import type { GithubResource } from './en-US.js';

const viVN: GithubResource = {
  connection: {
    title: 'GitHub',
    description:
      'Quyền truy cập của một tài khoản GitHub thông qua token: bản ghi có thể theo dõi issue và pull request của tài khoản đó, và ứng dụng có thể đọc mã, bản phát hành và tệp trong các repository.',
  },
  capabilities: {
    issues:
      'Theo dõi issue và bình luận của nó, và tạo issue mới trong repository.',
    pullRequests: 'Theo dõi pull request và bình luận của nó.',
    code: 'Đọc mã, tệp, commit và bản phát hành của repository, ví dụ cho agent.',
  },
  setup: {
    token:
      'Tạo một personal access token chi tiết (fine-grained) cho các repository cần dùng, với {{permissions}}:',
    tokensPage: 'Cài đặt token GitHub',
    webhook:
      'Trong Settings › Webhooks của từng repository, thêm một webhook tới địa chỉ của ứng dụng này kèm theo {{endpoint}}, loại nội dung application/json, với secret được tạo ở mục Secret của webhook bên dưới.',
    events:
      'Chọn “Let me select individual events” rồi đánh dấu {{events}}. Webhook là tùy chọn: nếu không có, các mục đã liên kết sẽ được đọc lại sau mỗi vài phút.',
    endpointLater: 'địa chỉ hiển thị sau khi lưu',
    save: 'Nhập token và cùng secret đó vào đây rồi lưu; khi lưu, token sẽ được xác minh với GitHub.',
    saveToken:
      'Nhập token tại đây rồi lưu; khi lưu, token và quyền mỗi chức năng cần sẽ được kiểm tra với GitHub.',
    permissions: {
      issues: 'Issues đọc và ghi',
      pullRequests: 'Pull requests chỉ đọc',
      code: 'Contents chỉ đọc',
      metadata: 'Metadata chỉ đọc',
    },
    permissionsSeparator: ', ',
  },
  form: {
    webhook:
      'Khi có webhook, thay đổi của issue và pull request đến trong vài giây; nếu không, các mục đã liên kết được đọc lại sau mỗi vài phút.',
    token: 'Token',
    tokenHint: 'Được lưu mã hóa; sẽ không bao giờ hiển thị lại.',
    webhookSecret: 'Secret của webhook',
    webhookSecretHint:
      'Secret mà GitHub dùng để ký mỗi lần gửi, giống nhau ở cả hai nơi: tạo ở đây rồi sao chép sang GitHub.',
    repositories: 'Repository',
    repositoriesNone:
      'Token chưa truy cập được repository nào. Chọn repository trong cài đặt token, rồi lưu hoặc kiểm tra kết nối.',
    repositoriesHint:
      'Các repository mà token truy cập được, tối đa 100, cập nhật khi lưu hoặc kiểm tra kết nối.',
  },
};

export default viVN;
