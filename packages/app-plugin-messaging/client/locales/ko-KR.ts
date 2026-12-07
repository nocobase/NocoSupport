import type { MessagingResource } from './en-US.js';

const koKR: MessagingResource = {
  chats: {
    title: '채팅',
    description:
      '봇이 메시지를 받은 그룹 채팅과 채널입니다. 처리에 실패한 메시지와 보내지 못한 답장은 다시 시도할 수 있습니다.',
    empty: '아직 채팅이 없습니다. 봇이 메시지를 받으면 여기에 표시됩니다.',
    loadFailed: '채팅을 불러오지 못했습니다.',
    reload: '다시 불러오기',
    messages: '메시지',
    threads: '스레드',
    waiting: '처리 대기',
    failed: '처리 실패',
    failedReplies: '답장 실패',
    retry: '다시 시도',
    retried: '다시 처리하도록 보냄: {{count}}',
    retryFailed: '다시 시도하지 못했습니다.',
  },
};

export default koKR;
