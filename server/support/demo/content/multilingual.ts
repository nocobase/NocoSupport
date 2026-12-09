import type { DemoTicket } from './types.js';

// Historical conversations keep the recent-volume stories unchanged. Each customer's words and every Chinese
// translation are authored here; importing them needs neither a model nor a simulated translation run.
export const multilingualTickets: readonly DemoTicket[] = [
  {
    key: 'japaneseExport',
    company: 'haichuan',
    contact: 'luoting',
    language: 'ja-JP',
    source: 'slack',
    group: 'haichuanSlack',
    title: 'CSV エクスポートで日本語の列名が文字化けします',
    description:
      '注文一覧を CSV に出力して Excel で開くと、日本語の列名が文字化けします。文字コードの設定を確認できますか？',
    translation: {
      title: 'CSV 导出中的日文列名乱码',
      text: '将订单列表导出为 CSV 并用 Excel 打开后，日文列名出现乱码。可以帮忙检查字符编码设置吗？',
    },
    // Its title and opening as real runs of the shipped translation skill translated them, for a colleague reading
    // in these languages (Ollama deepseek-v4.1-flash, 2026-12-09).
    translatedInto: {
      'en-US': {
        title: {
          language: 'ja',
          requested: null,
          title: null,
          text: 'Japanese column names are garbled in the CSV export',
          model: 'ollama/deepseek-v4.1-flash',
        },
        opening: {
          language: 'ja',
          requested: null,
          title: null,
          text: 'When I export the order list to CSV and open it in Excel, the Japanese column names come out garbled. Could you check the character encoding settings?',
          model: 'ollama/deepseek-v4.1-flash',
        },
      },
    },
    // As the customer sent it, normal and untagged: its triage (`triages` below) sets the priority and tags.
    priority: 'normal',
    tags: [],
    owner: 'agentA',
    createdBy: 'agentB',
    createdHoursAgo: 216,
    steps: [
      {
        at: 1,
        kind: 'reply',
        text: '確認のため、問題が起きた CSV の最初の数行と Excel のバージョンを教えてください。',
        original: '为了核查，请提供出现问题的 CSV 前几行及 Excel 版本。',
      },
      {
        at: 2,
        kind: 'customer',
        text: 'Excel 2024 を使っています。同じファイルをテキストエディターで開くと、日本語は正しく表示されます。',
        translation:
          '我们使用 Excel 2024。同一个文件在文本编辑器中打开时，日文显示正常。',
        translatedInto: {
          'en-US': {
            language: 'ja',
            requested: null,
            title: null,
            text: 'I am using Excel 2024. When I open the same file in a text editor, the Japanese text displays correctly.',
            model: 'ollama/deepseek-v4.1-flash',
          },
        },
      },
      {
        at: 3,
        kind: 'reply',
        text: 'Excel の読み込み時の文字コードを調査しています。確認でき次第、このスレッドでご案内します。',
        original:
          '我们正在排查 Excel 导入时的字符编码，确认后会在此话题中告知。',
      },
    ],
    // What real runs of the shipped skills found on this ticket as it came in, replayed in an installation of its own
    // holding only what the story had by then (`pnpm nocobase app demo-replay`; Ollama deepseek-v4.1-flash,
    // 2026-12-08): its triage, set on it by the agent itself, its look for the same problem, which found none, and
    // its investigation.
    triages: [
      {
        at: 0.0032,
        priority: 'normal',
        tags: ['modeling'],
        reason:
          '客户反馈订单列表导出 CSV 用 Excel 打开时日文列名乱码，询问是否需要确认字符编码设置，属于单据字段与导入导出的问题，按一位用户受影响处理为普通优先。',
        model: 'ollama/deepseek-v4.1-flash',
        skillVersion: 'v1',
      },
    ],
    noSimilar: {
      at: 0.0042,
      compared: [
        'englishCurrencyExport',
        'importDateCheck',
        'formInvoiceExport',
        'spanishDateFilter',
        'logExportGap',
        'bulkImport',
        'inspectionField',
        'contractUnique',
        'reportPrint',
        'auditExport',
        'formDeviceImport',
        'signaturePrint',
        'refundProcess',
        'englishSlowBookings',
        'batchQueryDuplicates',
        'pointsRule',
        'photoUpload',
        'promoSync',
        'complianceReport',
        'dingtalkNotice',
        'germanRoleAccess',
        'ldapDepartment',
        'resaleQuestion',
        'teacherReset',
        'russianBackup',
        'pdfHeader',
        'v2License',
        'englishApiKeyRotation',
        'damengMigration',
        'storageSwitch',
        'englishHeicPhotos',
        'formUpgradeQuote',
        'stationScope',
        'approvalNotify',
        'englishIframeSignIn',
        'campusIsolation',
        'agentTaskStuck',
        'formLoginLocked',
        'wecomSso',
        'ldapDisabled',
      ],
      model: 'ollama/deepseek-v4.1-flash',
      skillVersion: 'v1',
    },
    investigation: {
      at: 0.0058,
      avoid: [
        '不要在未确认部署方式和版本前，让客户按某一代产品的操作步骤修改编码设置。',
        '不要承诺具体的修复或解决时间。',
      ],
      note: [
        '### 结论与状态',
        '客户需要确认注单导出 CSV 的字符编码设置，以解决用 Excel 打开时日文列名乱码的问题。知识库、其他工单与 GitHub 均未找到相关记录，原因尚未确认。',
        '',
        '### 已做的工作',
        '客户尚未做任何处理，团队也还没有采取行动。',
        '',
        '### 建议下一步',
        '1. 向客户确认部署方式（云版或私有部署）与当前版本号，据此排查导出编码设置。',
        '2. 请客户提供导出的 CSV 文件或用 Excel 打开时的截图，以便复现乱码情况。',
      ].join('\n'),
      sources: [
        { source: 'ticket', status: 'checked' },
        { source: 'companyTickets', status: 'checked' },
        { source: 'sameProblem', status: 'checked', count: 0 },
        { source: 'knowledge', status: 'checked', count: 0 },
        { source: 'tasks', status: 'skipped', reason: 'noLinkedTask' },
        { source: 'externalIssues', status: 'skipped', reason: 'noLinkedTask' },
        { source: 'githubIssues', status: 'checked', count: 0 },
        { source: 'codeAndReleases', status: 'checked', count: 0 },
      ],
      model: 'ollama/deepseek-v4.1-flash',
      skillVersion: 'v1',
    },
    // What a real run of the shipped brief skill wrote over this ticket's whole timeline, replayed in an
    // installation of its own holding the whole story (Ollama deepseek-v4.1-flash, 2026-12-08, skill v1).
    brief: {
      at: 3.3,
      summary:
        '客户导出 CSV 用 Excel 打开时日文列名乱码，需确认编码设置，现等团队答复。下一步：回复客户，说明已确认的编码设置，或请其提供部署方式与版本号。',
      model: 'ollama/deepseek-v4.1-flash',
      skillVersion: 'v1',
    },
  },
  {
    key: 'koreanNotifications',
    company: 'yunfan',
    contact: 'chensy',
    language: 'ko-KR',
    source: 'feishu',
    group: 'yunfanSupport',
    title: '승인 완료 알림이 도착하지 않습니다',
    description:
      '테스트 환경에서 승인은 완료되지만 담당자에게 알림이 오지 않습니다. 어떤 로그를 확인해야 하나요?',
    translation: {
      title: '审批完成通知未送达',
      text: '测试环境中审批已完成，但负责人没有收到通知。应该查看哪些日志？',
    },
    // Its title and opening as real runs of the shipped translation skill translated them, for a colleague reading
    // in these languages (Ollama deepseek-v4.1-flash, 2026-12-09).
    translatedInto: {
      'en-US': {
        title: {
          language: 'ko',
          requested: null,
          title: null,
          text: 'I am not receiving the approval completion notification.',
          model: 'ollama/deepseek-v4.1-flash',
        },
        opening: {
          language: 'ko',
          requested: null,
          title: null,
          text: 'In the test environment, the approval completes, but the assignee does not receive a notification. Which logs should I check?',
          model: 'ollama/deepseek-v4.1-flash',
        },
      },
      'ja-JP': {
        title: {
          language: 'ko',
          requested: null,
          title: null,
          text: '承認完了の通知が届きません',
          model: 'ollama/deepseek-v4.1-flash',
        },
        opening: {
          language: 'ko',
          requested: null,
          title: null,
          text: 'テスト環境では承認は完了しますが、担当者に通知が届きません。どのログを確認すればよいですか？',
          model: 'ollama/deepseek-v4.1-flash',
        },
      },
    },
    // As the customer sent it, normal and untagged: its triage (`triages` below) sets the priority and tags.
    priority: 'normal',
    tags: [],
    owner: 'admin',
    createdBy: 'agentA',
    // Opened last week; the customer followed up yesterday, so waiting has not already reached auto-close.
    createdHoursAgo: 192,
    steps: [
      {
        at: 1,
        kind: 'reply',
        text: '알림 수신자의 계정과 승인 완료 시간을 알려 주세요. 해당 시간대의 실행 기록을 확인하겠습니다.',
        original:
          '请提供通知接收人的账号和审批完成时间，我们会检查该时段的运行记录。',
      },
      {
        at: 170,
        kind: 'customer',
        text: '오늘 오전 10시에 완료한 건입니다. 계정 정보는 담당자가 확인한 뒤 보내겠습니다.',
        translation: '是今天上午十点完成的审批。负责人确认账号信息后会发来。',
        translatedInto: {
          'en-US': {
            language: 'ko',
            requested: null,
            title: null,
            text: 'This is the case that was completed at 10 a.m. today. The account information will be sent after the person in charge confirms it.',
            model: 'ollama/deepseek-v4.1-flash',
          },
          'ja-JP': {
            language: 'ko',
            requested: null,
            title: null,
            text: '本日午前10時に完了した件です。アカウント情報は担当者が確認したうえでお送りします。',
            model: 'ollama/deepseek-v4.1-flash',
          },
        },
      },
      {
        at: 171,
        kind: 'reply',
        text: '감사합니다. 계정 정보를 보내 주시면 수신 대상 설정을 함께 확인하겠습니다.',
        original: '谢谢，收到账号信息后我们会一同检查接收对象设置。',
      },
      { at: 171.1, kind: 'pause', substatus: 'waitingCustomer' },
    ],
    // What real runs of the shipped skills found on this ticket as it came in, replayed in an installation of its own
    // holding only what the story had by then (`pnpm nocobase app demo-replay`; Ollama deepseek-v4.1-flash,
    // 2026-12-08): its triage, set on it by the agent itself, its look for the same problem, which found none, though it was not sure of some, and
    // its investigation.
    triages: [
      {
        at: 0.0056,
        priority: 'normal',
        tags: ['workflow'],
        reason:
          '客户反馈测试环境中审批已完成但负责人收不到通知，询问应查看哪些日志，属于审批流通知问题，且影响仅限测试环境一人排查，定为中优先级。',
        model: 'ollama/deepseek-v4.1-flash',
        skillVersion: 'v1',
      },
    ],
    noSimilar: {
      at: 0.0075,
      compared: [
        'leaseReminder',
        'signaturePrint',
        'pointsRule',
        'dingtalkNotice',
        'approvalNotify',
        'scheduleTimezone',
        'smtpAuth',
        'trainingSlides',
        'tokenLifetime',
        'ipAllowlist',
        'partnerField',
        'gpsDrift',
        'excelEncoding',
        'japaneseExport',
        'auditExport',
        'englishCurrencyExport',
        'formDeviceImport',
        'refundProcess',
        'englishSlowBookings',
        'batchQueryDuplicates',
        'importDateCheck',
        'formInvoiceExport',
        'photoUpload',
        'promoSync',
        'complianceReport',
        'spanishDateFilter',
        'germanRoleAccess',
        'ldapDepartment',
        'resaleQuestion',
        'logExportGap',
        'teacherReset',
        'bulkImport',
        'russianBackup',
        'pdfHeader',
        'v2License',
        'englishApiKeyRotation',
        'inspectionField',
        'damengMigration',
        'storageSwitch',
        'englishHeicPhotos',
      ],
      model: 'ollama/deepseek-v4.1-flash',
      skillVersion: 'v1',
      unsure: {
        tickets: ['approvalNotify'],
        reason:
          '两张工单均为审批通过后指定接收人未收到通知；#20 已查明为收件人取错并修复，可作参考。',
        theme: '审批通过后通知未送达',
      },
    },
    investigation: {
      at: 0.0091,
      avoid: [
        '不要把尚未证实的通知链路故障说成已知问题或给出修复时间。',
        '不要只让客户查日志却不说明需要哪些环境与配置信息。',
        '不要因客户未说版本就直接假设为云版或某一代产品。',
      ],
      note: [
        '### 结论与状态',
        '客户在测试环境中审批已完成，但审批人收不到通知，想知道应查哪些日志。现有材料未找到同类问题、相关文章或代码线索，原因尚未确认。',
        '',
        '### 已做的工作',
        '客户尚未尝试任何操作；团队也还没有处理记录。',
        '',
        '### 建议下一步',
        '1. 向客户索取测试环境的部署方式、版本号，以及审批流配置和通知方式，并附上触发一次审批后的服务端日志。',
        '2. 按日志排查通知发送环节（消息队列、邮件或站内信通道）是否报错；目前没有对应文章或已知问题可依据，排查结论待补。',
      ].join('\n'),
      sources: [
        { source: 'ticket', status: 'checked' },
        { source: 'companyTickets', status: 'checked' },
        { source: 'sameProblem', status: 'checked', count: 0 },
        { source: 'knowledge', status: 'checked', count: 0 },
        { source: 'tasks', status: 'skipped', reason: 'noLinkedTask' },
        { source: 'externalIssues', status: 'skipped', reason: 'noLinkedTask' },
        { source: 'githubIssues', status: 'checked', count: 0 },
        { source: 'codeAndReleases', status: 'checked', count: 0 },
      ],
      model: 'ollama/deepseek-v4.1-flash',
      skillVersion: 'v1',
    },
    // What a real run of the shipped brief skill wrote over this ticket's whole timeline, replayed in an
    // installation of its own holding the whole story (Ollama deepseek-v4.1-flash, 2026-12-08, skill v1).
    brief: {
      at: 171.4,
      summary:
        '客户在测试环境审批完成后收不到通知，问该查哪些日志；团队已请其提供账号，客户称由负责人确认后再发，现等客户回复。下一步：等客户发来账号信息，再索要部署方式、版本号、通知配置和触发审批后的服务端日志。',
      model: 'ollama/deepseek-v4.1-flash',
      skillVersion: 'v1',
    },
  },
  {
    key: 'spanishDateFilter',
    company: 'xinghe',
    contact: 'hejing',
    language: 'es-ES',
    source: 'email',
    title: 'El filtro de fechas omite los pedidos del último día',
    description:
      'Al filtrar los pedidos de la semana, no aparecen los del domingo por la tarde. ¿Puede estar relacionado con la zona horaria?',
    translation: {
      title: '日期筛选遗漏最后一天的订单',
      text: '筛选本周订单时，周日下午的订单没有显示。这会与时区有关吗？',
    },
    // Its title and opening as real runs of the shipped translation skill translated them, for a colleague reading
    // in these languages (Ollama deepseek-v4.1-flash, 2026-12-09).
    translatedInto: {
      'en-US': {
        title: {
          language: 'es',
          requested: null,
          title: null,
          text: 'The date filter skips orders from the last day',
          model: 'ollama/deepseek-v4.1-flash',
        },
        opening: {
          language: 'es',
          requested: null,
          title: null,
          text: "When filtering the week's orders, Sunday afternoon's don't appear. Could this be related to the time zone?",
          model: 'ollama/deepseek-v4.1-flash',
        },
      },
      'ja-JP': {
        title: {
          language: 'es',
          requested: null,
          title: null,
          text: '日付フィルターが最終日の注文を除外しています',
          model: 'ollama/deepseek-v4.1-flash',
        },
        opening: {
          language: 'es',
          requested: null,
          title: null,
          text: '週の注文をフィルターすると、日曜日の午後の注文が表示されません。タイムゾーンに関係している可能性はありますか？',
          model: 'ollama/deepseek-v4.1-flash',
        },
      },
    },
    // As the customer sent it, normal and untagged: its triage (`triages` below) sets the priority and tags.
    priority: 'normal',
    tags: [],
    owner: 'agentB',
    createdBy: 'agentB',
    createdHoursAgo: 264,
    steps: [
      {
        at: 1,
        kind: 'reply',
        text: 'Revise la zona horaria utilizada por el filtro y el límite de fin del intervalo. Envíenos un ejemplo sin datos personales.',
        original:
          '请检查筛选使用的时区和区间结束边界，并发送一个不含个人数据的示例。',
      },
      {
        at: 2,
        kind: 'customer',
        viaMail: true,
        text: 'El límite estaba fijado a las 00:00 del domingo. Al usar el lunes como límite exclusivo, aparecen todos los pedidos. ¡Gracias!',
        translation:
          '结束边界原来设置在周日零点。改为周一作为不包含的结束边界后，所有订单都显示了。谢谢！',
        translatedInto: {
          'en-US': {
            language: 'es',
            requested: null,
            title: null,
            text: 'The limit was set to 00:00 on Sunday. By using Monday as the exclusive limit, all orders appear. Thanks!',
            model: 'ollama/deepseek-v4.1-flash',
          },
          'ja-JP': {
            language: 'es',
            requested: null,
            title: null,
            text: '上限は日曜日の00:00に設定されていました。月曜日を排他的な上限として使用すると、すべての注文が表示されます。ありがとうございます！',
            model: 'ollama/deepseek-v4.1-flash',
          },
        },
      },
      {
        at: 3,
        kind: 'reply',
        text: 'Perfecto, dejamos documentado el intervalo corregido. Daremos esta consulta por resuelta.',
        original: '好的，我们已记录修正后的区间设置，这个问题将标记为已解决。',
      },
      { at: 3.1, kind: 'complete', substatus: 'resolved' },
    ],
    // What real runs of the shipped skills found on this ticket as it came in, replayed in an installation of its own
    // holding only what the story had by then (`pnpm nocobase app demo-replay`; Ollama deepseek-v4.1-flash,
    // 2026-12-08): its triage, set on it by the agent itself, its look for the same problem, which found none, and
    // its investigation.
    triages: [
      {
        at: 0.0022,
        priority: 'normal',
        tags: ['modeling'],
        reason:
          '客户反映按周筛选订单时漏掉周日下午的单据，并怀疑与时区有关，属于单个数据筛选/字段问题，可用手动核对等变通方式，按正常处理。',
        model: 'ollama/deepseek-v4.1-flash',
        skillVersion: 'v1',
      },
    ],
    noSimilar: {
      at: 0.0033,
      compared: [
        'bulkImport',
        'inspectionField',
        'contractUnique',
        'reportPrint',
        'sdkLargeUpload',
        'oracleTimeout',
        'dingtalkNotice',
        'germanRoleAccess',
        'ldapDepartment',
        'resaleQuestion',
        'logExportGap',
        'teacherReset',
        'russianBackup',
        'pdfHeader',
        'v2License',
        'englishApiKeyRotation',
        'damengMigration',
        'storageSwitch',
        'englishHeicPhotos',
        'formUpgradeQuote',
        'stationScope',
        'approvalNotify',
        'englishIframeSignIn',
        'campusIsolation',
        'agentTaskStuck',
        'formLoginLocked',
        'wecomSso',
        'ldapDisabled',
        'scheduleTimezone',
        'upgradeGate',
        'offlineUpgrade',
        'qrPrint',
        'smtpAuth',
        'storeScope',
        'studioForClient',
        'studioOnboarding',
        'printTemplate',
      ],
      model: 'ollama/deepseek-v4.1-flash',
      skillVersion: 'v1',
    },
    investigation: {
      at: 0.0047,
      avoid: [],
      note: [
        '### 结论与状态',
        '客户希望周日下午的订单能在按周筛选时出现；目前无同类工单、无相关任务，也无 GitHub 问题、发布或代码可参照，原因尚未确认。',
        '',
        '### 已做的工作',
        '客户尚未尝试其他操作；团队也还没有做任何处理。',
        '',
        '### 建议下一步',
        '先向客户确认部署方式与版本号，并请其提供筛选的具体日期范围与一条缺失订单的编号，以便复现。',
        '按专业版技术支持在工作日的远程方式跟进该问题。',
      ].join('\n'),
      sources: [
        { source: 'ticket', status: 'checked' },
        { source: 'companyTickets', status: 'checked' },
        { source: 'sameProblem', status: 'checked', count: 0 },
        { source: 'knowledge', status: 'checked', count: 2 },
        { source: 'tasks', status: 'skipped', reason: 'noLinkedTask' },
        { source: 'externalIssues', status: 'skipped', reason: 'noLinkedTask' },
        { source: 'githubIssues', status: 'checked', count: 0 },
        { source: 'codeAndReleases', status: 'checked', count: 0 },
      ],
      model: 'ollama/deepseek-v4.1-flash',
      skillVersion: 'v1',
    },
    // What a real run of the shipped brief skill wrote over this ticket's whole timeline, replayed in an
    // installation of its own holding the whole story (Ollama deepseek-v4.1-flash, 2026-12-08, skill v1).
    brief: {
      at: 3.4,
      summary:
        '客户按周筛选订单时周日订单缺失，已自行发现是结束界限设在周日00:00并解决。工单已解决，无需下一步。',
      model: 'ollama/deepseek-v4.1-flash',
      skillVersion: 'v1',
    },
  },
  {
    key: 'germanRoleAccess',
    company: 'dingxin',
    contact: 'jonas',
    language: 'de-DE',
    source: 'whatsapp',
    group: 'jonasWhatsapp',
    title: 'Eine zusätzliche Rolle zeigt unerwartet weitere Aufträge',
    description:
      'Nach der Zuweisung einer zweiten Rolle sieht ein Mitarbeiter mehr Aufträge als erwartet. Können Sie uns beim Prüfen der geerbten Berechtigungen helfen?',
    translation: {
      title: '额外角色意外扩大订单可见范围',
      text: '分配第二个角色后，一位同事能看到超出预期的订单。可以协助检查继承的权限吗？',
    },
    // Its title and opening as real runs of the shipped translation skill translated them, for a colleague reading
    // in these languages (Ollama deepseek-v4.1-flash, 2026-12-09).
    translatedInto: {
      'en-US': {
        title: {
          language: 'de',
          requested: null,
          title: null,
          text: 'An additional role unexpectedly shows further orders',
          model: 'ollama/deepseek-v4.1-flash',
        },
        opening: {
          language: 'de',
          requested: null,
          title: null,
          text: 'After assigning a second role, an employee sees more orders than expected. Can you help us check the inherited permissions?',
          model: 'ollama/deepseek-v4.1-flash',
        },
      },
      'ja-JP': {
        title: {
          language: 'de',
          requested: null,
          title: null,
          text: '追加のロールで予期せずさらに多くの注文が表示される',
          model: 'ollama/deepseek-v4.1-flash',
        },
        opening: {
          language: 'de',
          requested: null,
          title: null,
          text: '2つ目のロールを割り当てた後、従業員に想定より多くの注文が表示されます。継承された権限の確認をお手伝いいただけますか？',
          model: 'ollama/deepseek-v4.1-flash',
        },
      },
    },
    // As the customer sent it, normal and untagged: its triage (`triages` below) sets the priority and tags.
    priority: 'normal',
    tags: [],
    owner: null,
    createdBy: 'agentA',
    createdHoursAgo: 288,
    steps: [
      { at: 0.5, kind: 'assign', to: 'agentB' },
      {
        at: 1,
        kind: 'reply',
        text: 'Bitte prüfen Sie alle zugewiesenen Rollen und deren Datenbereiche. Wir vergleichen die wirksamen Freigaben mit der gewünschten Sichtbarkeit.',
        original:
          '请检查所有已分配角色及其数据范围，我们会对比有效授权与预期可见范围。',
      },
      {
        at: 2,
        kind: 'customer',
        text: 'Die zweite Rolle enthält tatsächlich einen größeren Datenbereich. Wir möchten beide Rollen behalten und die Freigaben gezielt anpassen.',
        translation:
          '第二个角色确实包含更大的数据范围。我们希望保留两个角色，并有针对性地调整授权。',
        translatedInto: {
          'en-US': {
            language: 'de',
            requested: null,
            title: null,
            text: 'The second role actually contains a larger data scope. We would like to keep both roles and adjust the permissions in a targeted way.',
            model: 'ollama/deepseek-v4.1-flash',
          },
          'ja-JP': {
            language: 'de',
            requested: null,
            title: null,
            text: '2番目のロールには実際により大きなデータ範囲が含まれています。両方のロールを維持し、権限を個別に調整したいと考えています。',
            model: 'ollama/deepseek-v4.1-flash',
          },
        },
      },
      {
        at: 3,
        kind: 'reply',
        text: 'Wir prüfen die betroffenen Freigaben und bereiten einen Vorschlag zur Anpassung vor.',
        original: '我们正在检查相关授权，并准备调整建议。',
      },
    ],
    // What real runs of the shipped skills found on this ticket as it came in, replayed in an installation of its own
    // holding only what the story had by then (`pnpm nocobase app demo-replay`; Ollama deepseek-v4.1-flash,
    // 2026-12-08): its triage, set on it by the agent itself, its look for the same problem, which found none, and
    // its investigation.
    triages: [
      {
        at: 0.0024,
        priority: 'normal',
        tags: ['permission'],
        reason:
          '客户为一名员工分配第二个角色后，该员工看到超出预期的订单，请求协助检查继承的权限；这属于角色与数据范围权限问题，仅一人受影响且无业务中断迹象。',
        model: 'ollama/deepseek-v4.1-flash',
        skillVersion: 'v1',
      },
    ],
    noSimilar: {
      at: 0.0032,
      compared: [
        'stationScope',
        'campusIsolation',
        'ldapDisabled',
        'storeScope',
        'ldapDepartment',
        'resaleQuestion',
        'logExportGap',
        'teacherReset',
        'bulkImport',
        'russianBackup',
        'pdfHeader',
        'v2License',
        'englishApiKeyRotation',
        'inspectionField',
        'damengMigration',
        'storageSwitch',
        'englishHeicPhotos',
        'formUpgradeQuote',
        'contractUnique',
        'approvalNotify',
        'englishIframeSignIn',
        'agentTaskStuck',
        'reportPrint',
        'formLoginLocked',
        'wecomSso',
        'scheduleTimezone',
        'upgradeGate',
        'offlineUpgrade',
        'qrPrint',
        'smtpAuth',
        'sdkLargeUpload',
        'studioForClient',
        'oracleTimeout',
        'studioOnboarding',
        'printTemplate',
        'migrationPlan',
      ],
      model: 'ollama/deepseek-v4.1-flash',
      skillVersion: 'v1',
    },
    investigation: {
      at: 0.0045,
      avoid: [
        '不要因为客户没有说明部署方式或版本，就先索要这些信息再回答；这是权限设置问题，文章已给出做法。',
        '不要把“多个角色权限取并集”当成缺陷或承诺修复。',
        '不要承诺首次响应或解决的具体时间。',
      ],
      note: [
        '### 结论与状态',
        '客户需要确认新分配的第二角色是否让该员工获得了额外可见的订单；这属于多角色权限取并集的正常现象，可用字段权限文章中的方法排查并调整。',
        '',
        '### 已做的工作',
        '客户尚未做任何排查；团队也尚无动作。',
        '',
        '### 相关信息',
        '- “如何设置字段权限：让某个角色看不到或不能导出指定字段” 说明一个用户有多个角色时权限取并集，需检查该员工是否被同时分配了能查看这些订单的角色，并可按角色设置字段权限。',
        '',
        '### 建议下一步',
        '- 按上述字段权限文章确认该员工被分配的全部角色，判断哪个角色带来了额外可见的订单。',
        '- 按文章步骤在“角色与权限”中为该角色取消对应单据或字段的查看权限并保存，保存后立即生效。',
        '- 如需进一步核对，请客户提供该员工当前的角色列表和看到的额外订单示例。',
      ].join('\n'),
      sources: [
        { source: 'ticket', status: 'checked' },
        { source: 'companyTickets', status: 'checked' },
        { source: 'sameProblem', status: 'checked', count: 0 },
        { source: 'knowledge', status: 'checked', count: 2 },
        { source: 'tasks', status: 'skipped', reason: 'noLinkedTask' },
        { source: 'externalIssues', status: 'skipped', reason: 'noLinkedTask' },
        { source: 'githubIssues', status: 'skipped', reason: 'notBug' },
        { source: 'codeAndReleases', status: 'skipped', reason: 'notBug' },
      ],
      model: 'ollama/deepseek-v4.1-flash',
      skillVersion: 'v1',
    },
    // What a real run of the shipped brief skill wrote over this ticket's whole timeline, replayed in an
    // installation of its own holding the whole story (Ollama deepseek-v4.1-flash, 2026-12-08, skill v1).
    brief: {
      at: 3.3,
      summary:
        '客户要保留两个角色并调整权限，团队答应给出调整方案，目前等团队回复。下一步：回复说明按角色调整字段权限的做法，并请客户提供角色列表和多余订单示例。',
      model: 'ollama/deepseek-v4.1-flash',
      skillVersion: 'v1',
    },
  },
  {
    key: 'russianBackup',
    company: 'xinghe',
    contact: 'yangfan',
    language: 'ru-RU',
    source: 'slack',
    group: 'xingheSlack',
    title: 'Нужна проверка резервной копии перед обновлением',
    description:
      'Планируем обновить тестовую среду Perchwood ERP. Как убедиться, что резервная копия базы данных и файлов пригодна для восстановления?',
    translation: {
      title: '升级前需要检查备份',
      text: '我们计划升级栖木 ERP 测试环境。如何确认数据库和文件备份可以用于恢复？',
    },
    // Its title and opening as real runs of the shipped translation skill translated them, for a colleague reading
    // in these languages (Ollama deepseek-v4.1-flash, 2026-12-09).
    translatedInto: {
      'en-US': {
        title: {
          language: 'ru',
          requested: null,
          title: null,
          text: 'Backup verification is needed before the update',
          model: 'ollama/deepseek-v4.1-flash',
        },
        opening: {
          language: 'ru',
          requested: null,
          title: null,
          text: 'We are planning to update the Perchwood ERP test environment. How can we make sure that the backup of the database and files is suitable for recovery?',
          model: 'ollama/deepseek-v4.1-flash',
        },
      },
      'ja-JP': {
        title: {
          language: 'ru',
          requested: null,
          title: null,
          text: 'アップデート前のバックアップの確認が必要です',
          model: 'ollama/deepseek-v4.1-flash',
        },
        opening: {
          language: 'ru',
          requested: null,
          title: null,
          text: 'Perchwood ERP のテスト環境をアップデートする予定です。データベースとファイルのバックアップが復元に使用できることをどのように確認すればよいですか？',
          model: 'ollama/deepseek-v4.1-flash',
        },
      },
    },
    // As the customer sent it, normal and untagged: its triage (`triages` below) sets the priority and tags.
    priority: 'normal',
    tags: [],
    owner: 'agentB',
    createdBy: 'agentB',
    createdHoursAgo: 312,
    steps: [
      {
        at: 1,
        kind: 'reply',
        text: 'Проверьте восстановление базы и файлов в отдельной тестовой среде с той же версией приложения. Сохраните также конфигурацию.',
        original:
          '请在应用版本相同的独立测试环境中验证数据库和文件恢复，同时保留配置。',
      },
      {
        at: 2,
        kind: 'customer',
        text: 'Пробное восстановление прошло успешно, вложения открываются. Дополнительная помощь не нужна.',
        translation: '恢复演练已成功，附件可以打开，无需进一步协助。',
        translatedInto: {
          'en-US': {
            language: 'ru',
            requested: null,
            title: null,
            text: 'The test restore was successful, the attachments open. No further assistance is needed.',
            model: 'ollama/deepseek-v4.1-flash',
          },
          'ja-JP': {
            language: 'ru',
            requested: null,
            title: null,
            text: '試験的な復元は成功し、添付ファイルも開けます。追加のサポートは不要です。',
            model: 'ollama/deepseek-v4.1-flash',
          },
        },
      },
      {
        at: 3,
        kind: 'reply',
        text: 'Спасибо за подтверждение. Закрываем обращение; при новых вопросах можно создать другое.',
        original: '感谢确认，此工单将关闭；如有新问题可以另建工单。',
      },
      { at: 3.1, kind: 'complete', substatus: 'closed' },
    ],
    // What real runs of the shipped skills found on this ticket as it came in, replayed in an installation of its own
    // holding only what the story had by then (`pnpm nocobase app demo-replay`; Ollama deepseek-v4.1-flash,
    // 2026-12-08): its triage, set on it by the agent itself, its look for the same problem, which found none, and
    // its investigation.
    triages: [
      {
        at: 0.003,
        priority: 'low',
        tags: ['deploy'],
        reason:
          '客户询问在升级前如何验证数据库和文件的备份可用于恢复，属于安装部署与升级方面的咨询，因此优先级为低。',
        model: 'ollama/deepseek-v4.1-flash',
        skillVersion: 'v1',
      },
    ],
    noSimilar: {
      at: 0.0048,
      compared: [
        'damengMigration',
        'storageSwitch',
        'upgradeGate',
        'offlineUpgrade',
        'migrationPlan',
        'pdfHeader',
        'v2License',
        'englishApiKeyRotation',
        'inspectionField',
        'englishHeicPhotos',
        'formUpgradeQuote',
        'stationScope',
        'contractUnique',
        'approvalNotify',
        'englishIframeSignIn',
        'campusIsolation',
        'agentTaskStuck',
        'reportPrint',
        'formLoginLocked',
        'wecomSso',
        'ldapDisabled',
        'scheduleTimezone',
        'qrPrint',
        'smtpAuth',
        'storeScope',
        'sdkLargeUpload',
        'studioForClient',
        'oracleTimeout',
        'studioOnboarding',
        'printTemplate',
      ],
      model: 'ollama/deepseek-v4.1-flash',
      skillVersion: 'v1',
    },
    investigation: {
      at: 0.0066,
      avoid: [
        '不要因为这是测试环境的备份验证就跳过完整备份三项内容的要求。',
        '不要承诺具体何时完成校验或升级；本工单为低优先级，服务说明只给了首次响应时限。',
        '不要凭猜测说备份可用；未经恢复演练验证前，不能保证可以恢复。',
      ],
      note: [
        '### 结论与状态',
        '客户想知道升级前如何确认数据库和文件的备份可用于恢复，这属于私有部署版的标准备份与恢复流程，知识库文章已覆盖。请按备份与恢复文章指导客户在测试环境做恢复演练。',
        '',
        '### 已做的工作',
        '客户尚未尝试任何操作，团队也还没有做任何处理。',
        '',
        '### 相关信息',
        '- “私有部署版的备份与恢复” 说明了完整备份包含数据库、附件目录和配置文件三部分，并建议每季度在测试环境做一次恢复演练，以确认备份可用。',
        '- “内网（离线）环境的部署、升级与授权激活” 要求在升级前按备份与恢复文章做好完整备份，先在测试环境升级并验证，然后再升级正式环境。',
        '',
        '### 建议下一步',
        '1. 按备份与恢复文章，向客户说明完整备份的三项内容，并建议在测试环境做一次恢复演练，演练时先停止服务，再恢复数据库和附件目录，然后启动核对。',
        '2. 按内网部署升级文章，提醒客户升级前完成完整备份，并先在测试环境验证。',
      ].join('\n'),
      sources: [
        { source: 'ticket', status: 'checked' },
        { source: 'companyTickets', status: 'checked' },
        { source: 'sameProblem', status: 'checked', count: 0 },
        { source: 'knowledge', status: 'checked', count: 4 },
        { source: 'tasks', status: 'skipped', reason: 'noLinkedTask' },
        { source: 'externalIssues', status: 'skipped', reason: 'noLinkedTask' },
        { source: 'githubIssues', status: 'skipped', reason: 'notBug' },
        { source: 'codeAndReleases', status: 'skipped', reason: 'notBug' },
      ],
      model: 'ollama/deepseek-v4.1-flash',
      skillVersion: 'v1',
    },
    // What a real run of the shipped brief skill wrote over this ticket's whole timeline, replayed in an
    // installation of its own holding the whole story (Ollama deepseek-v4.1-flash, 2026-12-08, skill v1).
    brief: {
      at: 3.4,
      summary: '客户已成功完成备份恢复演练并说明无需进一步帮助，工单已关闭。',
      model: 'ollama/deepseek-v4.1-flash',
      skillVersion: 'v1',
    },
  },
  {
    key: 'englishCurrencyExport',
    company: 'haichuan',
    contact: 'emily',
    language: 'en-US',
    source: 'slack',
    group: 'haichuanSlack',
    title: 'Purchase order export leaves out the currency of SGD orders',
    description:
      'When we export purchase orders to Excel, the amount column is there but the currency is empty for every order placed in SGD. Our finance team in Singapore needs it to reconcile. Is a setting missing?',
    translation: {
      title: '采购订单导出缺少新元订单的币种',
      text: '把采购订单导出到 Excel 时，金额列有数据，但所有以新元下单的订单币种都是空的。新加坡的财务团队对账需要这一列。是少了什么设置吗？',
    },
    // Its title and opening as real runs of the shipped translation skill translated them, for a colleague reading
    // in these languages (Ollama deepseek-v4.1-flash, 2026-12-09).
    translatedInto: {
      'ja-JP': {
        title: {
          language: 'en',
          requested: null,
          title: null,
          text: '購買発注のエクスポートで、SGD建て注文の通貨が出力されません',
          model: 'ollama/deepseek-v4.1-flash',
        },
        opening: {
          language: 'en',
          requested: null,
          title: null,
          text: '発注書をExcelにエクスポートすると、金額列はありますが、SGDで発注されたすべての注文で通貨が空欄になります。シンガポールの財務チームが照合に必要としています。何か設定が不足しているのでしょうか？',
          model: 'ollama/deepseek-v4.1-flash',
        },
      },
    },
    // As the customer sent it, normal and untagged: its triage (`triages` below) sets the priority and tags.
    priority: 'normal',
    tags: [],
    owner: 'agentA',
    createdBy: 'agentA',
    createdHoursAgo: 228,
    steps: [
      {
        at: 1,
        kind: 'reply',
        text: 'Thanks, Emily. Could you tell us which page you export from and share one SGD order number? We will compare it with an order in CNY.',
        original:
          '谢谢 Emily。请告诉我们是从哪个页面导出的，并提供一个新元订单的编号，我们会和人民币订单对比一下。',
      },
      {
        at: 3,
        kind: 'customer',
        text: 'It is the Purchase Orders page, order PO-24-1187. CNY orders show “CNY” in the export as expected.',
        translation:
          '是采购订单页面，订单号 PO-24-1187。人民币订单在导出中会正常显示 “CNY”。',
        translatedInto: {
          'ja-JP': {
            language: 'en',
            requested: null,
            title: null,
            text: '購入注文ページ、注文PO-24-1187です。CNYの注文は、エクスポートで期待どおり「CNY」と表示されています。',
            model: 'ollama/deepseek-v4.1-flash',
          },
        },
      },
      {
        at: 4,
        kind: 'reply',
        text: 'We can reproduce it: orders created through the Singapore import keep the currency in another field, which the export does not read yet. We are preparing a fix and will update this thread.',
        original:
          '我们复现了这个问题：通过新加坡导入创建的订单把币种存在另一个字段里，导出暂时没有读取它。我们正在准备修复，会在这个话题里同步进展。',
      },
    ],
    // What real runs of the shipped skills found on this ticket as it came in, replayed in an installation of its own
    // holding only what the story had by then (`pnpm nocobase app demo-replay`; Ollama deepseek-v4.1-flash,
    // 2026-12-08): its triage, set on it by the agent itself, its look for the same problem, which found none, and
    // its investigation.
    triages: [
      {
        at: 0.0027,
        priority: 'normal',
        tags: ['modeling'],
        reason:
          '客户反馈导出采购订单时，SGD 订单的币别列为空，属于单据字段与导入导出问题，影响一个团队使用但有导出外的方式核对，按“一般”处理。',
        model: 'ollama/deepseek-v4.1-flash',
        skillVersion: 'v1',
      },
    ],
    noSimilar: {
      at: 0.0035,
      compared: [
        'importDateCheck',
        'formInvoiceExport',
        'spanishDateFilter',
        'logExportGap',
        'bulkImport',
        'inspectionField',
        'contractUnique',
        'reportPrint',
        'formDeviceImport',
        'signaturePrint',
        'refundProcess',
        'englishSlowBookings',
        'batchQueryDuplicates',
        'pointsRule',
        'photoUpload',
        'promoSync',
        'complianceReport',
        'dingtalkNotice',
        'germanRoleAccess',
        'ldapDepartment',
        'resaleQuestion',
        'teacherReset',
        'russianBackup',
        'pdfHeader',
        'v2License',
        'englishApiKeyRotation',
        'damengMigration',
        'storageSwitch',
        'englishHeicPhotos',
        'formUpgradeQuote',
        'stationScope',
        'approvalNotify',
        'englishIframeSignIn',
        'campusIsolation',
        'agentTaskStuck',
        'formLoginLocked',
        'wecomSso',
        'ldapDisabled',
        'scheduleTimezone',
        'upgradeGate',
      ],
      model: 'ollama/deepseek-v4.1-flash',
      skillVersion: 'v1',
    },
    investigation: {
      at: 0.0048,
      avoid: [
        '不要把采购订单导出缺少币种断定成产品缺陷或承诺修复时间。',
        '不要向客户索要其已购买的服务版本，工单里已有服务信息。',
      ],
      note: [
        '### 结论与状态',
        '客户需要采购订单导出 Excel 时带上 SGD 订单的币种，以便新加坡财务对账。现有材料未找到该问题的已知原因、相关工单或文章，排查尚无结论。',
        '',
        '### 已做的工作',
        '客户尚未说明自己已做过什么尝试，目前团队也还没有任何处理记录。',
        '',
        '### 建议下一步',
        '1. 向客户确认使用的是云版还是私有部署版、栖木 ERP 的版本号，以及导出操作路径，并索取一份不含敏感数据的导出样例与对应订单号，用于复现币种为空的现象。',
        '2. 按复现结果检查币种字段在采购订单与导出模板之间的映射配置，确认是否为该客户环境中的配置差异。',
      ].join('\n'),
      sources: [
        { source: 'ticket', status: 'checked' },
        { source: 'companyTickets', status: 'checked' },
        { source: 'sameProblem', status: 'checked', count: 0 },
        { source: 'knowledge', status: 'checked', count: 0 },
        { source: 'tasks', status: 'skipped', reason: 'noLinkedTask' },
        { source: 'externalIssues', status: 'skipped', reason: 'noLinkedTask' },
        { source: 'githubIssues', status: 'checked', count: 0 },
        { source: 'codeAndReleases', status: 'checked', count: 0 },
      ],
      model: 'ollama/deepseek-v4.1-flash',
      skillVersion: 'v1',
    },
    // What a real run of the shipped brief skill wrote over this ticket's whole timeline, replayed in an
    // installation of its own holding the whole story (Ollama deepseek-v4.1-flash, 2026-12-08, skill v1).
    brief: {
      at: 4.3,
      summary:
        '客户需要采购订单导出 Excel 时带上 SGD 订单的币种以便对账；团队已回复称正在准备修复，尚未告知版本或时间。下一步：开任务跟进修复并回复客户。',
      model: 'ollama/deepseek-v4.1-flash',
      skillVersion: 'v1',
    },
  },
  {
    key: 'englishApiKeyRotation',
    company: 'kangrui',
    contact: 'zhaoxue',
    language: 'en-US',
    source: 'email',
    title: 'Our integration gets 401 after we rotated the API key',
    description:
      'Our quality system calls your API every hour. Since we created a new API key yesterday and removed the old one, every call returns 401 Unauthorized. The new key is set in the integration. What else should we check?',
    translation: {
      title: '轮换 API 密钥后集成返回 401',
      text: '我们的质量系统每小时调用一次你们的 API。昨天新建了一个 API 密钥并删除了旧的，之后每次调用都返回 401 Unauthorized。集成里已经填了新密钥，还需要检查什么？',
    },
    // Its title and opening as real runs of the shipped translation skill translated them, for a colleague reading
    // in these languages (Ollama deepseek-v4.1-flash, 2026-12-09).
    translatedInto: {
      'ja-JP': {
        title: {
          language: 'en',
          requested: null,
          title: null,
          text: 'APIキーをローテーションした後、当社の連携で401が発生します。',
          model: 'ollama/deepseek-v4.1-flash',
        },
        opening: {
          language: 'en',
          requested: null,
          title: null,
          text: '当社の品質システムは毎時御社のAPIを呼び出しています。昨日新しいAPIキーを作成し、古いものを削除して以来、すべての呼び出しが401 Unauthorizedを返します。新しいキーは連携に設定済みです。他に何を確認すべきでしょうか。',
          model: 'ollama/deepseek-v4.1-flash',
        },
      },
    },
    // As the customer sent it, normal and untagged: its triage (`triages` below) sets the priority and tags.
    priority: 'normal',
    tags: [],
    owner: 'agentB',
    createdBy: 'agentB',
    createdHoursAgo: 336,
    steps: [
      {
        at: 1,
        kind: 'reply',
        text: 'Please check that the key is sent in the x-api-key header, not as a Bearer token, and that the integration was restarted after the change. A key is shown only once when it is created, so a copy with a missing character also fails.',
        original:
          '请确认密钥是放在 x-api-key 请求头里发送的，而不是作为 Bearer 令牌，并且修改后集成已重启。密钥只在创建时显示一次，少复制一个字符也会失败。',
      },
      {
        at: 5,
        kind: 'customer',
        viaMail: true,
        text: 'You were right: the integration still cached the old key until we restarted it. Calls succeed now. Thank you for the quick help!',
        translation:
          '你们说得对：集成在重启前一直缓存着旧密钥。现在调用都成功了，感谢快速协助！',
        translatedInto: {
          'ja-JP': {
            language: 'en',
            requested: null,
            title: null,
            text: 'ご指摘のとおりでした。統合機能は再起動するまで古いキーをキャッシュしたままでした。今は呼び出しが成功しています。迅速なご対応ありがとうございました！',
            model: 'ollama/deepseek-v4.1-flash',
          },
        },
      },
      {
        at: 6,
        kind: 'reply',
        text: 'Glad it works again. We will mark this request as resolved.',
        original: '很高兴恢复正常了，这个问题我们会标记为已解决。',
      },
      { at: 6.1, kind: 'complete', substatus: 'resolved' },
    ],
    // What real runs of the shipped skills found on this ticket as it came in, replayed in an installation of its own
    // holding only what the story had by then (`pnpm nocobase app demo-replay`; Ollama deepseek-v4.1-flash,
    // 2026-12-08): its triage, set on it by the agent itself, its look for the same problem, which found none, and
    // its investigation.
    triages: [
      {
        at: 0.0026,
        priority: 'normal',
        tags: ['auth', 'datasource'],
        reason:
          '客户轮换 API Key 后外部质量系统的接口调用全部返回 401，属于认证登录与系统对接问题，目前描述的是单个集成受影响且有可排查的途径。',
        model: 'ollama/deepseek-v4.1-flash',
        skillVersion: 'v1',
      },
    ],
    noSimilar: {
      at: 0.0031,
      compared: [
        'englishIframeSignIn',
        'formLoginLocked',
        'wecomSso',
        'ldapDisabled',
        'oracleTimeout',
        'inspectionField',
        'damengMigration',
        'storageSwitch',
        'englishHeicPhotos',
        'formUpgradeQuote',
        'stationScope',
        'contractUnique',
        'approvalNotify',
        'campusIsolation',
        'agentTaskStuck',
        'reportPrint',
        'scheduleTimezone',
        'upgradeGate',
        'offlineUpgrade',
        'qrPrint',
        'smtpAuth',
        'storeScope',
        'sdkLargeUpload',
        'studioForClient',
        'studioOnboarding',
        'printTemplate',
        'migrationPlan',
      ],
      model: 'ollama/deepseek-v4.1-flash',
      skillVersion: 'v1',
    },
    investigation: {
      at: 0.0043,
      avoid: [
        '不要向客户索要其已说明的部署方式或版本号。',
        '不要承诺具体修复时间；客户只说每小时轮询失败，并未给出等待时限。',
      ],
      note: [
        '### 结论与状态',
        '客户希望新 API 密钥能正常调用接口，目前尚未定位原因，也还没有可以给出的排查结论。',
        '',
        '### 已做的工作',
        '客户已自行创建新密钥、删除旧密钥并在集成中替换为新的密钥。团队尚未做任何处理。',
        '',
        '### 建议下一步',
        '1. 请客户确认新密钥已启用且具备调用该接口所需的权限，并核对集成中是否留有旧密钥的缓存或重复配置。',
        '2. 请客户提供一次完整请求的时间、请求地址与返回内容，以便进一步排查。',
      ].join('\n'),
      sources: [
        { source: 'ticket', status: 'checked' },
        { source: 'companyTickets', status: 'checked' },
        { source: 'sameProblem', status: 'checked', count: 0 },
        { source: 'knowledge', status: 'checked', count: 0 },
        { source: 'tasks', status: 'skipped', reason: 'noLinkedTask' },
        { source: 'externalIssues', status: 'skipped', reason: 'noLinkedTask' },
        { source: 'githubIssues', status: 'skipped', reason: 'notBug' },
        { source: 'codeAndReleases', status: 'skipped', reason: 'notBug' },
      ],
      model: 'ollama/deepseek-v4.1-flash',
      skillVersion: 'v1',
    },
    // What a real run of the shipped brief skill wrote over this ticket's whole timeline, replayed in an
    // installation of its own holding the whole story (Ollama deepseek-v4.1-flash, 2026-12-08, skill v1).
    brief: {
      at: 6.4,
      summary:
        '客户换新 API 密钥后调用返回 401，已于重启集成后恢复正常，工单已完结。',
      model: 'ollama/deepseek-v4.1-flash',
      skillVersion: 'v1',
    },
  },
  {
    key: 'englishSlowBookings',
    company: 'yuelai',
    contact: 'weiqiming',
    language: 'en-US',
    source: 'discord',
    group: 'yuelaiDiscord',
    title: 'The bookings list takes over ten seconds to open',
    description:
      'Our bookings list now holds about 200,000 records, and opening it or changing the date filter takes more than ten seconds at the front desk. How can we make it faster?',
    translation: {
      title: '预订列表打开超过十秒',
      text: '我们的预订列表现在大约有 20 万条记录，前台打开列表或修改日期筛选要十几秒。怎样才能更快？',
    },
    // Its title and opening as real runs of the shipped translation skill translated them, for a colleague reading
    // in these languages (Ollama deepseek-v4.1-flash, 2026-12-09).
    translatedInto: {
      'ja-JP': {
        title: {
          language: 'en',
          requested: null,
          title: null,
          text: '予約一覧を開くのに10秒以上かかります',
          model: 'ollama/deepseek-v4.1-flash',
        },
        opening: {
          language: 'en',
          requested: null,
          title: null,
          text: '予約一覧に現在約200,000件のレコードがあり、フロントデスクで一覧を開いたり日付フィルターを変更したりすると10秒以上かかります。どうすれば速くできますか？',
          model: 'ollama/deepseek-v4.1-flash',
        },
      },
    },
    // As the customer sent it, normal and untagged: its triage (`triages` below) sets the priority and tags.
    priority: 'normal',
    tags: [],
    owner: null,
    createdBy: 'agentA',
    // Asked for the slow query two days ago, still waiting, so waiting has not reached auto-close.
    createdHoursAgo: 239,
    steps: [
      { at: 0.5, kind: 'assign', to: 'agentA' },
      {
        at: 2,
        kind: 'reply',
        text: 'A date filter over 200,000 records usually needs an index on the check-in date. Could you send the slow query from the server log, so we can confirm which column to index?',
        original:
          '在 20 万条记录上按日期筛选，通常需要给入住日期建索引。可以把服务器日志里的慢查询发给我们吗？我们确认一下该给哪一列建索引。',
      },
      {
        at: 190,
        kind: 'customer',
        text: 'Our developer is on leave this week. We will send the log as soon as they are back.',
        translation: '我们的开发人员这周休假，回来后会尽快把日志发过来。',
        translatedInto: {
          'ja-JP': {
            language: 'en',
            requested: null,
            title: null,
            text: '担当開発者は今週休暇を取っております。戻り次第、ログをお送りいたします。',
            model: 'ollama/deepseek-v4.1-flash',
          },
        },
      },
      {
        at: 191,
        kind: 'reply',
        text: 'No problem, we will wait for the log and keep this ticket open until then.',
        original: '没问题，我们等日志，在此之前这张工单会保持打开。',
      },
      { at: 191.1, kind: 'pause', substatus: 'waitingCustomer' },
    ],
    // What real runs of the shipped skills found on this ticket as it came in, replayed in an installation of its own
    // holding only what the story had by then (`pnpm nocobase app demo-replay`; Ollama deepseek-v4.1-flash,
    // 2026-12-08): its triage, set on it by the agent itself, its look for the same problem, which found none, and
    // its investigation.
    triages: [
      {
        at: 0.0047,
        priority: 'normal',
        tags: ['performance'],
        reason:
          '客户反馈预订列表约20万条记录，打开或切换日期筛选要十秒以上，属于页面慢的性能问题；描述只涉及前台使用体验，未说明多人无法工作，按一般处理。',
        model: 'ollama/deepseek-v4.1-flash',
        skillVersion: 'v1',
      },
    ],
    noSimilar: {
      at: 0.0057,
      compared: [
        'promoSync',
        'sdkLargeUpload',
        'oracleTimeout',
        'batchQueryDuplicates',
        'pointsRule',
        'importDateCheck',
        'formInvoiceExport',
        'photoUpload',
        'complianceReport',
        'spanishDateFilter',
        'dingtalkNotice',
        'germanRoleAccess',
        'ldapDepartment',
        'resaleQuestion',
        'logExportGap',
        'teacherReset',
        'bulkImport',
        'russianBackup',
        'pdfHeader',
        'v2License',
        'englishApiKeyRotation',
        'inspectionField',
        'damengMigration',
        'storageSwitch',
        'englishHeicPhotos',
        'formUpgradeQuote',
        'stationScope',
        'contractUnique',
        'approvalNotify',
        'englishIframeSignIn',
        'campusIsolation',
        'agentTaskStuck',
        'reportPrint',
        'formLoginLocked',
        'wecomSso',
        'ldapDisabled',
        'scheduleTimezone',
        'upgradeGate',
        'offlineUpgrade',
        'qrPrint',
      ],
      model: 'ollama/deepseek-v4.1-flash',
      skillVersion: 'v1',
    },
    investigation: {
      at: 0.0071,
      avoid: [
        '不要承诺任何响应或解决时限，本工单属标准版咨询，无时效承诺。',
        '不要在未确认部署方式与版本前给出两代产品混用的操作步骤。',
      ],
      note: [
        '### 结论与状态',
        '客户希望加快大数据量下的预订列表打开与日期筛选速度；团队已有针对大表页面慢的排查手册，可按其步骤定位并处理。',
        '',
        '### 已做的工作',
        '客户尚未尝试任何处理；团队这边暂无动作。',
        '',
        '### 相关信息',
        '- “排查手册：大表页面慢” 内部排查手册，给出了大表页面慢的排查顺序与常见原因（无索引筛选/排序、默认排序、加载过多关联字段、自动刷新频繁）及对应处理，包括加索引、改默认排序、减少关联字段、调低刷新频率，以及高并发下的资源与连接池检查。',
        '',
        '### 建议下一步',
        '1. 按排查手册先向客户确认具体页面、默认筛选与排序、慢的时段，并请其 DBA 提供慢查询日志。',
        '2. 根据手册建议为常用筛选和排序字段加索引、调整默认排序、减少默认加载字段；涉及锁表的变更安排在变更窗口。',
        '3. 若高峰期整体超时，按手册检查容器资源与数据库连接池（只读副本、多实例属企业版功能）。',
      ].join('\n'),
      sources: [
        { source: 'ticket', status: 'checked' },
        { source: 'companyTickets', status: 'checked' },
        { source: 'sameProblem', status: 'checked', count: 0 },
        { source: 'knowledge', status: 'checked', count: 1 },
        { source: 'tasks', status: 'skipped', reason: 'noLinkedTask' },
        { source: 'externalIssues', status: 'skipped', reason: 'noLinkedTask' },
        { source: 'githubIssues', status: 'skipped', reason: 'notBug' },
        { source: 'codeAndReleases', status: 'skipped', reason: 'notBug' },
      ],
      model: 'ollama/deepseek-v4.1-flash',
      skillVersion: 'v1',
    },
    // What a real run of the shipped brief skill wrote over this ticket's whole timeline, replayed in an
    // installation of its own holding the whole story (Ollama deepseek-v4.1-flash, 2026-12-08, skill v1).
    brief: {
      at: 191.4,
      summary:
        '客户要优化大表预订列表的打开与日期筛选速度，正等其开发人员休假回来提供慢查询日志。下一步：等客户发来日志后再按排查手册处理。',
      model: 'ollama/deepseek-v4.1-flash',
      skillVersion: 'v1',
    },
  },
  {
    key: 'englishHeicPhotos',
    company: 'zhongjian',
    contact: 'panzhiyong',
    language: 'en-US',
    source: 'feishu',
    group: 'zhongjianSupport',
    title: 'Site photos taken on iPhone show no preview',
    description:
      'Our overseas site engineers upload inspection photos from iPhones. The files upload, but the preview is blank and they can only be downloaded. Photos from Android phones are fine.',
    translation: {
      title: 'iPhone 拍摄的现场照片无法预览',
      text: '海外项目的现场工程师用 iPhone 上传巡检照片，文件能上传，但预览是空白的，只能下载。安卓手机拍的照片正常。',
    },
    // Its title and opening as real runs of the shipped translation skill translated them, for a colleague reading
    // in these languages (Ollama deepseek-v4.1-flash, 2026-12-09).
    translatedInto: {
      'ja-JP': {
        title: {
          language: 'en',
          requested: null,
          title: null,
          text: 'iPhoneで撮影した現場写真にプレビューが表示されません',
          model: 'ollama/deepseek-v4.1-flash',
        },
        opening: {
          language: 'en',
          requested: null,
          title: null,
          text: '海外の現場エンジニアがiPhoneから点検写真をアップロードしています。ファイルはアップロードされますが、プレビューが空白で、ダウンロードしかできません。Android端末からの写真は問題ありません。',
          model: 'ollama/deepseek-v4.1-flash',
        },
      },
    },
    // As the customer sent it, normal and untagged: its triage (`triages` below) sets the priority and tags.
    priority: 'normal',
    tags: [],
    owner: 'agentB',
    createdBy: 'agentB',
    createdHoursAgo: 408,
    steps: [
      {
        at: 1,
        kind: 'reply',
        text: 'iPhones save photos as HEIC by default, which most browsers cannot show. Choosing Settings → Camera → Formats → Most Compatible on the phones saves them as JPEG, which previews everywhere.',
        original:
          'iPhone 默认把照片保存为 HEIC 格式，大多数浏览器无法显示。在手机的 设置 → 相机 → 格式 里选择“兼容性最佳”，照片会保存为 JPEG，在哪里都能预览。',
      },
      {
        at: 4,
        kind: 'customer',
        text: 'We changed the setting on all site phones and the new photos preview correctly. Thanks!',
        translation:
          '我们已经修改了所有现场手机的设置，新照片都能正常预览了。谢谢！',
        translatedInto: {
          'ja-JP': {
            language: 'en',
            requested: null,
            title: null,
            text: 'すべてのサイトの電話で設定を変更したところ、新しい写真が正しくプレビューされるようになりました。ありがとうございます！',
            model: 'ollama/deepseek-v4.1-flash',
          },
        },
      },
      {
        at: 5,
        kind: 'reply',
        text: 'Great to hear. We are closing this ticket; write in this topic if anything else comes up.',
        original:
          '太好了。这张工单我们先关闭，有其他问题可以在这个话题里继续说。',
      },
      { at: 5.1, kind: 'complete', substatus: 'closed' },
    ],
    // What real runs of the shipped skills found on this ticket as it came in, replayed in an installation of its own
    // holding only what the story had by then (`pnpm nocobase app demo-replay`; Ollama deepseek-v4.1-flash,
    // 2026-12-08): its triage, set on it by the agent itself, its look for the same problem, which found none, and
    // its investigation.
    triages: [
      {
        at: 0.0026,
        priority: 'normal',
        tags: ['studio'],
        reason:
          '客户反馈 iPhone 上传的巡检照片可以上传但预览空白，安卓手机正常，这属于栖木 App 移动端照片预览问题；目前只是海外现场工程师受影响且有下载查看的绕行方式，按正常处理。',
        model: 'ollama/deepseek-v4.1-flash',
        skillVersion: 'v1',
      },
    ],
    noSimilar: {
      at: 0.0031,
      compared: [
        'agentTaskStuck',
        'studioOnboarding',
        'formUpgradeQuote',
        'stationScope',
        'contractUnique',
        'approvalNotify',
        'englishIframeSignIn',
        'campusIsolation',
        'reportPrint',
        'formLoginLocked',
        'wecomSso',
        'ldapDisabled',
        'scheduleTimezone',
        'upgradeGate',
        'offlineUpgrade',
        'qrPrint',
        'smtpAuth',
        'storeScope',
        'sdkLargeUpload',
        'studioForClient',
        'oracleTimeout',
        'printTemplate',
        'migrationPlan',
      ],
      model: 'ollama/deepseek-v4.1-flash',
      skillVersion: 'v1',
    },
    investigation: {
      at: 0.0044,
      avoid: [
        '不要因为客户未说明版本或部署方式就断定这是产品缺陷。',
        '不要承诺修复时间或升级到某个版本可解决。',
        '不要把 Android 正常当作已排除移动端整体问题的依据，也别据此让客户改用 Android。',
      ],
      note: [
        '### 结论与状态',
        '客户需要 iPhone 上传的巡检照片能正常预览；目前上传正常但预览空白，尚无相关记录或任务，原因未确认。',
        '',
        '### 已做的工作',
        '客户已确认 iPhone 上传的文件能传上去、只能下载，Android 手机上传的照片正常；团队方面暂无动作。',
        '',
        '### 建议下一步',
        '1. 向客户确认部署方式（云版或私有部署）与栖木 ERP 版本，以便按对应版本排查。',
        '2. 请客户提供一张预览空白的照片文件及其上传时间，便于复现。',
      ].join('\n'),
      sources: [
        { source: 'ticket', status: 'checked' },
        { source: 'companyTickets', status: 'checked' },
        { source: 'sameProblem', status: 'checked', count: 0 },
        { source: 'knowledge', status: 'checked', count: 0 },
        { source: 'tasks', status: 'skipped', reason: 'noLinkedTask' },
        { source: 'externalIssues', status: 'skipped', reason: 'noLinkedTask' },
        { source: 'githubIssues', status: 'checked', count: 0 },
        { source: 'codeAndReleases', status: 'checked', count: 0 },
      ],
      model: 'ollama/deepseek-v4.1-flash',
      skillVersion: 'v1',
    },
    // What a real run of the shipped brief skill wrote over this ticket's whole timeline, replayed in an
    // installation of its own holding the whole story (Ollama deepseek-v4.1-flash, 2026-12-08, skill v1).
    brief: {
      at: 5.4,
      summary:
        '客户反映 iPhone 上传的巡检照片预览空白，改为兼容格式后已恢复正常并确认关闭。',
      model: 'ollama/deepseek-v4.1-flash',
      skillVersion: 'v1',
    },
  },
  {
    key: 'englishIframeSignIn',
    company: 'mingshi',
    contact: 'lihaoyu',
    language: 'en-US',
    source: 'email',
    title: 'Embedded page in our intranet keeps showing the sign-in page',
    description:
      'We embed a Perchwood ERP page in our intranet portal with an iframe. Users who are already signed in still see the sign-in page inside the frame, and signing in there does not stick. Opening the page directly works.',
    translation: {
      title: '内网嵌入的页面一直显示登录页',
      text: '我们在内网门户里用 iframe 嵌入了一个栖木 ERP 页面。已经登录的用户在框里仍然看到登录页，在框里登录后也保持不住。直接打开页面是正常的。',
    },
    // Its title and opening as real runs of the shipped translation skill translated them, for a colleague reading
    // in these languages (Ollama deepseek-v4.1-flash, 2026-12-09).
    translatedInto: {
      'ja-JP': {
        title: {
          language: 'en',
          requested: null,
          title: null,
          text: '社内イントラネットに埋め込まれたページで、サインインページが表示され続けます',
          model: 'ollama/deepseek-v4.1-flash',
        },
        opening: {
          language: 'en',
          requested: null,
          title: null,
          text: '当社では、Perchwood ERP のページを社内ポータルに iframe で埋め込んでいます。すでにサインイン済みのユーザーでも、フレーム内ではサインインページが表示され続け、そこでサインインしても状態が保持されません。ページを直接開いた場合は問題なく動作します。',
          model: 'ollama/deepseek-v4.1-flash',
        },
      },
    },
    // As the customer sent it, normal and untagged: its triage (`triages` below) sets the priority and tags.
    priority: 'normal',
    tags: [],
    owner: 'agentA',
    createdBy: 'agentB',
    createdHoursAgo: 456,
    steps: [
      {
        at: 2,
        kind: 'reply',
        text: 'Browsers block cookies inside a frame from another site unless they are marked SameSite=None and Secure. Are the intranet portal and Perchwood ERP on different domains, and is Perchwood ERP served over HTTPS?',
        original:
          '除非 Cookie 标记为 SameSite=None 且 Secure，浏览器会拦截来自其他站点的框架里的 Cookie。内网门户和栖木 ERP 是不是在不同域名下？栖木 ERP 是否通过 HTTPS 访问？',
      },
      {
        at: 26,
        kind: 'customer',
        viaMail: true,
        text: 'Yes, the portal is intranet.mingshi.example and Perchwood ERP is on its own domain over HTTPS. Where do we change the cookie setting?',
        translation:
          '是的，门户是 intranet.mingshi.example，栖木 ERP 在单独的域名下，使用 HTTPS。Cookie 的设置在哪里修改？',
        translatedInto: {
          'ja-JP': {
            language: 'en',
            requested: null,
            title: null,
            text: 'はい、ポータルは intranet.mingshi.example で、Perchwood ERP は独自のドメイン上にあり HTTPS で動作しています。Cookie の設定はどこで変更すればよいですか？',
            model: 'ollama/deepseek-v4.1-flash',
          },
        },
      },
      {
        at: 27,
        kind: 'reply',
        text: 'It is part of the sign-in settings of Perchwood ERP. We are checking the exact change with our engineers and will reply with the steps.',
        original:
          '这属于栖木 ERP 的登录设置。我们正在和工程师确认具体改法，确认后会回复操作步骤。',
      },
    ],
    // What real runs of the shipped skills found on this ticket as it came in, replayed in an installation of its own
    // holding only what the story had by then (`pnpm nocobase app demo-replay`; Ollama deepseek-v4.1-flash,
    // 2026-12-08): its triage, set on it by the agent itself, its look for the same problem, which found none, and
    // its investigation.
    triages: [
      {
        at: 0.0025,
        priority: 'normal',
        tags: ['auth'],
        reason:
          '客户反馈在内部网门户用 iframe 嵌入栖木 ERP 页面时，已登录用户仍显示登录页且登录无法保持，直接打开则正常，属于登录会话与页面嵌入的认证登录问题，且是单个嵌入场景、有直接访问的临时办法。',
        model: 'ollama/deepseek-v4.1-flash',
        skillVersion: 'v1',
      },
    ],
    noSimilar: {
      at: 0.0033,
      compared: [
        'ldapDisabled',
        'formLoginLocked',
        'wecomSso',
        'campusIsolation',
        'agentTaskStuck',
        'reportPrint',
        'scheduleTimezone',
        'upgradeGate',
        'smtpAuth',
        'offlineUpgrade',
        'qrPrint',
        'storeScope',
        'sdkLargeUpload',
        'studioForClient',
        'oracleTimeout',
        'studioOnboarding',
        'printTemplate',
        'migrationPlan',
      ],
      model: 'ollama/deepseek-v4.1-flash',
      skillVersion: 'v1',
    },
    investigation: {
      at: 0.0231,
      avoid: [
        '不要把 iframe 里看到登录页当成单点登录配置问题直接要求客户核对回调地址，客户还没有说明使用的是哪种登录方式。',
        '不要建议客户升级版本或承诺修复日期，材料中没有给出任何与此问题相关的版本或修复。',
        '不要只回复“清除缓存后重试”，这没有材料依据，也可能掩盖问题。',
      ],
      note: [
        '### 结论与状态',
        '客户需要让内嵌在门户 iframe 中的栖木 ERP 页面能正常识别已登录状态，目前仍在排查；现有材料未找到同一问题的其他工单、任务或文章，也没有相关的 GitHub 记录。',
        '',
        '### 已做的工作',
        '客户仅描述了现象：直接打开页面正常，在 iframe 中则显示登录页且登录不生效。团队这边目前没有任何处理动作。',
        '',
        '### 建议下一步',
        '- 先向客户确认部署方式、版本与本条工单所涉及的登录方式（是否使用单点登录或第三方登录），以及是否在浏览器中禁用了第三方 Cookie；这些信息系统均未提供。',
        '- 若未使用单点登录，需要向客户索取 iframe 的嵌入代码和浏览器控制台报错，再进一步定位；目前尚无足够信息判断原因。',
      ].join('\n'),
      sources: [
        { source: 'ticket', status: 'checked' },
        { source: 'companyTickets', status: 'checked' },
        { source: 'sameProblem', status: 'checked', count: 0 },
        { source: 'knowledge', status: 'checked', count: 2 },
        { source: 'tasks', status: 'skipped', reason: 'noLinkedTask' },
        { source: 'externalIssues', status: 'skipped', reason: 'noLinkedTask' },
        { source: 'githubIssues', status: 'checked', count: 0 },
        { source: 'codeAndReleases', status: 'checked', count: 0 },
      ],
      model: 'ollama/deepseek-v4.1-flash',
      skillVersion: 'v1',
    },
    // What a real run of the shipped brief skill wrote over this ticket's whole timeline, replayed in an
    // installation of its own holding the whole story (Ollama deepseek-v4.1-flash, 2026-12-08, skill v1).
    brief: {
      at: 27.3,
      summary:
        '客户在内网门户 iframe 中嵌入栖木 ERP 页面时始终显示登录页，现已确认跨域且为 HTTPS；团队答应回工程师确认具体改法后回复，正在等待。下一步：回复客户并给出 cookie 设置的具体步骤。',
      model: 'ollama/deepseek-v4.1-flash',
      skillVersion: 'v1',
    },
  },
];
