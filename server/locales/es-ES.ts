// The application's own server-side wording in es-ES (Spain); same keys as ./en-US.ts.
import type { AppServerResource } from './en-US.js';

const esES: AppServerResource = {
  scheduler: {
    prune: {
      title: 'Limpiar los recibos de envío',
      description:
        'Elimina los recibos caducados que evitan envíos duplicados.',
    },
    reminders: {
      title: 'Recordatorios de soporte',
      description:
        'Cada cinco minutos: avisa una sola vez a los responsables de los tickets de las alertas e incumplimientos de SLA, a los responsables de las tareas de las que vencen en 24 horas y a los responsables de las empresas de los servicios que terminan en 30 días; reintenta las notificaciones de la bandeja de entrada que fallaron y publica los tickets con el SLA incumplido y sin asignar en los canales de chat de las reglas de notificación.',
    },
    fileCleanup: {
      title: 'Limpieza de adjuntos',
      description:
        'Cada hora: elimina los archivos subidos que nadie adjuntó en 24 horas, incluidos los objetos almacenados.',
    },
    knowledgeSync: {
      title: 'Sincronización de documentos externos',
      description:
        'Cada hora: vuelve a leer las fuentes de documentos externos a las que les toca la sincronización diaria o semanal y guarda sus páginas como artículos de ayuda.',
    },
  },
  accounts: {
    chatServiceAccount:
      'No puedes eliminar la cuenta de servicio de este canal de chat. El canal la conserva al desconectarse para volver a usarla cuando se conecte de nuevo.',
  },
  mail: {
    providerUnavailable:
      'El proveedor de correo seleccionado no está configurado o está deshabilitado.',
  },
  inbox: {
    ticketReplyUndelivered: {
      title: 'Una respuesta en {{label}} no llegó al cliente',
      body: '{{title}}',
    },
    taskSyncFailed: {
      title: 'Una tarea perdió la incidencia que sigue',
      body: '{{title}}',
    },
    agentHandoff: {
      title: 'Un agente sugiere que te encargues de {{label}}',
      body: '{{title}}',
    },
    knowledgeSyncFailed: {
      title: 'No se pudieron sincronizar los documentos externos de {{label}}',
      body: '{{error}}',
    },
    channelGroupUnbound: {
      title: 'El grupo {{label}} está pendiente de vincularse a una empresa',
      body: 'Alguien mencionó al bot allí. Cuando esté vinculado, sus mensajes se convertirán en tickets.',
    },
    agentRunFailed: {
      title: 'Un agente no pudo trabajar en {{label}}',
      body: '{{title}}',
    },
    ticketAssigned: {
      title: '{{actor}} te ha asignado {{label}}',
      body: '{{title}}',
    },
    taskAssigned: {
      title: '{{actor}} te ha asignado una tarea',
      body: '{{title}}',
    },
    taskMentioned: {
      title: '{{actor}} te ha mencionado en un comentario de una tarea',
      body: '{{title}}',
    },
    ticketCustomerMessage: {
      title: 'Nuevo mensaje del cliente en {{label}}',
      body: '{{customer}}: {{excerpt}}',
    },
    ticketCustomerSilent: {
      title: '{{label}}: el cliente lleva {{days}} días sin responder',
      body: '{{title}}',
    },
    ticketTaskCompleted: {
      title: '{{actor}} ha completado la tarea «{{task}}» en {{label}}',
      body: '{{title}}',
    },
    ticketSlaWarning: {
      title: '{{label}}: {{timer}} vence pronto',
      body: '{{title}}',
    },
    ticketSlaBreached: {
      title: '{{label}}: {{timer}} está vencida',
      body: '{{title}}',
    },
    approvalRequested: {
      title: '{{actor}} te pide que decidas sobre {{label}}',
      body: '{{item}}',
    },
    approvalDecided: {
      title: '{{label}} se ha {{outcome}}',
      body: '{{item}} · {{actor}}',
    },
    approvalCommented: {
      title: '{{actor}} ha comentado en {{label}}',
      body: '{{comment}}',
    },
    outcomes: { approved: 'aprobado', rejected: 'rechazado' },
    timers: {
      firstResponse: 'la primera respuesta',
      nextResponse: 'la siguiente respuesta',
      resolution: 'la resolución',
    },
    approvalItems: {
      refund: 'Reembolso',
      discount: 'Descuento',
      extendService: 'Ampliación del servicio',
      outOfScope: 'Trabajo fuera del alcance',
      other: 'Otro',
    },
    someone: 'Alguien',
  },
  channelNotifications: {
    events: {
      ticketCreated: 'Nuevo ticket',
      ticketSlaBreached: 'SLA incumplido',
      ticketUnassigned: 'Sin asignar',
    },
    slaBreached: { content: '{{timer}} está vencida (vencía el {{dueAt}})' },
    unassigned: {
      content:
        'Nadie se ha encargado de él {{minutes}} minutos después de crearse',
    },
    timers: {
      firstResponse: 'Primera respuesta',
      nextResponse: 'Siguiente respuesta',
      resolution: 'Resolución',
    },
    owner: 'Responsable: {{name}}',
    open: 'Abrir ticket',
    noOwner: 'Sin responsable',
    unknownOwner: 'Desconocido',
    test: {
      open: 'Abrir configuración',
      title: 'Notificación de prueba',
      content: {
        ticketCreated: 'Los nuevos tickets se publicarán aquí.',
        ticketSlaBreached:
          'Los tickets que superen un plazo del SLA se publicarán aquí.',
        ticketUnassigned:
          'Los tickets de los que nadie se haya encargado {{minutes}} minutos después de crearse se publicarán aquí.',
      },
    },
  },
};

export default esES;
