import type { MessagingResource } from './en-US.js';

const jaJP: MessagingResource = {
  chats: {
    title: 'チャット',
    description:
      'ボットがメッセージを受け取ったグループチャットとチャンネルです。処理に失敗したメッセージと送信できなかった返信は再試行できます。',
    empty:
      'まだチャットはありません。ボットがメッセージを受け取ると、ここに表示されます。',
    loadFailed: 'チャットを読み込めませんでした。',
    reload: '再読み込み',
    messages: 'メッセージ',
    threads: 'スレッド',
    waiting: '処理待ち',
    failed: '処理失敗',
    failedReplies: '返信失敗',
    retry: '再試行',
    retried: '再処理に回しました：{{count}} 件',
    retryFailed: '再試行できませんでした。',
  },
};

export default jaJP;
