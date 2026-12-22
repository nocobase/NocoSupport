// The application's server-side copy in Vietnamese.
import type { AppServerResource } from './en-US.js';

const viVN: AppServerResource = {
  scheduler: {
    prune: {
      title: 'Dọn biên nhận gửi',
      description: 'Xóa các biên nhận hết hạn dùng để tránh gửi trùng.',
    },
    reminders: {
      title: 'Nhắc nhở Support',
      description:
        'Mỗi năm phút: báo một lần cho người phụ trách ticket về cảnh báo và vi phạm SLA, người phụ trách tác vụ về tác vụ đến hạn trong 24 giờ và người phụ trách công ty về dịch vụ kết thúc trong 30 ngày; thử lại các thông báo hộp thư gửi thất bại và đăng ticket vi phạm SLA cùng ticket chưa được giao lên các kênh chat theo quy tắc thông báo kênh.',
    },
    fileCleanup: {
      title: 'Dọn dẹp tệp đính kèm',
      description:
        'Mỗi giờ: xóa các tệp đã tải lên mà không ai đính kèm trong vòng 24 giờ, kể cả tệp trong kho lưu trữ.',
    },
    knowledgeSync: {
      title: 'Đồng bộ tài liệu bên ngoài',
      description:
        'Mỗi giờ: đọc lại từng nguồn tài liệu bên ngoài đã đến lượt đồng bộ hằng ngày hoặc hằng tuần và lưu các trang của nguồn thành bài viết trợ giúp.',
    },
  },
  accounts: {
    chatServiceAccount:
      'Bạn không thể xóa tài khoản dịch vụ của kênh trò chuyện này. Kênh vẫn giữ tài khoản sau khi ngắt kết nối để dùng lại khi kết nối lại.',
  },
  mail: {
    providerUnavailable:
      'Dịch vụ email đã chọn chưa được cấu hình hoặc đã bị vô hiệu hóa.',
  },
  inbox: {
    ticketReplyUndelivered: {
      title: 'Câu trả lời trên {{label}} chưa đến được khách hàng',
      body: '{{title}}',
    },
    taskSyncFailed: {
      title: 'Một công việc đã mất liên kết với issue mà nó theo dõi',
      body: '{{title}}',
    },
    agentHandoff: {
      title: 'Agent đề xuất bạn nhận {{label}}',
      body: '{{title}}',
    },
    knowledgeSyncFailed: {
      title: 'Không thể đồng bộ tài liệu bên ngoài từ {{label}}',
      body: '{{error}}',
    },
    channelGroupUnbound: {
      title: 'Nhóm {{label}} đang chờ được liên kết với một công ty',
      body: 'Có người đã nhắc đến bot trong nhóm. Sau khi liên kết, tin nhắn của họ sẽ trở thành ticket.',
    },
    agentRunFailed: {
      title: 'Agent không thể xử lý {{label}}',
      body: '{{title}}',
    },
    ticketAssigned: {
      title: '{{actor}} đã giao {{label}} cho bạn',
      body: '{{title}}',
    },
    taskAssigned: {
      title: '{{actor}} đã giao cho bạn một công việc',
      body: '{{title}}',
    },
    taskMentioned: {
      title: '{{actor}} đã nhắc đến bạn trong bình luận công việc',
      body: '{{title}}',
    },
    ticketCustomerMessage: {
      title: 'Tin nhắn mới từ khách hàng trên {{label}}',
      body: '{{customer}}: {{excerpt}}',
    },
    ticketCustomerSilent: {
      title: '{{label}}: khách hàng chưa trả lời trong {{days}} ngày',
      body: '{{title}}',
    },
    ticketTaskCompleted: {
      title: '{{actor}} đã hoàn thành công việc “{{task}}” trên {{label}}',
      body: '{{title}}',
    },
    ticketSlaWarning: {
      title: '{{label}}: {{timer}} sắp đến hạn',
      body: '{{title}}',
    },
    ticketSlaBreached: {
      title: '{{label}}: {{timer}} đã quá hạn',
      body: '{{title}}',
    },
    approvalRequested: {
      title: '{{actor}} đề nghị bạn quyết định {{label}}',
      body: '{{item}}',
    },
    approvalDecided: {
      title: '{{label}} {{outcome}}',
      body: '{{item}} · {{actor}}',
    },
    approvalCommented: {
      title: '{{actor}} đã bình luận về {{label}}',
      body: '{{comment}}',
    },
    outcomes: { approved: 'đã được phê duyệt', rejected: 'đã bị từ chối' },
    timers: {
      firstResponse: 'phản hồi đầu tiên',
      nextResponse: 'phản hồi tiếp theo',
      resolution: 'giải quyết',
    },
    approvalItems: {
      refund: 'Hoàn tiền',
      discount: 'Giảm giá',
      extendService: 'Gia hạn dịch vụ',
      outOfScope: 'Công việc ngoài phạm vi',
      other: 'Khác',
    },
    someone: 'Có người',
  },
  channelNotifications: {
    events: {
      ticketCreated: 'Ticket mới',
      ticketSlaBreached: 'Quá hạn SLA',
      ticketUnassigned: 'Chưa có người nhận',
    },
    slaBreached: { content: '{{timer}} đã quá hạn (hạn {{dueAt}})' },
    unassigned: {
      content: 'Chưa có ai nhận sau {{minutes}} phút kể từ khi được tạo',
    },
    timers: {
      firstResponse: 'Phản hồi đầu tiên',
      nextResponse: 'Phản hồi tiếp theo',
      resolution: 'Giải quyết',
    },
    owner: 'Người phụ trách: {{name}}',
    open: 'Mở ticket',
    noOwner: 'Chưa có người phụ trách',
    unknownOwner: 'Không rõ',
    test: {
      open: 'Mở cài đặt',
      title: 'Thông báo thử',
      content: {
        ticketCreated: 'Ticket mới sẽ được gửi vào đây.',
        ticketSlaBreached: 'Ticket quá hạn SLA sẽ được gửi vào đây.',
        ticketUnassigned:
          'Ticket chưa có ai nhận sau {{minutes}} phút kể từ khi được tạo sẽ được gửi vào đây.',
      },
    },
  },
};

export default viVN;
