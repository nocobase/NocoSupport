import type { AppServerResource } from './en-US.js';

const zhCN: AppServerResource = {
  scheduler: {
    prune: {
      title: '清理提交回执',
      description: '删除用于防止重复提交的过期回执。',
    },
    reminders: {
      title: '工单与任务提醒',
      description:
        '每 5 分钟运行一次：把 SLA 预警和超时告诉工单负责人，把 24 小时内到期的任务告诉任务负责人，把 30 天内到期的服务告诉公司负责人，每件事只提醒一次；重试发送失败的站内信；并按渠道通知规则，把 SLA 超时和无人认领的工单发到聊天频道。',
    },
    fileCleanup: {
      title: '附件清理',
      description:
        '每小时运行一次：删除上传后 24 小时内没有被使用的文件，包括存储中的文件。',
    },
    knowledgeSync: {
      title: '外部文档同步',
      description:
        '每小时运行一次：重新读取到了每天或每周同步时间的外部文档来源，并把其中的页面保存为帮助文章。',
    },
  },
  accounts: {
    chatServiceAccount:
      '无法删除此聊天渠道的服务账号。断开连接后，渠道仍会保留此账号，重新连接时继续使用。',
  },
  mail: {
    providerUnavailable: '所选邮件服务未配置或已停用。',
  },
  inbox: {
    ticketReplyUndelivered: {
      title: '{{label}} 的回复没有发到客户',
      body: '{{title}}',
    },
    taskSyncFailed: {
      title: '任务同步不到关联的 Issue',
      body: '{{title}}',
    },
    agentHandoff: {
      title: 'Agent 建议由你接手 {{label}}',
      body: '{{title}}',
    },
    knowledgeSyncFailed: {
      title: '外部文档“{{label}}”同步失败',
      body: '{{error}}',
    },
    channelGroupUnbound: {
      title: '群“{{label}}”等待绑定公司',
      body: '有人在群里 @了机器人。绑定公司后，消息会建成工单。',
    },
    agentRunFailed: {
      title: 'Agent 没能处理 {{label}}',
      body: '{{title}}',
    },
    ticketAssigned: {
      title: '{{actor}} 把 {{label}} 分给了你',
      body: '{{title}}',
    },
    taskAssigned: {
      title: '{{actor}} 把一个任务分给了你',
      body: '{{title}}',
    },
    taskMentioned: {
      title: '{{actor}} 在任务评论里提到了你',
      body: '{{title}}',
    },
    ticketCustomerMessage: {
      title: '{{label}} 有新的客户消息',
      body: '{{customer}}：{{excerpt}}',
    },
    ticketCustomerSilent: {
      title: '{{label}} 已等待客户 {{days}} 天',
      body: '{{title}}',
    },
    ticketTaskCompleted: {
      title: '{{actor}}完成了 {{label}} 的任务“{{task}}”',
      body: '{{title}}',
    },
    ticketSlaWarning: {
      title: '{{label}} 的{{timer}}即将超时',
      body: '{{title}}',
    },
    ticketSlaBreached: {
      title: '{{label}} 的{{timer}}已超时',
      body: '{{title}}',
    },
    approvalRequested: {
      title: '{{actor}} 提交了 {{label}}，等你审批',
      body: '{{item}}',
    },
    approvalDecided: {
      title: '{{label}} {{outcome}}',
      body: '{{item}} · {{actor}}',
    },
    approvalCommented: {
      title: '{{actor}} 评论了 {{label}}',
      body: '{{comment}}',
    },
    outcomes: { approved: '已通过', rejected: '已拒绝' },
    timers: {
      firstResponse: '首次响应',
      nextResponse: '下次响应',
      resolution: '解决',
    },
    approvalItems: {
      refund: '退款',
      discount: '折扣',
      extendService: '延长服务期',
      outOfScope: '合同外服务',
      other: '其他',
    },
    someone: '有人',
  },
  // What the channel notification rules post (server/support/channel-notification-sweep.ts), and a rule's test message
  // (server/providers/support-channel-notifications.ts).
  channelNotifications: {
    events: {
      ticketCreated: '新工单',
      ticketSlaBreached: 'SLA 已超时',
      ticketUnassigned: '无人认领',
    },
    slaBreached: { content: '{{timer}}已超时（截止 {{dueAt}}）' },
    unassigned: { content: '创建 {{minutes}} 分钟后仍无人认领' },
    timers: {
      firstResponse: '首次响应',
      nextResponse: '下次响应',
      resolution: '解决',
    },
    owner: '负责人：{{name}}',
    open: '查看工单',
    noOwner: '无人负责',
    unknownOwner: '未知成员',
    test: {
      open: '打开推送设置',
      title: '测试通知',
      content: {
        ticketCreated: '新工单会发到这里。',
        ticketSlaBreached: 'SLA 已超时的工单会发到这里。',
        ticketUnassigned: '创建 {{minutes}} 分钟后仍无人认领的工单会发到这里。',
      },
    },
  },
};

export default zhCN;
