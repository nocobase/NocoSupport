import type { MessagingResource } from './en-US.js';

const zhCN: MessagingResource = {
  chats: {
    title: '对话',
    description:
      '机器人收到过消息的群聊和频道。处理失败的消息和发送失败的回复可以重试。',
    empty: '还没有对话。机器人在群聊或频道里收到消息后，对话会出现在这里。',
    loadFailed: '对话加载失败。',
    reload: '重新加载',
    messages: '消息',
    threads: '话题',
    waiting: '等待处理',
    failed: '处理失败',
    failedReplies: '回复失败',
    retry: '重试',
    retried: '已重新处理 {{count}} 条',
    retryFailed: '重试失败。',
  },
};

export default zhCN;
