// The server's copy in Traditional Chinese (Taiwan).
import type { AppServerResource } from './en-US.js';

const zhTW: AppServerResource = {
  scheduler: {
    prune: {
      title: '清理提交回執',
      description: '刪除用於防止重複提交的過期回執。',
    },
    reminders: {
      title: '工單與任務提醒',
      description:
        '每 5 分鐘執行一次：把 SLA 預警和逾時告訴工單負責人，把 24 小時內到期的任務告訴任務負責人，把 30 天內到期的服務告訴公司負責人，每件事只提醒一次；重試傳送失敗的站內信；並依管道通知規則，把 SLA 逾時和無人認領的工單傳到聊天頻道。',
    },
    fileCleanup: {
      title: '附件清理',
      description:
        '每小時執行一次：刪除上傳後 24 小時內沒有被使用的檔案，包括儲存空間中的檔案。',
    },
    knowledgeSync: {
      title: '外部文件同步',
      description:
        '每小時執行一次：重新讀取到了每天或每週同步時間的外部文件來源，並把其中的頁面儲存為說明文章。',
    },
  },
  accounts: {
    chatServiceAccount:
      '無法刪除此聊天管道的服務帳號。中斷連線後，管道仍會保留此帳號，以便重新連線時繼續使用。',
  },
  mail: {
    providerUnavailable: '所選郵件服務尚未設定或已停用。',
  },
  inbox: {
    ticketReplyUndelivered: {
      title: '{{label}} 的回覆沒有傳到客戶',
      body: '{{title}}',
    },
    taskSyncFailed: {
      title: '任務同步不到關聯的 Issue',
      body: '{{title}}',
    },
    agentHandoff: {
      title: 'Agent 建議由你接手 {{label}}',
      body: '{{title}}',
    },
    knowledgeSyncFailed: {
      title: '外部文件「{{label}}」同步失敗',
      body: '{{error}}',
    },
    channelGroupUnbound: {
      title: '群組「{{label}}」等待綁定公司',
      body: '有人在群組裡 @了機器人。綁定公司後，訊息會建立成工單。',
    },
    agentRunFailed: {
      title: 'Agent 無法處理 {{label}}',
      body: '{{title}}',
    },
    ticketAssigned: {
      title: '{{actor}} 把 {{label}} 分派給了你',
      body: '{{title}}',
    },
    taskAssigned: {
      title: '{{actor}} 把一個任務分派給了你',
      body: '{{title}}',
    },
    taskMentioned: {
      title: '{{actor}} 在任務留言裡提到了你',
      body: '{{title}}',
    },
    ticketCustomerMessage: {
      title: '{{label}} 有新的客戶訊息',
      body: '{{customer}}：{{excerpt}}',
    },
    ticketCustomerSilent: {
      title: '{{label}} 已等待客戶 {{days}} 天',
      body: '{{title}}',
    },
    ticketTaskCompleted: {
      title: '{{actor}}完成了 {{label}} 的任務「{{task}}」',
      body: '{{title}}',
    },
    ticketSlaWarning: {
      title: '{{label}} 的{{timer}}即將逾時',
      body: '{{title}}',
    },
    ticketSlaBreached: {
      title: '{{label}} 的{{timer}}已逾時',
      body: '{{title}}',
    },
    approvalRequested: {
      title: '{{actor}} 提交了 {{label}}，等你審批',
      body: '{{item}}',
    },
    approvalDecided: {
      title: '{{label}} {{outcome}}',
      body: '{{item}} · {{actor}}',
    },
    approvalCommented: {
      title: '{{actor}} 在 {{label}} 上留言',
      body: '{{comment}}',
    },
    outcomes: { approved: '已通過', rejected: '已拒絕' },
    timers: {
      firstResponse: '首次回應',
      nextResponse: '下次回應',
      resolution: '解決',
    },
    approvalItems: {
      refund: '退款',
      discount: '折扣',
      extendService: '延長服務期間',
      outOfScope: '合約外服務',
      other: '其他',
    },
    someone: '有人',
  },
  channelNotifications: {
    events: {
      ticketCreated: '新工單',
      ticketSlaBreached: 'SLA 已逾時',
      ticketUnassigned: '無人認領',
    },
    slaBreached: { content: '{{timer}}已逾時（截止 {{dueAt}}）' },
    unassigned: { content: '建立 {{minutes}} 分鐘後仍無人認領' },
    timers: {
      firstResponse: '首次回應',
      nextResponse: '下次回應',
      resolution: '解決',
    },
    owner: '負責人：{{name}}',
    open: '檢視工單',
    noOwner: '無人負責',
    unknownOwner: '未知成員',
    test: {
      open: '開啟推播設定',
      title: '測試通知',
      content: {
        ticketCreated: '新工單會傳到這裡。',
        ticketSlaBreached: 'SLA 已逾時的工單會傳到這裡。',
        ticketUnassigned: '建立 {{minutes}} 分鐘後仍無人認領的工單會傳到這裡。',
      },
    },
  },
};

export default zhTW;
