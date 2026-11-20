import type { AppServerResource } from './en-US.js';

const zhCN: AppServerResource = {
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
    customerSpike: {
      title: '{{company}} 本周提了 {{tickets}} 张工单',
      body: '平时每周大约 {{usual}} 张。',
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
    taskDueSoon: {
      title: '有任务将在 24 小时内到期',
      body: '{{title}}',
    },
    serviceExpiring: {
      title: '{{company}} 的{{service}}将于 {{endDate}} 到期',
      body: '服务将在 30 天内到期。',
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
};

export default zhCN;
