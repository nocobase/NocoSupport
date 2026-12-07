import type { GithubResource } from './en-US.js';

const viVN: GithubResource = {
  connection: {
    title: 'GitHub',
    description:
      'Một tài khoản GitHub được kết nối qua token, cùng các repository mà tài khoản đó truy cập được.',
    repositories_one: '{{count}} repository',
    repositories_other: '{{count}} repository',
  },
  capabilities: {
    issues:
      'Theo dõi issue và bình luận của nó, và tạo issue mới trong repository.',
    pullRequests: 'Theo dõi pull request và bình luận của nó.',
    code: 'Đọc mã, tệp, commit và bản phát hành của repository, ví dụ cho agent.',
  },
  setup: {
    token:
      'Trong {{page}}, tạo một personal access token chi tiết (fine-grained) cho các repository cần dùng, với {{permissions}}, rồi nhập vào mục Token bên dưới.',
    tokensPage: 'Cài đặt token GitHub',
    webhook:
      'Tùy chọn: trong Settings › Webhooks của từng repository, thêm một webhook tới địa chỉ của ứng dụng này kèm theo {{endpoint}}, loại nội dung application/json, với secret được tạo ở mục Secret của webhook bên dưới; chọn “Let me select individual events” rồi đánh dấu {{events}}.',
    endpointLater: 'địa chỉ hiển thị sau khi lưu',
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
      'Khi có webhook, thay đổi và bình luận của issue và pull request đến trong vài giây; nếu không, các mục đã liên kết được đọc lại sau mỗi vài phút.',
    token: 'Token',
    webhookSecret: 'Secret của webhook',
    repositories: 'Repository',
    repositoriesNone:
      'Token chưa truy cập được repository nào. Chọn repository trong cài đặt token, rồi lưu hoặc kiểm tra kết nối.',
    repositoriesHint:
      'Các repository mà token truy cập được, tối đa 100, cập nhật khi lưu hoặc kiểm tra kết nối.',
  },
};

export default viVN;
