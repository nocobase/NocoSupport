import type { MessagingResource } from './en-US.js';

const viVN: MessagingResource = {
  chats: {
    title: 'Cuộc trò chuyện',
    description:
      'Các nhóm trò chuyện và kênh mà bot đã nhận tin nhắn. Tin nhắn xử lý thất bại và phản hồi chưa gửi được có thể thử lại.',
    empty:
      'Chưa có cuộc trò chuyện. Cuộc trò chuyện sẽ hiện ở đây khi bot nhận được tin nhắn trong đó.',
    loadFailed: 'Không tải được các cuộc trò chuyện.',
    reload: 'Tải lại',
    messages: 'Tin nhắn',
    threads: 'Luồng',
    waiting: 'Đang chờ',
    failed: 'Xử lý thất bại',
    failedReplies: 'Phản hồi thất bại',
    retry: 'Thử lại',
    retried: 'Đã đưa lại để xử lý: {{count}}',
    retryFailed: 'Không thể thử lại cuộc trò chuyện.',
  },
};

export default viVN;
