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
    priority: 'normal',
    tags: ['modeling'],
    owner: 'agentB',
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
      },
      {
        at: 3,
        kind: 'reply',
        text: 'Excel の読み込み時の文字コードを調査しています。確認でき次第、このスレッドでご案内します。',
        original:
          '我们正在排查 Excel 导入时的字符编码，确认后会在此话题中告知。',
      },
    ],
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
    priority: 'normal',
    tags: ['workflow'],
    owner: 'agentA',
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
      },
      {
        at: 171,
        kind: 'reply',
        text: '감사합니다. 계정 정보를 보내 주시면 수신 대상 설정을 함께 확인하겠습니다.',
        original: '谢谢，收到账号信息后我们会一同检查接收对象设置。',
      },
      { at: 171.1, kind: 'pause', substatus: 'waitingCustomer' },
    ],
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
    priority: 'normal',
    tags: ['modeling'],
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
      },
      {
        at: 3,
        kind: 'reply',
        text: 'Perfecto, dejamos documentado el intervalo corregido. Daremos esta consulta por resuelta.',
        original: '好的，我们已记录修正后的区间设置，这个问题将标记为已解决。',
      },
      { at: 3.1, kind: 'complete', substatus: 'resolved' },
    ],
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
    priority: 'normal',
    tags: ['permission'],
    owner: null,
    createdBy: 'agentA',
    createdHoursAgo: 288,
    steps: [
      { at: 0.5, kind: 'assign', to: 'agentA' },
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
      },
      {
        at: 3,
        kind: 'reply',
        text: 'Wir prüfen die betroffenen Freigaben und bereiten einen Vorschlag zur Anpassung vor.',
        original: '我们正在检查相关授权，并准备调整建议。',
      },
    ],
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
    priority: 'low',
    tags: ['deploy'],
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
      },
      {
        at: 3,
        kind: 'reply',
        text: 'Спасибо за подтверждение. Закрываем обращение; при новых вопросах можно создать другое.',
        original: '感谢确认，此工单将关闭；如有新问题可以另建工单。',
      },
      { at: 3.1, kind: 'complete', substatus: 'closed' },
    ],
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
    priority: 'normal',
    tags: ['modeling'],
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
      },
      {
        at: 4,
        kind: 'reply',
        text: 'We can reproduce it: orders created through the Singapore import keep the currency in another field, which the export does not read yet. We are preparing a fix and will update this thread.',
        original:
          '我们复现了这个问题：通过新加坡导入创建的订单把币种存在另一个字段里，导出暂时没有读取它。我们正在准备修复，会在这个话题里同步进展。',
      },
    ],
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
    priority: 'high',
    tags: ['auth'],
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
      },
      {
        at: 6,
        kind: 'reply',
        text: 'Glad it works again. We will mark this request as resolved.',
        original: '很高兴恢复正常了，这个问题我们会标记为已解决。',
      },
      { at: 6.1, kind: 'complete', substatus: 'resolved' },
    ],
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
    priority: 'normal',
    tags: ['performance'],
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
      },
      {
        at: 191,
        kind: 'reply',
        text: 'No problem, we will wait for the log and keep this ticket open until then.',
        original: '没问题，我们等日志，在此之前这张工单会保持打开。',
      },
      { at: 191.1, kind: 'pause', substatus: 'waitingCustomer' },
    ],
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
    priority: 'low',
    tags: ['plugin'],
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
    // As the customer sent it, normal and untagged: its triage (`triages` below) sets the priority and tags.
    priority: 'normal',
    tags: [],
    owner: 'agentB',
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
