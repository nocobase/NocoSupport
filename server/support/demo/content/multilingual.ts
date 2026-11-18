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
    contact: 'gaofeng',
    language: 'de-DE',
    source: 'portal',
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
      'Планируем обновить тестовую среду NocoBase. Как убедиться, что резервная копия базы данных и файлов пригодна для восстановления?',
    translation: {
      title: '升级前需要检查备份',
      text: '我们计划升级 NocoBase 测试环境。如何确认数据库和文件备份可以用于恢复？',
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
];
