// The application's server-side wording in Korean.
import type { AppServerResource } from './en-US.js';

const koKR: AppServerResource = {
  scheduler: {
    prune: {
      title: '제출 기록 정리',
      description: '중복 제출을 막는 데 쓰인 만료된 기록을 삭제합니다.',
    },
    reminders: {
      title: 'Support 알림',
      description:
        '5분마다 실행합니다. SLA 경고와 위반은 티켓 담당자에게, 24시간 안에 마감되는 작업은 작업 담당자에게, 30일 안에 종료되는 서비스는 회사 담당자에게 각각 한 번씩 알립니다. 전송에 실패한 받은편지함 알림을 다시 시도하고, 채널 알림 규칙에 따라 SLA 위반 티켓과 미배정 티켓을 채팅 채널에 게시합니다.',
    },
    fileCleanup: {
      title: '첨부 파일 정리',
      description:
        '매시간 실행합니다. 업로드한 뒤 24시간 안에 첨부되지 않은 파일을 저장소의 파일까지 포함해 삭제합니다.',
    },
    knowledgeSync: {
      title: '외부 문서 동기화',
      description:
        '매시간 실행합니다. 매일 또는 매주 동기화할 때가 된 외부 문서 소스를 다시 읽고, 그 페이지를 도움말 문서로 저장합니다.',
    },
  },
  accounts: {
    chatServiceAccount:
      '이 채팅 채널의 서비스 계정은 삭제할 수 없습니다. 다시 연결할 때 같은 계정을 사용할 수 있도록 연결을 끊은 후에도 계정이 유지됩니다.',
  },
  mail: {
    providerUnavailable:
      '선택한 메일 서비스가 설정되지 않았거나 비활성화되어 있습니다.',
  },
  inbox: {
    ticketReplyUndelivered: {
      title: '{{label}}의 답장이 고객에게 전달되지 않았습니다',
      body: '{{title}}',
    },
    taskSyncFailed: {
      title: '작업이 따라가던 이슈를 잃었습니다',
      body: '{{title}}',
    },
    agentHandoff: {
      title: 'Agent가 {{label}}을(를) 맡아 달라고 제안합니다',
      body: '{{title}}',
    },
    knowledgeSyncFailed: {
      title: '{{label}}의 외부 문서를 동기화하지 못했습니다',
      body: '{{error}}',
    },
    channelGroupUnbound: {
      title: '그룹 {{label}}이(가) 회사 연결을 기다리고 있습니다',
      body: '누군가 그 그룹에서 봇을 멘션했습니다. 회사에 연결하면 그룹의 메시지가 티켓이 됩니다.',
    },
    agentRunFailed: {
      title: 'Agent가 {{label}}을(를) 처리하지 못했습니다',
      body: '{{title}}',
    },
    ticketAssigned: {
      title: '{{actor}}님이 {{label}}을(를) 나에게 배정했습니다',
      body: '{{title}}',
    },
    taskAssigned: {
      title: '{{actor}}님이 나에게 작업을 배정했습니다',
      body: '{{title}}',
    },
    taskMentioned: {
      title: '{{actor}}님이 작업 댓글에서 나를 멘션했습니다',
      body: '{{title}}',
    },
    ticketCustomerMessage: {
      title: '{{label}}에 고객의 새 메시지가 있습니다',
      body: '{{customer}}: {{excerpt}}',
    },
    ticketCustomerSilent: {
      title: '{{label}}: 고객이 {{days}}일 동안 답하지 않았습니다',
      body: '{{title}}',
    },
    ticketTaskCompleted: {
      title: '{{actor}}님이 {{label}}의 작업 “{{task}}”을(를) 완료했습니다',
      body: '{{title}}',
    },
    ticketSlaWarning: {
      title: '{{label}}: {{timer}} 기한이 곧 다가옵니다',
      body: '{{title}}',
    },
    ticketSlaBreached: {
      title: '{{label}}: {{timer}} 기한이 지났습니다',
      body: '{{title}}',
    },
    approvalRequested: {
      title: '{{actor}}님이 {{label}}에 대한 결정을 요청했습니다',
      body: '{{item}}',
    },
    approvalDecided: {
      title: '{{label}}이(가) {{outcome}}',
      body: '{{item}} · {{actor}}',
    },
    approvalCommented: {
      title: '{{actor}}님이 {{label}}에 댓글을 남겼습니다',
      body: '{{comment}}',
    },
    outcomes: { approved: '승인되었습니다', rejected: '반려되었습니다' },
    timers: {
      firstResponse: '첫 응답',
      nextResponse: '다음 응답',
      resolution: '해결',
    },
    approvalItems: {
      refund: '환불',
      discount: '할인',
      extendService: '서비스 연장',
      outOfScope: '범위 외 작업',
      other: '기타',
    },
    someone: '누군가',
  },
  channelNotifications: {
    events: {
      ticketCreated: '새 티켓',
      ticketSlaBreached: 'SLA 위반',
      ticketUnassigned: '미배정',
    },
    slaBreached: { content: '{{timer}} 기한이 지났습니다(기한 {{dueAt}})' },
    unassigned: {
      content: '생성 후 {{minutes}}분이 지나도록 아무도 맡지 않았습니다',
    },
    timers: {
      firstResponse: '첫 응답',
      nextResponse: '다음 응답',
      resolution: '해결',
    },
    owner: '담당자: {{name}}',
    open: '티켓 열기',
    noOwner: '담당자 없음',
    unknownOwner: '알 수 없음',
    test: {
      open: '설정 열기',
      title: '테스트 알림',
      content: {
        ticketCreated: '새 티켓이 여기에 게시됩니다.',
        ticketSlaBreached: 'SLA 기한을 넘긴 티켓이 여기에 게시됩니다.',
        ticketUnassigned:
          '생성 후 {{minutes}}분이 지나도록 아무도 맡지 않은 티켓이 여기에 게시됩니다.',
      },
    },
  },
};

export default koKR;
