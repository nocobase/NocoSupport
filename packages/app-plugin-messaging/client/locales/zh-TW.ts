import type { MessagingResource } from './en-US.js';

const zhTW: MessagingResource = {
  chats: {
    title: '對話',
    description:
      '機器人收到過訊息的群組和頻道。處理失敗的訊息和傳送失敗的回覆可以重試。',
    empty: '還沒有對話。機器人在群組或頻道裡收到訊息後，對話會出現在這裡。',
    loadFailed: '對話載入失敗。',
    reload: '重新載入',
    messages: '訊息',
    threads: '話題',
    waiting: '等待處理',
    failed: '處理失敗',
    failedReplies: '回覆失敗',
    retry: '重試',
    retried: '已重新處理 {{count}} 則',
    retryFailed: '重試失敗。',
  },
};

export default zhTW;
