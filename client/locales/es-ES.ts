// The application's own copy in es-ES (Spain); same keys and order as ./en-US.ts.
import inbox from '../extensions/nocobase-inbox/locales/es-ES.js';
import fileUi from '../extensions/nocobase-file-component-ui/locales/es-ES.js';
import type { AppResource } from './en-US.js';
import system from './template/es-ES.js';

const esES: AppResource = {
  languageNames: {
    simplifiedChinese: 'Chino (simplificado)',
    traditionalChinese: 'Chino (tradicional)',
  },
  loginActivity: {
    heading: 'Cada ticket, atendido entre las personas y el agente',
    description:
      'Los clientes escriben desde cualquier canal; el agente acusa recibo, clasifica, investiga y redacta, y tu equipo revisa y responde hasta resolverlo.',
    phases: {
      received: 'Recibido',
      handling: 'En gestión',
      resolved: 'Resuelto',
    },
    statuses: {
      new: 'Nuevo',
      open: 'Abierto',
      waitingCustomer: 'En espera',
      resolved: 'Resuelto',
    },
    ticket: {
      number: '#128',
      channel: 'Discord',
      title:
        'La exportación a Excel agota el tiempo de espera desde la actualización de anoche',
      customer: 'Huaxin Telecom · Daniel Wu',
      priority: 'Alta',
      slaLeft: 'Primera respuesta en 3 h',
      slaMet: 'SLA cumplido',
    },
    timeline: 'Actividad',
    participants: {
      customer: 'Daniel Wu',
      agent: 'Agente',
      colleague: 'Mia Li',
    },
    steps: {
      asked:
        'preguntó en un canal de Discord: la exportación a Excel agota el tiempo de espera desde la actualización',
      acknowledged: 'respondió que ha recibido la solicitud, con su número',
      triaged: 'le puso prioridad alta y la etiqueta Exportación',
      investigated:
        'encontró un ticket parecido, el #97, y un artículo, y dónde mirar',
      drafted: 'redactó una respuesta con lo que encontró',
      replied: 'cambió una línea y envió la respuesta',
      confirmed: 'respondió: la exportación ya funciona, gracias',
      resolved: 'lo resolvió dentro de su SLA',
    },
    capabilities: {
      channels: 'Todos los canales',
      translation: 'Traducción',
      triage: 'Clasificación',
      investigation: 'Investigación',
      draft: 'Borradores de respuesta',
      sla: 'SLA',
    },
  },
  landing: {
    noRole: {
      title: 'Todavía no tienes ningún rol',
      description:
        'Pide a un administrador que te asigne el rol de agente o de supervisor en Gestión de usuarios y vuelve a iniciar sesión.',
    },
  },
  setupGuide: {
    title: 'Pasos de configuración',
    hint: 'Empieza aquí: qué hacer en la plataforma y dónde encontrar lo que pide el formulario de abajo',
    copy: 'Copiar {{value}}',
    feishu: {
      appTitle: 'Configurar la aplicación',
      groupTitle: 'Conectar el grupo de un cliente',
      create:
        'Abre la consola para desarrolladores{link} y elige Create custom app, con un nombre y un icono.',
      bot: 'En la aplicación, en Features → Add features, busca Bot y añádelo.',
      scopes:
        'En Development Configuration → Permissions & Scopes, añade permisos: busca, selecciona y confirma estos seis.',
      notes: {
        mentions: 'Recibir los mensajes que mencionan al bot',
        reply: 'Responder en el grupo como el bot',
        groupName: 'Leer el nombre del grupo',
        threads:
          'Recibir todos los mensajes del grupo, para que los clientes no tengan que mencionar al bot; solo se guardan los que tratan de un ticket',
        sendFiles: 'Enviar al grupo los archivos adjuntos de una respuesta',
        keepFiles:
          'Guardar en el ticket las imágenes y archivos del grupo (no en grupos externos)',
        receive: 'Recibir mensajes',
        botAdded:
          'Mostrar un grupo en Soporte > Canales > Feishu / Lark en cuanto se añade el bot',
        botRemoved: 'Quitar un grupo cuando se quita el bot',
        disbanded:
          'Quitar de Soporte > Canales > Feishu / Lark un grupo disuelto',
        chatUpdated:
          'Cambió la configuración del grupo: un grupo renombrado muestra aquí su nuevo nombre',
      },
      credentials:
        'Copia el App ID y el App Secret de Credentials & Basic Info → App Credentials, introdúcelos abajo, elige la edición (Feishu o Lark) y elige Guardar y conectar.',
      events:
        'De vuelta en la consola, en Events & Callbacks → Event Configuration, configura el modo de suscripción para recibir eventos mediante una conexión persistente y guarda (solo se guarda cuando el paso anterior se ha conectado). Después elige Add events y añade estos cinco eventos.',
      publish:
        'En App Release → Version Management & Release, crea una versión cuya disponibilidad incluya a los compañeros que añadirán el bot a los grupos. Para unirse a grupos externos de clientes, permite que el bot se añada a grupos externos en el uso compartido externo (aparece desactivado hasta que se verifique la organización). Guarda, envíala para publicarla y pide a un administrador que la apruebe. Los cambios de permisos, eventos y bot solo se aplican con una versión publicada.',
      createGroup:
        'Crea el grupo del cliente, de momento solo con tus compañeros, y elige **Topic** como modo de grupo: todo lo que se dice está en un tema, así que un cliente no puede añadir por error algo a un ticket fuera de su hilo, y un tema nuevo de un cliente abre un ticket sin mencionar al bot.',
      group:
        'Añade el bot al grupo: en la configuración del grupo, en Group bots, elige Add bot y selecciona esta aplicación.',
      bind: 'El grupo aparece en Soporte > Canales > Feishu / Lark: vincúlalo a una empresa y, si quieres, a un contacto predeterminado.',
      invite:
        'Cuando esté vinculado, invita al cliente al grupo: lo que escriba desde el principio abre tickets.',
    },
    slack: {
      appTitle: 'Configurar la aplicación',
      channelTitle: 'Conectar el canal de un cliente',
      create:
        'En la página de aplicaciones de Slack{link}, elige Create an App y, en From scratch, Paste a manifest; borra el ejemplo que ya hay en el cuadro, pega todo el manifiesto de abajo (acepta JSON o YAML), elige el espacio de trabajo (no se puede cambiar después) y elige Next. En Review your app, comprueba que What it can do in Slack muestra 9 y What it can respond to in Slack muestra 11, y elige Create. Así se activa Socket Mode y se añaden los ámbitos y eventos que necesita el bot, de modo que se oye a un cliente que responde en el hilo de un ticket sin mencionarlo. La aplicación recibe todos los mensajes de sus canales; esta aplicación solo guarda los que pertenecen a un ticket.',
      manifest: 'el manifiesto',
      appToken:
        'En Basic Information → App-Level Tokens, elige Generate Token and Scopes, añade este ámbito y genéralo. El token que empieza por xapp- es el App-Level Token de abajo.',
      install:
        'En Install App, elige Install to Workspace y permítelo (vuelve a instalarla después de cambiar los ámbitos). El Bot User OAuth Token, que empieza por xoxb-, es el Bot Token de abajo; introdúcelo junto con el App-Level Token y guarda.',
      channel:
        'En el canal, escribe /invite @ y el nombre del bot para invitarlo.',
      createChannel:
        'En Slack, elige + junto a Canales en la barra lateral y crea un canal para el cliente, por ejemplo ext-nombre-cliente, público o privado. De momento, que solo estén tus compañeros.',
      bind: 'El canal aparece enseguida en Soporte > Canales > Slack: vincúlalo a una empresa y, si quieres, a un contacto predeterminado.',
      invite:
        'Cuando esté vinculado, invita al cliente: elige el nombre del canal, después Invitar a personas de otras empresas en Añadir personas, e introduce su correo electrónico (esto es Slack Connect, normalmente en un plan de pago). Entonces, una mención al bot abre un ticket; lo que tus compañeros escriben en el hilo de un ticket cuenta como respuesta de soporte.',
    },
    whatsapp: {
      create:
        'En el panel para desarrolladores de Meta{link}, elige Create App con el caso de uso de conectar con clientes a través de WhatsApp y elige una cartera empresarial. Úsala solo para esta aplicación: una aplicación de Meta tiene una única dirección de devolución de llamada.',
      ids: 'En API Setup de la aplicación, elige el número dedicado y copia su ID de número de teléfono y el ID de la cuenta de WhatsApp Business (Messaging account ID en las pantallas más recientes).',
      token:
        'En la configuración empresarial de Meta{link}, en System Users, añade un usuario del sistema, asígnale la aplicación y la cuenta de WhatsApp con control total, y genera un token con estos tres permisos.',
      secret:
        'En Settings → Basic de la aplicación, muestra y copia el App Secret.',
      save: 'Introduce abajo el ID de número de teléfono, el ID de la cuenta empresarial, el token de acceso y el App Secret, y guarda.',
      webhook:
        'Después de guardar, introduce la URL de devolución de llamada y el token de verificación de Webhook (abajo) en la configuración de webhooks de la aplicación (Use cases → Customize → Configuration en las aplicaciones más recientes, WhatsApp → Configuration en las antiguas) y, una vez verificado, suscríbete a este campo. Para ello, la aplicación debe estar en una dirección HTTPS pública.',
      live: 'Pon la aplicación en modo activo como exige su sección Publish; si no, Meta no entrega nada de los clientes reales.',
    },
    discord: {
      create:
        'En el portal para desarrolladores de Discord{link}, elige New Application.',
      token: 'En la página Bot, elige Reset Token y copia el token del bot.',
      intent:
        'En la misma página, en Privileged Gateway Intents, activa Message Content Intent. Sin ello el bot no puede leer los hilos y no se permite guardar.',
      save: 'Introduce el token abajo y guarda.',
      invite:
        'Después de guardar, abre el enlace de invitación que aparece abajo para añadir el bot a un servidor.',
      channel:
        'Menciona al bot en un canal. El canal aparece entonces en Soporte > Canales > Discord: vincúlalo a una empresa y a un contacto predeterminado. Si compañeros y clientes comparten el servidor, introduce también los roles de tus compañeros.',
    },
    api: {
      title: 'Cómo usarla',
      hint: 'Cuando los desarrolladores del cliente tengan la clave, así es como llama su sistema',
      key: 'Elige Añadir acceso arriba a la derecha, pon nombre al sistema y elige una empresa. La clave se **muestra una sola vez**: dásela a sus desarrolladores para que la guarden. Una clave perdida solo se puede regenerar desde el menú de esta fila, y la anterior deja de funcionar al instante.',
      call: 'Su sistema envía cada solicitud a la dirección de abajo, con la clave en la cabecera **x-api-key**. Crear y enviar también necesitan una **Idempotency-Key** (una marca de tiempo en milisegundos, un punto y un UUID): si se repite una solicitud con el mismo valor, se devuelve el primer resultado, así que es seguro reintentar tras un tiempo de espera agotado.',
      ticket:
        '**Crear un ticket** con un título, una descripción y la dirección del contacto (contactEmail). Si la empresa todavía no tiene ese contacto, un nombre (contactName) junto con ella lo crea. Pon su propio número en externalId: con él se encuentra el ticket después y se evita crearlo dos veces.',
      example: 'Ejemplo de solicitud',
      messages:
        '**Leer las respuestas y escribir más**: la conversación contiene los mensajes del cliente y las respuestas de soporte, nunca las notas internas; afterId devuelve solo lo nuevo. Un mensaje del cliente reanuda un ticket en espera y reabre uno resuelto. Cuando el canReply del ticket es false, ya no se puede enviar nada.',
      files:
        '**Enviar archivos**: sube primero cada uno y después pon los ids devueltos en fileIds del ticket o del mensaje. Cada archivo adjunto de la conversación tiene una dirección desde la que descargarlo con la misma clave.',
      limits:
        'Por defecto, cada acceso tiene **300 lecturas, 60 escrituras y 30 subidas por minuto**. Con 429 RATE_LIMITED, espera los segundos que indique Retry-After y reintenta las escrituras con la misma Idempotency-Key. Si aparece 429 PENDING_UPLOADS_FULL, adjunta algunos de los archivos en espera o deja que caduquen. La cuota predeterminada es de 100 archivos o 500 MiB, lo que se alcance primero.',
      webhook:
        'Para enterarse al momento de una nueva respuesta o de un cambio de estado, configura un **Webhook** desde el menú de esta fila; sin él, consulta los cambios periódicamente con updatedAfter y afterId.',
      docs: 'Todos los campos, respuestas y errores están en el documento de la API {link}, en «Support API».',
    },
    teams: {
      create:
        'En Azure Portal{link}, elige Crear un recurso y crea un Azure Bot, con Single Tenant como tipo de Microsoft App ID (ya no se puede crear multiinquilino).',
      channel:
        'En el nuevo recurso, en Canales, añade Microsoft Teams, acepta los términos y aplica.',
      secret:
        'En Configuración, copia el Microsoft App ID y el App Tenant ID, elige Administrar junto al Microsoft App ID y añade un nuevo secreto de cliente en Certificados y secretos, copiando su Valor.',
      save: 'Introduce abajo el Microsoft App ID, el secreto de cliente y el ID de inquilino, y guarda.',
      endpoint:
        'Después de guardar, introduce el punto de conexión de mensajería que aparece abajo como Messaging endpoint del Azure Bot en Configuración. Debe ser una dirección HTTPS pública.',
      siteConsent:
        'Para los documentos de canal, añade en Entra el permiso de aplicación Sites.Selected de Microsoft Graph y concede el consentimiento de administrador. Usa el ID del inquilino anfitrión; no concedas nunca al bot acceso a los archivos de todo el inquilino.',
      siteGrant:
        'Para cada canal de soporte, abre Archivos → Abrir en SharePoint. Un administrador de SharePoint que también sea miembro de ese sitio debe conceder al bot acceso de escritura a ese sitio, con una herramienta de administración con Sites.FullControl.All. Los canales compartidos y privados tienen sitios propios. Esto concede acceso a todos los archivos del sitio seleccionado.',
      filePackage:
        'Aplicaciones existentes: descarga este paquete actualizado, actualiza la aplicación en Teams y pide al propietario del equipo que acepte File.Read.Group. Instálala también en el canal compartido o privado admitido. Prueba a recibir y enviar un archivo en cada canal; el consentimiento del inquilino por sí solo no demuestra el acceso al sitio ni RSC. Para revocarlo, quita la concesión del sitio o retira el consentimiento de Sites.Selected.',
      package:
        'Descarga abajo el paquete de la aplicación, súbelo a Teams y añádelo a un equipo. El canal seleccionado aparece para vincularlo a una empresa antes de que nadie escriba; los demás canales aparecen la primera vez que se menciona al bot en ellos.',
    },
    wechat: {
      api: 'En la consola de administración de WeCom{link}, abre Gestión de aplicaciones → Atención al cliente de WeChat, elige API, selecciona una aplicación propia que la llame y vincula las cuentas que quieres conectar. Las reglas de recepción propias de WeCom dejan de aplicarse a esas cuentas.',
      corpId:
        'Copia el Corp ID al final de Mi empresa → Información de la empresa.',
      secret:
        'Abre la aplicación en Gestión de aplicaciones → Propias, y consulta y copia su Secret. Su visibilidad debe incluir a los compañeros que atienden a los clientes; si no, las llamadas fallan con 60030.',
      save: 'Introduce abajo el Corp ID y el Secret de la aplicación, y guarda.',
      callback:
        'Después de guardar, introduce la URL, el Token y el EncodingAESKey que aparecen abajo en Recibir mensajes → Configuración de recepción por API de la aplicación. WeCom comprueba la dirección al guardar: debe ser un dominio público (no una IP) registrado a nombre de tu empresa o de una relacionada.',
      ip: 'Una aplicación propia nueva debe incluir la IP pública de este servidor entre sus IP de confianza en la página de la aplicación; si no, las llamadas fallan con 60020.',
      link: 'Obtén abajo el enlace de una cuenta y ponlo donde los clientes lo encuentren.',
    },
  },
  feishu: {
    title: 'Lark / Feishu',
    description:
      'Los clientes abren un ticket con un tema nuevo en un grupo de temas, o mencionando al bot en un grupo de chat, y continúan en su hilo; el equipo de soporte responde desde el ticket.',
    connection: 'Conexión',
    appId: 'App ID',
    appSecret: 'App Secret',
    appSecretSaved: 'Guardado; déjalo vacío para conservarlo',
    appIdRequired: 'Introduce el App ID',
    appSecretRequired: 'Introduce el App Secret',
    domain: 'Edición',
    domains: { feishu: 'Feishu', lark: 'Lark (internacional)' },
    save: 'Guardar y conectar',
    saved: 'Guardado',
    disconnect: 'Desconectar',
    disconnectTitle: '¿Desconectar Lark / Feishu?',
    disconnectDescription:
      'Cierra la conexión y borra el App ID y el App Secret; las vinculaciones de los grupos y sus tickets se conservan. Mientras esté desconectado, no se recibe nada de lo que se diga en los grupos y ninguna respuesta les llega; al volver a conectar se piden el App ID y el App Secret.',
    disconnected: 'Lark / Feishu desconectado',
    refused:
      'Lark / Feishu ha rechazado estas credenciales (código {{code}}). Comprueba el App ID, el App Secret y la edición elegida.',
    unreachable:
      'No se puede acceder a Lark / Feishu desde este servidor. Comprueba su acceso a la red.',
    secretsNotConfigured:
      'La aplicación no tiene claves maestras con las que guardar el App Secret.',
    bot: 'Bot: {{name}}',
    demo: 'Demostración',
    demoHint:
      'Esta es la conexión de los datos de demostración, que nunca llega a Feishu: una respuesta en un grupo de demostración solo se registra como enviada. Guarda el App ID y el App Secret de una aplicación propia para convertirla en una conexión real.',
    groups: 'Grupos',
  },
  channelSettings: {
    open: 'Configuración',
  },
  imChannel: {
    groupsTitle: {
      feishu: 'Grupos de Feishu / Lark',
      slack: 'Canales de Slack',
      discord: 'Canales de Discord',
      teams: 'Canales de Teams',
      whatsapp: 'Clientes de WhatsApp',
      wechat: 'Clientes de WeChat',
    },
    connectionsNote:
      'Esta conexión, sus credenciales, su prueba y sus ejecuciones recientes también están en',
    connectionsLink: 'Configuración del sistema › Conexiones',
    ackLine: 'Confirmación {{status}}',
    ackStatus: {
      pending: 'enviándose',
      processing: 'enviándose',
      sent: 'enviada',
      failed: 'no enviada',
    },
    groupRemoved: 'Grupo quitado',
    replyMark: {
      topicClosed: 'no enviada: el tema está cerrado',
      from: '{{bot}} · {{status}}',
      channels: {
        feishu: 'Feishu',
        slack: 'Slack',
        whatsapp: 'WhatsApp',
        discord: 'Discord',
        teams: 'Teams',
        wechat: 'WeChat',
      },
      inChannel: 'Respondido en {{channel}}',
      inChannelHint: 'Escrito en el propio chat de {{channel}}, no aquí',
    },
    unnamed: 'Sin nombre',
    external: 'Externo',
    internal: 'Interno',
    unbound: 'Sin vincular',
    filters: {
      waiting: 'Con mensajes en espera',
      failed: 'Con mensajes fallidos',
    },
    fields: {
      name: 'Nombre',
      groupName: 'Nombre del grupo',
      channelName: 'Nombre del canal',
      customer: 'Cliente',
      kind: 'Tipo',
      company: 'Empresa',
      contact: 'Contacto predeterminado',
      messages: 'Mensajes por gestionar',
      tickets: 'Tickets',
      actions: 'Acciones',
    },
    groupsElsewhere:
      'Se gestionan en Soporte > Canales > {{entry}}: vincula cada uno a una empresa, quita uno o reintenta lo que ha fallado.',
    openGroups: 'Gestionar',
    waiting: '{{count}} pendientes de vincular',
    ticketsOpen: 'Abiertos: {{count}}',
    ticketsTotal: 'Total: {{count}}',
    failed: '{{count}} fallidos',
    bind: 'Vincular',
    rebind: 'Cambiar vinculación',
    unbind: 'Desvincular',
    retry: 'Volver a intentar',
    retried: 'Vuelto a poner en cola',
    unbindTitle: '¿Desvincular {{name}}?',
    unbindDescription:
      'Los mensajes nuevos de aquí esperarán una nueva vinculación. Sus tickets se conservan y las respuestas siguen llegando aquí.',
    remove: 'Quitar',
    removeTitle: '¿Quitar {{name}}?',
    removeDescription:
      'Para uno que ya no existe, como un grupo disuelto. Se descarta lo que está en espera o ha fallado aquí y las respuestas aún no enviadas, y sus tickets dejan de responder aquí; los tickets y sus historiales se conservan. Si vuelve a llegar un mensaje de aquí, aparecerá sin vincular.',
    bindTitle: 'Vincular {{name}}',
    bindHint:
      'Los tickets de aquí pertenecen a esta empresa y quedan a nombre de quien pregunta: la primera vez que alguien escribe, se le busca por nombre entre los contactos de la empresa, o se crea como contacto, y a partir de entonces sus tickets quedan a su nombre.',
    bindHintPerson:
      'Los tickets de este cliente pertenecen a esta empresa y quedan a nombre del contacto elegido.',
    contactHint:
      'Solo se usa cuando el canal no puede indicar quién escribió; se puede dejar vacío.',
    autoReplies: {
      title: 'Respuestas predefinidas',
      hint: 'Mensajes fijos que el bot envía a los clientes en momentos concretos. Cada uno existe en doce idiomas y se envía en el del cliente, o en inglés cuando no se puede saber.',
      ackEnabled: 'Enviar la confirmación de nuevo ticket',
      ack: 'Confirmación de nuevo ticket',
      ackHint:
        'Se envía al abrir un ticket. {{number}} se sustituye por el número del ticket.',
      unbound: 'Aún no reconocido',
      unboundHint:
        'Se envía a quien escribe por primera vez, hasta que se vincula a una empresa.',
      filesNotSent: 'Archivos adjuntos no enviados',
      filesNotSentHint:
        'Se añade bajo una respuesta cuyos archivos adjuntos no se pudieron enviar. {{count}} se sustituye por cuántos.',
    },
    saved: 'Guardado',
    company: 'Empresa',
    companyPlaceholder: 'Elige una empresa',
    companyRequired: 'Elige una empresa activa',
    contact: 'Contacto predeterminado',
    contactPlaceholder: 'Elige un contacto',
    contactRequired: 'Elige un contacto de esta empresa',
    panel: {
      windowOpen: 'Las respuestas le llegan hasta las {{time}}.',
      messagesLeft:
        'Pueden llegarle {{count}} mensajes más antes de que vuelva a escribir.',
      messagesUsed:
        'WeChat admite cinco mensajes hasta que el cliente vuelve a escribir. Este no se enviará.',
      windowClosed:
        'Fuera de la ventana de {{hours}} horas: una respuesta no llegará hasta que el cliente vuelva a escribir.',
      templateUnavailable:
        'La plantilla no está disponible ahora. Sincroniza en la configuración y vuelve a intentarlo.',
      retry: 'Reintentar',
      queued: 'Vuelto a poner en cola',
    },
    state: {
      off: 'Sin conectar',
      connecting: 'Conectando',
      connected: 'Conectado',
      error: 'Error de conexión',
    },
  },
  whatsapp: {
    title: 'WhatsApp',
    description:
      'Un cliente que escribe a tu número de WhatsApp abre un ticket, los mensajes siguientes lo continúan y el equipo de soporte responde desde el ticket.',
    wabaId: 'ID de la cuenta de WhatsApp Business',
    wabaIdHint:
      'Se usa para leer las plantillas de mensajes. Sin él no se puede enviar ninguna plantilla.',
    templates: {
      title: 'Plantillas de mensajes',
      hint: 'Las plantillas se crean y revisan en el panel de Meta y se copian aquí cada hora. Un ticket solo puede enviar plantillas de utilidad aprobadas.',
      sync: 'Sincronizar ahora',
      synced: 'Sincronizado',
      syncFailed: 'Error de sincronización ({{code}})',
      lastSync: 'Última sincronización: {{time}}',
      neverSynced: 'Aún no sincronizado',
      empty: 'Aún no hay plantillas.',
      usable: 'Utilizable',
      fields: {
        name: 'Nombre',
        language: 'Idioma',
        category: 'Categoría',
        status: 'Estado de revisión',
        usable: 'Desde un ticket',
      },
      obstacles: {
        NOT_APPROVED: 'No aprobada',
        NOT_UTILITY: 'No es una plantilla de utilidad',
        MEDIA_HEADER: 'Los encabezados multimedia aún no se admiten',
        HEADER_VARIABLE: 'Las variables de encabezado aún no se admiten',
        BUTTON_VARIABLE: 'Las variables de botón aún no se admiten',
        UNSUPPORTED_COMPONENT: 'Este contenido aún no se admite',
        NO_BODY: 'Sin cuerpo',
      },
      send: 'Enviar una plantilla',
      dialogTitle: 'Enviar una plantilla de mensaje',
      dialogHint:
        'Fuera de la ventana de 24 horas, una plantilla es la única forma de llegar al cliente. Meta cobra según su categoría.',
      choose: 'Plantilla',
      choosePlaceholder: 'Elige una plantilla',
      chooseRequired: 'Elige primero una plantilla',
      none: 'No hay ninguna plantilla utilizable. Sincroniza en la configuración o crea una plantilla de utilidad en el panel de Meta.',
      valueRequired: 'Rellena este campo',
      preview: 'El cliente verá',
      sent: 'En cola para enviar',
      submit: 'Enviar',
      refused:
        'Esta plantilla no se puede enviar ahora. Sincroniza y vuelve a intentarlo.',
    },
    connection: 'Conexión',
    phoneNumberId: 'ID del número de teléfono',
    accessToken: 'Token de acceso',
    appSecret: 'App Secret',
    savedHint: 'Guardado; déjalo vacío para conservarlo',
    phoneNumberIdRequired: 'Introduce el ID del número de teléfono',
    accessTokenRequired: 'Introduce el token de acceso',
    appSecretRequired: 'Introduce el App Secret',
    disconnect: 'Desconectar',
    disconnectTitle: '¿Desconectar WhatsApp?',
    disconnectDescription:
      'Elimina el número, el token de acceso, el App Secret y las plantillas de mensajes guardados; los clientes y sus tickets se conservan. Mientras esté desconectado, no se reciben los mensajes de los clientes y ninguna respuesta les llega; al volver a conectar se piden de nuevo.',
    disconnected: 'WhatsApp desconectado',
    save: 'Guardar y conectar',
    saved: 'Guardado',
    refused:
      'Meta ha rechazado este número o token ({{code}}). Compruébalos y vuelve a intentarlo.',
    unreachable:
      'No se puede acceder a Meta desde este servidor. Comprueba su acceso a la red.',
    secretsNotConfigured:
      'La aplicación no tiene claves maestras con las que guardar los tokens.',
    number: 'Número: {{number}}',
    webhook: 'Webhook',
    webhookHint:
      'Introduce estos dos valores en la configuración de webhooks de la aplicación de Meta y suscríbete al campo messages. Una aplicación de Meta tiene una única dirección de devolución de llamada, así que no compartas una aplicación con NocoCRM.',
    webhookUrl: 'URL de devolución de llamada',
    verifyToken: 'Token de verificación',
    lastWebhook: 'Última entrega: {{time}}',
    noWebhook: 'Aún no se ha recibido ninguna entrega',
    groups: 'Clientes',
    bind: 'Vincular',
  },
  github: {
    purposes: {
      agentRead: {
        title: 'Lectura del agente',
      },
    },
    repoInvalid: 'Escribe el repositorio como propietario/repositorio.',
    repoNotFound:
      'GitHub no tiene ese repositorio o el token no llega a él. Comprueba cómo está escrito y el acceso del token a los repositorios.',
    githubSaid: 'GitHub dice: {{detail}}',
    rateLimited:
      'GitHub está limitando las solicitudes por ahora. Vuelve a guardar más tarde.',
    pickRepo: 'Elige un repositorio',
    repoUnlisted:
      'No está entre los repositorios a los que se dio acceso al token: se pueden seguir sus incidencias, pero puede rechazarse una nueva.',
    agentRepos: 'Repositorios que puede leer el agente',
    agentReposHint:
      'El asistente de tickets y la investigación de errores solo leen estos repositorios. Hasta 10.',
    agentReposFull: 'Como máximo {{count}} repositorios.',
    agentRepoAdd: 'Añadir',
    agentRepoRemove: 'Quitar {{name}}',
    agentRepoNotFound:
      'GitHub no tiene ningún repositorio {{name}}, o es privado y el token no puede verlo.',
    agentRepoForbidden: 'GitHub no permite que este token acceda a {{name}}.',
    agentRepoNoContents: 'No puede leer el contenido',
    agentRepoNoContentsHint:
      'El token no puede leer el contenido de este repositorio, así que sus versiones, commits y código quedan fuera de su alcance; las incidencias y pull requests, no. Para un token de grano fino, añade el permiso Contents de solo lectura.',
    saved: 'GitHub guardado',
    notConnected: 'GitHub aún no está conectado. Guarda primero un token.',
  },
  slack: {
    title: 'Slack',
    description:
      'Los clientes mencionan al bot en un canal para abrir un ticket y continúan en su hilo; el equipo de soporte responde desde el ticket. También funcionan los canales compartidos de Slack Connect.',
    connection: 'Conexión',
    botToken: 'Bot Token',
    appToken: 'App-Level Token',
    tokenSaved: 'Guardado; déjalo vacío para conservarlo',
    botTokenRequired: 'Introduce el Bot Token',
    appTokenRequired: 'Introduce el App-Level Token',
    disconnect: 'Desconectar',
    disconnectTitle: '¿Desconectar Slack?',
    disconnectDescription:
      'Elimina los dos tokens guardados; las vinculaciones de los canales y sus tickets se conservan. Mientras esté desconectado, no se recibe nada de lo que se diga en los canales y ninguna respuesta les llega; al volver a conectar se piden los tokens.',
    disconnected: 'Slack desconectado',
    save: 'Guardar y conectar',
    saved: 'Guardado',
    refused:
      'Slack ha rechazado el {{field}} ({{code}}). Compruébalo y vuelve a intentarlo.',
    unreachable:
      'No se puede acceder a Slack desde este servidor. Comprueba su acceso a la red.',
    secretsNotConfigured:
      'La aplicación no tiene claves maestras con las que guardar los tokens.',
    bot: 'Bot: {{name}} ({{team}})',
    groups: 'Canales',
  },
  discord: {
    title: 'Discord',
    description:
      'Los clientes mencionan al bot en un canal para abrir un ticket y continúan en el hilo que se abre; el equipo de soporte responde desde el ticket.',
    connection: 'Conexión',
    token: 'Token del bot',
    tokenSaved: 'Guardado; déjalo vacío para conservarlo',
    tokenRequired: 'Introduce el token del bot',
    staffRoles: 'Roles de tus compañeros',
    staffRolesHint:
      'ID de roles, separados por comas. Lo que escribe en el hilo de un ticket alguien con uno de estos roles se registra como respuesta de soporte. Discord no distingue de otra forma a tus compañeros de los clientes, así que, si se deja vacío, todos cuentan como el cliente. Para copiar un ID, activa el modo desarrollador en Discord y haz clic derecho en el rol.',
    staffRolesInvalid: 'Un ID de rol tiene de 17 a 20 dígitos',
    disconnect: 'Desconectar',
    disconnectTitle: '¿Desconectar Discord?',
    disconnectDescription:
      'Elimina el token del bot y los roles del equipo guardados; las vinculaciones de los canales y sus tickets se conservan. Mientras esté desconectado, no se recibe nada de lo que se diga en los canales y ninguna respuesta les llega; al volver a conectar se piden de nuevo.',
    disconnected: 'Discord desconectado',
    save: 'Guardar y conectar',
    saved: 'Guardado',
    refused:
      'Discord ha rechazado el token ({{code}}). Compruébalo y vuelve a intentarlo.',
    intentMissing:
      'Este bot no puede leer mensajes. Activa el intent Message Content en su página Bot del portal para desarrolladores de Discord y vuelve a guardar.',
    unreachable:
      'No se puede acceder a Discord desde este servidor. Comprueba su acceso a la red.',
    secretsNotConfigured:
      'La aplicación no tiene claves maestras con las que guardar el token.',
    bot: 'Bot: {{name}}',
    invite: 'Enlace de invitación',
    inviteHint:
      'Ábrelo para añadir el bot a un servidor, con los permisos que necesita. El bot puede estar en cualquier número de servidores, incluidos los de tus clientes.',
    groups: 'Canales',
  },
  teams: {
    title: 'Microsoft Teams',
    description:
      'Los clientes mencionan al bot en un canal para abrir un ticket y continúan en su hilo; el equipo de soporte responde desde el ticket. Solo canales, no chats de grupo.',
    connection: 'Conexión',
    appId: 'Microsoft App ID',
    appSecret: 'Secreto de cliente',
    secretSaved: 'Guardado; déjalo vacío para conservarlo',
    secretRequired: 'Introduce el secreto de cliente',
    tenantId: 'ID de inquilino',
    tenantIdHint:
      'Tu inquilino de Microsoft Entra. Las personas de él que no son invitados cuentan como compañeros: lo que escriben en el hilo de un ticket es una nota interna.',
    guidInvalid: 'Es un GUID, como 00000000-0000-0000-0000-000000000000',
    multiTenant: 'Este bot se creó como multiinquilino',
    multiTenantHint:
      'Azure ya no lo ofrece para bots nuevos. Actívalo solo para uno creado antes de agosto de 2025.',
    disconnect: 'Desconectar',
    disconnectTitle: '¿Desconectar Teams?',
    disconnectDescription:
      'Elimina el App ID, el secreto y el inquilino guardados; las vinculaciones de los canales y sus tickets se conservan. Mientras esté desconectado, no se recibe nada de lo que se diga en Teams y ninguna respuesta le llega; al volver a conectar se piden de nuevo.',
    disconnected: 'Teams desconectado',
    save: 'Guardar y conectar',
    saved: 'Guardado',
    refused:
      'Microsoft ha rechazado este inicio de sesión ({{code}}). Comprueba el ID, el secreto y el inquilino.',
    unreachable:
      'No se puede acceder a Microsoft desde este servidor. Comprueba su acceso a la red.',
    secretsNotConfigured:
      'La aplicación no tiene claves maestras con las que guardar el secreto.',
    endpoint: 'Punto de conexión de mensajería',
    endpointHint:
      'Introdúcelo en la configuración del Azure Bot. Debe ser accesible desde internet por HTTPS.',
    lastActivity: 'Última noticia de Microsoft: {{time}}',
    noActivity: 'Aún no se ha recibido nada de Microsoft',
    channelFiles: 'Documentos del canal',
    fileConsent: {
      notGranted: 'Falta el consentimiento del inquilino',
      consented:
        'Hay consentimiento del inquilino; falta verificar el acceso al sitio',
      unavailable: 'No se pudo comprobar el consentimiento del inquilino',
    },
    siteAccessHint:
      'Se necesitan el consentimiento de Sites.Selected, una concesión de escritura en el sitio de cada canal y File.Read.Group en la aplicación instalada. Una transferencia de archivo correcta solo verifica esa operación. Consulta los pasos de configuración de arriba; los canales compartidos y privados usan sitios propios.',
    package: 'Aplicación de Teams',
    packageHint:
      'Sube este paquete a Teams y añade la aplicación a un equipo. El propietario del equipo acepta que lea los canales, para que escribir en el hilo de un ticket no requiera mención. En un canal compartido Microsoft no lo extiende, así que allí hay que mencionar al bot cada vez. El paquete actualizado también solicita File.Read.Group para localizar las carpetas de los canales; el acceso a los archivos de los sitios seleccionados se autoriza aparte en los pasos de configuración.',
    download: 'Descargar el paquete de la aplicación',
    groups: 'Canales',
  },
  codeBlock: { wrap: 'Ajustar líneas', noWrap: 'No ajustar líneas' },
  supportAgents: { assistantSource: 'Asistente de tickets' },
  knowledge: {
    spaces: { help: 'Centro de ayuda', internal: 'Interno' },
    spaceDescriptions: {
      help: 'Artículos para los clientes. Mientras el centro de ayuda esté abierto, cualquiera puede leerlos y buscarlos sin cuenta, y la respuesta automática responde a los clientes a partir de ellos.',
      internal:
        'Artículos solo para el equipo, como procedimientos internos y pasos de resolución de problemas. Los borradores para un compañero pueden basarse en ellos, pero nunca aparecen en el centro de ayuda y la respuesta automática no los usa.',
    },
  },
  knowledgeGaps: {
    description:
      'Preguntas que la base de conocimiento no pudo responder al redactar una respuesta. Marca una como resuelta cuando la respuesta esté documentada.',
    empty: 'No hay nada pendiente de documentar.',
    emptyResolved: 'Aún no se ha resuelto nada.',
    tabs: { open: 'Abiertas', resolved: 'Resueltas' },
    resolvedAt: 'Resuelta',
    resolvedBy: '{{name}} · {{time}}',
    question: 'Pregunta',
    ticket: 'Ticket',
    createdAt: 'Detectada',
    resolve: 'Marcar como resuelta',
    reopen: 'Reabrir',
    resolveFailed: 'No ha funcionado. Vuelve a intentarlo.',
    advice: 'Sugerencia',
    noAdviceYet: 'Aún no solicitada',
    advise: 'Pedir sugerencia',
    advisingShort: 'Trabajando en ello…',
    adviceTitle: 'Laguna de conocimiento',
    advising: 'Buscando en la base de conocimiento dónde encaja esto…',
    adviseAgain: 'Volver a preguntar',
    retry: 'Volver a intentar',
    noAdvice: 'Nadie ha pedido todavía una sugerencia.',
    refusals: {
      AGENT_OFF: 'Los agentes están desactivados, así que no hay sugerencia.',
      AGENT_GAP_ADVICE_OFF:
        'Las sugerencias para lagunas de conocimiento están desactivadas en la configuración de agentes.',
      AGENT_MODEL_REQUIRED:
        'Elige un modelo en la página Agente para obtener una sugerencia.',
      KNOWLEDGE_GAP_RESOLVED: 'Esta laguna ya se ha cubierto.',
      failed: 'No se pudo hacer ninguna sugerencia. Vuelve a intentarlo.',
    },
    where: 'Dónde encaja',
    section: 'En la sección «{{section}}»',
    outline: 'Qué debería responder',
    content: 'Texto que puedes usar',
    noContent:
      'El ticket todavía no deja clara la respuesta, así que no hay texto que sugerir.',
    unknowns: 'Pendiente de averiguar',
    copy: 'Copiar',
    copied: 'Copiado',
    copyFailed: 'No se pudo copiar',
    advisedAt: 'Sugerido {{time}}',
    openArticle: 'Abrir el artículo',
    openInternalArticle: 'Abrir el artículo interno',
    openPage: 'Abrir la página',
    newArticle: 'Escribir un artículo nuevo',
    placements: {
      existing: 'Añadir a «{{title}}»',
      existingUntitled: 'Añadir a un artículo existente',
      external: 'Añadir a la página externa «{{title}}»',
      externalUntitled: 'Añadir a una página externa',
      publish:
        'Redactar el artículo interno «{{source}}» como uno público: «{{title}}»',
      publishUntitled:
        'Redactar el artículo interno «{{source}}» como uno público',
      newPublic: 'Nuevo artículo público: «{{title}}»',
      newPublicUntitled: 'Escribir un artículo público nuevo',
      newInternal: 'Nuevo artículo interno: «{{title}}»',
      newInternalUntitled: 'Escribir un artículo interno nuevo',
    },
  },
  helpCenter: {
    title: 'Centro de ayuda',
    description:
      'Abre los artículos del centro de ayuda a cualquiera, para leerlos y buscarlos sin cuenta.',
    enabled: 'Abrir el centro de ayuda',
    enabledHint:
      'Una vez abierto, la respuesta automática también responde a los clientes a partir de estos artículos. Antes de abrirlo, asegúrate de que los clientes pueden verlos todos.',
    address: 'Dirección',
    open: 'Abierto',
    closedShort: 'Cerrado',
    openLink: 'Abrir',
    saved: 'Configuración del centro de ayuda guardada',
    changed: 'Alguien acaba de cambiar esto. Actualiza e inténtalo de nuevo.',
    closed: 'El centro de ayuda aún no está abierto.',
    search: 'Buscar artículos de ayuda',
    empty: 'No se han encontrado artículos.',
    back: 'Volver',
    notFound: 'No se ha encontrado este artículo.',
    heading: '¿En qué podemos ayudarte?',
    subheading:
      'Busca en los artículos de ayuda o consulta el índice de abajo.',
    found_one: '{{count}} artículo encontrado',
    found_other: '{{count}} artículos encontrados',
    navLabel: 'Índice',
    backToResults: 'Volver a los resultados',
    clearSearch: 'Borrar búsqueda',
    openNav: 'Abrir el índice',
    previous: 'Anterior',
    next: 'Siguiente',
    subheadingWide:
      'Busca en los artículos de ayuda o consulta el índice de la izquierda.',
    noArticles: 'Todavía no hay artículos de ayuda.',
  },
  knowledgeSources: {
    title: 'Documentos externos',
    description:
      'Páginas públicas de otros sitios web, como la documentación de tu producto. Se leen de antemano para que el agente pueda responder a partir de ellas, citando la página original; no aparecen en el centro de ayuda.',
    add: 'Añadir fuente',
    edit: 'Editar fuente',
    remove: 'Quitar',
    save: 'Guardar',
    syncNow: 'Sincronizar ahora',
    empty: 'Aún no hay documentos externos.',
    actionsMenu: 'Acciones de {{title}}',
    added: 'Se ha añadido {{title}}; ha empezado la primera sincronización',
    saved: 'Se ha guardado {{title}}',
    removed: 'Se ha quitado {{title}}',
    syncStarted: 'Sincronizando {{title}}',
    busy: 'Esta fuente se está sincronizando. Vuelve a intentarlo cuando termine.',
    required: 'Indica un nombre y una dirección.',
    invalidUrl: 'Indica una dirección http o https.',
    removeTitle: '¿Quitar {{title}}?',
    removeDescription: 'El agente deja de usar sus páginas al instante.',
    limits:
      'Solo páginas públicas, como máximo 500 por fuente. No se pueden leer las páginas que requieren iniciar sesión o que solo muestran su texto tras ejecutar scripts.',
    urlHint: {
      sitemap:
        'La página de inicio del sitio de documentación, como https://docs.nocobase.com: su mapa del sitio se encuentra a través de su robots.txt y todas las páginas se leen a partir de él. También puedes indicar la dirección del propio mapa del sitio (sitemap.xml).',
      page: 'La dirección completa de la única página que se quiere guardar, como https://docs.nocobase.com/zh-CN/guides/ .',
    },
    excludePathsHint:
      'Omite estas carpetas del sitio, como otros idiomas: /zh-CN/, /ja-JP/. Separa varias con comas.',
    frequencyHint:
      'Se comprueba cada hora en el minuto 41: Diaria sincroniza en la primera comprobación 24 horas después de la última sincronización, Semanal 7 días después, así que la hora sigue a la última sincronización. Solo manual sincroniza solo cuando alguien hace clic en Sincronizar ahora.',
    pathPrefixHint:
      'Guarda solo las páginas de estas carpetas del sitio: la ruta tras el dominio, varias separadas por comas. Con /zh-CN/guides, solo se guardan https://docs.nocobase.com/zh-CN/guides y las páginas que cuelgan de ella (https://docs.nocobase.com/zh-CN/guides/xxx). Déjalo vacío para todas las páginas.',
    never: 'Aún no sincronizado',
    syncing: 'Sincronizando…',
    syncingProgress: 'Sincronizando {{done}} / {{total}}',
    stop: 'Detener sincronización',
    stopped:
      'Se ha detenido la sincronización de «{{title}}». Los artículos ya leídos se conservan.',
    lockedWhileSyncing:
      'Esta fuente se está sincronizando. Podrás cambiarla cuando termine la sincronización.',
    failedPages_one: '{{count}} fallida',
    failedPages_other: '{{count}} fallidas',
    readPages: 'Ver páginas',
    searchPages: 'Buscar en títulos y texto',
    noMatch: 'Ninguna página coincide con «{{q}}».',
    noMatchHint:
      'Se han buscado los títulos, las direcciones y el texto de todas las páginas. Prueba con otras palabras.',
    clearSearch: 'Borrar búsqueda',
    pagesSummary_one: '{{count}} página',
    pagesSummary_other: '{{count}} páginas',
    syncedAt: 'última sincronización {{time}}',
    pagesTitle: 'Páginas de {{title}}',
    viewPages: 'Páginas de {{title}}',
    noPages: 'La última sincronización no encontró páginas.',
    nothingKept: 'No se guardó nada de esta página: no se pudo leer.',
    fields: {
      title: 'Nombre',
      url: 'Dirección',
      kind: 'Tipo',
      pathPrefix: 'Prefijo de ruta',
      excludePaths: 'Rutas excluidas',
      frequency: 'Sincronización',
      pages: 'Páginas',
      lastSync: 'Última sincronización',
      actions: 'Acciones',
    },
    kind: { sitemap: 'Mapa del sitio', page: 'Página única' },
    frequency: { daily: 'Diaria', weekly: 'Semanal', manual: 'Solo manual' },
    outcome: {
      succeeded: 'Sincronizado',
      partial: 'Sincronizado en parte',
      failed: 'Fallido',
    },
    errors: {
      URL_PRIVATE: 'La dirección está en una red privada.',
      ROBOTS_DISALLOWED: 'El robots.txt del sitio no permite leerlo.',
      FETCH_FAILED: 'No se pudo acceder al sitio.',
      FETCH_STATUS: 'El sitio respondió con un error.',
      FETCH_TOO_LARGE: 'La página es demasiado grande.',
      FETCH_NOT_TEXT: 'No es una página web.',
      PAGE_EMPTY: 'No se encontró texto en la página.',
      PREFIX_EMPTY:
        'No queda ninguna página del mapa del sitio tras aplicar el prefijo de ruta y las rutas excluidas.',
      SITEMAP_EMPTY: 'No se encontraron páginas en el mapa del sitio.',
      DOC_REFUSED:
        'No se pudo escribir el artículo. Quien guardó la fuente por última vez puede que ya no tenga permiso para editar la base de conocimiento; vuelve a guardarla.',
      other: 'La sincronización ha fallado.',
    },
  },
  ticketAgent: {
    panelTitle: 'Asistente de soporte',
    sections: {
      status: 'Situación',
      similar: 'Tickets similares',
      conversation: 'Asistente del ticket',
    },
    investigation: {
      name: 'Investigación',
      from: 'De la investigación',
      pending: 'Investigando este ticket…',
      waitingAfterOthers:
        'Investiga cuando terminen la clasificación y la búsqueda del mismo problema…',
      waiting: 'En cola, empieza en breve…',
      failed: 'La investigación no terminó.',
      notChecked: 'no consultado',
      sources: {
        ticket: 'Este ticket',
        companyTickets: 'Tickets de la empresa, últimos 7 días',
        sameProblem: 'Tickets con el mismo problema',
        knowledge: 'Base de conocimiento',
        tasks: 'Tareas vinculadas',
        externalIssues: 'Incidencias vinculadas',
        githubIssues: 'Incidencias y pull requests de GitHub',
        codeAndReleases: 'Código y versiones',
      },
      reasons: {
        noCompany: 'no consultado: el ticket no tiene empresa',
        noAccess: 'no consultado: quien pidió la investigación no puede verlo',
        notLooked: 'no consultado: aún no se ha buscado el mismo problema',
        noLinkedTask: 'no consultado: no hay ninguna tarea vinculada',
        noLinkedIssue:
          'no consultado: ninguna tarea vinculada sigue una incidencia',
        syncFailed:
          'no consultado: no se pudo leer la incidencia en su última sincronización',
        searchFailed: 'no consultado: la búsqueda falló',
        notSupported: 'no consultado: todavía no está disponible',
        noAgentRepos:
          'no consultado: GitHub no está conectado o no tiene repositorios que el agente pueda leer',
        notBug: 'no consultado: no es un informe de error',
        noContents: 'no consultado: el token de GitHub no puede leer el código',
        limitReached:
          'no consultado: la ejecución ya hizo a GitHub todas las consultas permitidas',
      },
    },
    followUp: 'Hacer seguimiento',
    followingUp: 'Sobre: {{name}}',
    followUpClear: 'Dejar de hacer seguimiento',
    actions: {
      searchKnowledge: 'Buscar en la base de conocimiento',
      companyTickets: 'Tickets de esta empresa',
      findSimilar: 'Buscar el mismo problema',
      findingSimilar: 'Buscando el mismo problema…',
    },
    similarEmpty: 'Ningún otro ticket informa de este problema',
    similarWaitingTriage:
      'Busca el mismo problema cuando termine la clasificación…',
    similarQueued: 'En cola, buscará en breve…',
    similarNever: 'Aún no se ha buscado',
    similarFailed: 'No se pudo iniciar. Vuelve a intentarlo en un momento.',
    similarAgain: 'Volver a buscar',
    skillsTitle: 'Métodos',
    assistantPlaceholderHint:
      'Pregunta sobre este ticket o pídele que escriba una nota. Escribe / para elegir un método',
    investigateTicket: 'Investigar el ticket',
    investigateAgain: 'Volver a investigar; el resultado es una nota nueva',
    investigateFailed:
      'No se pudo iniciar la investigación. Inténtalo de nuevo.',
    skillClear: 'Quitar el método',
    skills: {
      'ticket-investigation': {
        description:
          'Volver a investigar el ticket y redactar lo que se encuentre',
        ask: 'Investiga este ticket y dime qué encuentras.',
      },
      'ticket-brief': {
        description: 'Explicar la situación del ticket y el siguiente paso',
        ask: '¿En qué situación está este ticket y qué debería hacerse ahora?',
      },
      'reply-draft': {
        description: 'Redactar una respuesta al cliente',
        ask: 'Redacta una respuesta al cliente.',
      },
    },
    draftSolvedBefore:
      'Se basa en cómo se respondieron estos tickets resueltos:',
    draftBasis: 'Redactado de acuerdo con la investigación',
    draftBasisStale:
      'La investigación está desactualizada: hay entradas posteriores. Lo que indica «evitar» sigue vigente; revisa las entradas nuevas antes de enviar.',
    summary: 'Resumen',
    summarizing: 'Redactando un resumen…',
    summaryUpdating: 'actualizando',
    summaryAgain: 'Regenerar resumen',
    summaryNone: 'Todavía es demasiado corto para necesitar un resumen',
    nextStep: {
      nothing: 'No hay nada que hacer ahora',
      kinds: {
        reply: 'Responder',
        askInfo: 'Preguntar al cliente',
        note: 'Escribir una nota',
        followTask: 'Seguir la tarea',
        newTask: 'Nueva tarea',
        approval: 'Iniciar una aprobación',
        resolve: 'Resolver',
        wait: 'Esperar al cliente',
      },
    },
    summaryFailed: 'No se pudo redactar el resumen.',
    retry: 'Reintentar',
    thinking: 'Leyendo este ticket…',
    reject: 'Rechazar',
    triage: {
      line: 'La clasificación del ticket sugirió {{items}}',
      lineAll: 'La clasificación del ticket ({{outcome}}) sugirió {{items}}',
      none: 'Clasificación del ticket: nada que cambiar',
      noneWithPriority:
        'Clasificación del ticket: estimó la prioridad {{priority}}, nada que cambiar',
      priority: 'prioridad {{priority}}',
      tag: 'etiqueta {{name}}',
      item: '{{item}} ({{outcome}})',
      separator: ', ',
      reason: 'Motivo',
      did: '{{actor}} ',
      didTags: 'añadió las etiquetas',
      didPriority: 'cambió la prioridad',
      didSeparator: ', ',
      outcome: {
        pending: 'pendiente',
        accepted: 'aceptada por {{name}}',
        acceptedNoName: 'aceptada',
        edited: 'aceptada con cambios por {{name}}',
        editedNoName: 'aceptada con cambios',
        rejected: 'rechazada por {{name}}',
        rejectedNoName: 'rechazada',
        expired: 'caducada',
      },
    },
    stale: 'Desactualizado',
    staleHint: 'Redactado antes de las últimas entradas del historial',
    viaAssistant: '(por el asistente del ticket)',
    rejectFailed: 'No se pudo rechazar. Inténtalo de nuevo.',
    ask: 'Asistente del ticket',
    assistantTitle: 'Asistente del ticket',
    suggested: {
      history: '¿Ha tenido esta empresa un problema parecido antes?',
      note: 'Resume en una nota lo que se ha encontrado hasta ahora',
    },
    assistantPlaceholder:
      'Pregunta sobre este ticket o pídele que escriba una nota',
    assistantSend: 'Enviar',
    assistantStop: 'Detener',
    assistantNew: 'Nueva conversación',
    assistantAnsweredAt: 'Respuesta del asistente',
    assistantAll: 'Todas las conversaciones',
    assistantHistory: 'Conversaciones anteriores · {{count}}',
    assistantUntitled: 'Conversación anterior',
    assistantThinking: 'Trabajando en ello…',
    assistantBusy: 'El asistente todavía está respondiendo.',
    assistantOff:
      'El asistente del ticket está desactivado en la página Agente.',
    assistantFailed: 'No se pudo completar. Inténtalo de nuevo.',
    assistantInterrupted:
      'Esta respuesta se interrumpió. Puede que ya haya escrito una nota o una etiqueta, así que revisa el ticket antes de volver a intentarlo.',
    tools: {
      support_get_ticket: 'Leyó este ticket',
      support_company_tickets: 'Consultó los tickets de esta empresa',
      support_search_knowledge: 'Buscó en la base de conocimiento',
      support_read_article: 'Leyó un artículo',
      support_add_note: 'Escribió una nota interna',
      support_add_tags: 'Añadió etiquetas',
      support_draft_task: 'Redactó una tarea o una incidencia',
      support_github_search_issues: 'Buscó incidencias de GitHub',
      support_github_read_issue: 'Leyó una incidencia de GitHub',
      support_github_changes_since: 'Leyó las versiones posteriores a una dada',
      support_github_search_code: 'Buscó en el código',
      support_github_read_file: 'Leyó un archivo',
    },
    taskDraft: {
      task: 'Tarea redactada para este ticket',
      issue: 'Incidencia de {{platform}} redactada para este ticket',
      open: 'Abrir {{dialog}}',
    },
    draft: 'Redactar una respuesta',
    drafting: 'Redactando…',
    draftTitle: 'Respuesta redactada',
    replyTitleTrial: 'Respuesta automática · En prueba',
    handoffLine: 'Necesita a un compañero: {{reason}}',
    draftSources: 'Fuentes:',
    replyTitleHeld:
      'Respuesta automática · Esta necesita que la envíe un compañero',
    replyWouldHold:
      'Cuando se envíe directamente, esta seguiría esperando a una persona: {{reason}}.',
    replyHeld: 'No se envió sola: {{reason}}.',
    heldReasons: {
      trust: 'las cifras están por debajo del umbral',
      personReplied: 'un compañero ya ha respondido',
      notGrounded: 'ninguna fuente la respalda',
      askedBefore: 'ya preguntó una vez al cliente',
    },
    followUpTitle:
      'La tarea «{{task}}» está hecha: el agente ha redactado el seguimiento',
    groupOthers_one: '{{count}} ticket más',
    groupOthers_other: '{{count}} tickets más',
    groupDescribing: 'Redactando lo que tienen en común estos tickets…',
    groupConfirmedBy: '{{names}} indicó que tienen el mismo problema',
    groupConfirmedBySeparator: ', ',
    groupTickets: 'Los tickets que lo notifican',
    groupSameCompany: 'Misma empresa',
    groupTicketDone: 'Hecho',
    groupUnfold_one: 'Mostrar todos ({{count}} más)',
    groupUnfold_other: 'Mostrar todos ({{count}} más)',
    groupFold: 'Mostrar menos',
    groupUnlisted_one: '{{count}} más no aparece en la lista',
    groupUnlisted_other: '{{count}} más no aparecen en la lista',
    groupReject: 'No es el mismo problema',
    groupRejectTicket: '#{{number}} no es el mismo problema',
    groupRejectConfirm: {
      title: '¿#{{number}} no es el mismo problema?',
      description:
        'Se saca de este grupo: ningún ticket del grupo lo mostrará y no se volverá a incluir en este grupo.',
      keep: 'Cancelar',
      confirm: 'Sacarlo',
      leaveHint:
        'Si el que es distinto de los demás es este ticket, cancela y elige en su lugar Este ticket no es el mismo.',
    },
    groupLeave: 'Este ticket no es el mismo',
    groupLeaveConfirm: {
      title: '¿Este ticket no pertenece a este grupo?',
      description:
        'Se saca de este grupo, los demás tickets siguen juntos y no se volverá a incluir en este grupo.',
    },
    groupFailed: 'No se pudo completar. Vuelve a intentarlo en un momento.',
    maybeSame: 'Posiblemente relacionado',
    maybeSameHint:
      'Síntomas parecidos, pero no seguro que sea el mismo problema',
    maybeSameTickets: 'Tickets posiblemente relacionados',
    maybeSameConfirm: 'Mismo problema',
    maybeSameConfirmTicket: '#{{number}} es el mismo problema',
    maybeSameDismiss: 'No es el mismo problema',
    maybeSameDismissTicket: '#{{number}} no es el mismo problema',
    maybeSameConfirmAsk: {
      title: '¿#{{number}} informa del mismo problema que este ticket?',
      description:
        'Los dos tickets se agrupan y cada uno muestra el otro, para todos los que puedan verlos.',
      confirm: 'Agruparlos',
    },
    maybeSameDismissAsk: {
      title: '¿#{{number}} no es el mismo problema que este ticket?',
      description:
        'Deja de mostrarse aquí y ninguna búsqueda posterior volverá a relacionar los dos tickets.',
      confirm: 'No es el mismo',
    },
    maybeSameRefused:
      'Estos tickets están en dos grupos y una persona sacó otro ticket de uno de ellos del otro, así que los grupos no se unieron.',
    draftUse: 'Editar',
    draftSend: 'Usar y enviar',
    draftFailed: 'No se pudo redactar el borrador. Puedes intentarlo de nuevo.',
    draftStale:
      'El cliente ha escrito desde entonces, así que este borrador está desactualizado.',
    draftNoSource:
      'La base de conocimiento no lo respalda, así que revísalo antes de enviarlo.',
    draftGapNoted: 'La pregunta se añadió a las lagunas de conocimiento.',
    handoffTitle:
      'El agente sugiere que una persona se encargue de esto: {{reason}}',
    handoffReasons: {
      requestedHuman: 'el cliente pidió hablar con una persona',
      frustrated: 'el cliente está molesto',
      sensitive: 'tiene que ver con dinero, un contrato o la seguridad',
      outOfScope: 'no es una consulta de soporte',
      repeated: 'el cliente vuelve a preguntar',
      noKnowledge: 'la base de conocimiento no lo responde',
      approval: 'necesita una aprobación',
    },
    followUpApproval: {
      approved:
        'Se aprobó la aprobación A-{{number}}: el agente ha redactado la respuesta',
      rejected:
        'Se rechazó la aprobación A-{{number}}: el agente ha redactado la respuesta',
    },
    flagFailed: 'No se marcó. Vuelve a intentarlo en un momento.',
  },
  agentSource: {
    ticketCreated: 'Automático, al llegar el ticket',
    customerMessage: 'Automático, cuando escribió el cliente',
    taskCompleted: 'Automático, al completarse una tarea vinculada',
    groupChanged: 'Automático, al cambiar un grupo de tickets',
    timelineChanged: 'Automático, al cambiar el historial',
    approvalDecided: 'Automático, al decidirse una aprobación',
    schedule: 'Automático, según una programación',
    person: 'Solicitado por {{name}}',
    personNoName: 'Solicitado por un compañero',
    inferred: '(deducido)',
    view: 'Cómo se llegó aquí',
  },
  agentProcess: {
    title: 'Cómo se ejecutó',
    titleOf: '{{skill}} · cómo se ejecutó',
    notFound:
      'Este resultado del agente no existe en este ticket o no puedes ver cómo se generó.',
    refresh: 'Actualizar',
    runningHint:
      'Todavía en curso. Los pasos aparecen aquí a medida que se guardan; actualiza para ver más.',
    legacy:
      'Esto se redactó antes de que el agente guardara su proceso, así que solo se muestra su conclusión.',
    shared:
      'La pregunta que hizo {{name}} y la respuesta se quedan en su propia conversación. Ves todos los pasos que dio y lo que escribió en este ticket.',
    someone: 'un compañero',
    instruction: 'Lo que se le indicó',
    skillVersion: 'Habilidad {{skill}}, versión {{version}}',
    skillOnly: 'Habilidad {{skill}}',
    backgroundIncluded: 'Con el contexto de la página Agente',
    backgroundNone: 'No se definió contexto en la página Agente',
    earlierRefs_one: 'Mostrar {{count}} elemento anterior',
    earlierRefs_other: 'Mostrar {{count}} elementos anteriores',
    readEntries_one: 'Leyó {{count}} entrada del historial',
    readEntries_other: 'Leyó {{count}} entradas del historial',
    readTickets_one: 'Lo comparó con {{count}} ticket más',
    readTickets_other: 'Lo comparó con {{count}} tickets más',
    readTicketsHidden_one:
      'Lo comparó con {{count}} ticket más, que quizá no puedas ver',
    readTicketsHidden_other:
      'Lo comparó con {{count}} tickets más, {{hidden}} de los cuales quizá no puedas ver',
    steps: 'Lo que consultó',
    customerSearchScope:
      'Solo busca en artículos del centro de ayuda y documentos externos, nunca en los internos.',
    customerSearchScopeClosed:
      'El centro de ayuda estaba cerrado, así que solo buscó en documentos externos, ni en el centro de ayuda ni en artículos internos.',
    noSteps: 'No consultó nada.',
    noStepsYet: 'Aún no hay pasos guardados.',
    searched: 'Buscó «{{q}}»',
    hidden_one: '{{count}} elemento más que no puedes ver',
    hidden_other: '{{count}} elementos más que no puedes ver',
    gone_one: '{{count}} elemento más eliminado desde entonces',
    gone_other: '{{count}} elementos más eliminados desde entonces',
    untitled: 'Sin título',
    activities_one:
      '{{count}} actividad del historial sin texto, como un cambio de estado',
    activities_other:
      '{{count}} actividades del historial sin texto, como cambios de estado',
    excerptTruncated: 'Solo se muestra el principio del artículo.',
    contentTruncated_one: 'Solo leyó el primer carácter ({{count}}).',
    contentTruncated_other: 'Solo leyó los primeros {{count}} caracteres.',
    conclusion: 'Lo que concluyó',
    noConclusion: 'Sin conclusión: no terminó.',
    noConclusionYet: 'Aún no hay conclusión.',
    triageNothing:
      'Nada que definir: ninguna etiqueta que añadir y la prioridad se mantiene.',
    similarUnsure:
      'Síntomas parecidos, pero no es seguro que sea el mismo problema, así que no se agruparon: {{tickets}}',
    similarLeft:
      'Esta búsqueda ya no encontró los tickets con los que estaba agrupado, así que el ticket se sacó de ese grupo.',
    similarConfirmed:
      'Después, {{name}} indicó que tienen el mismo problema: {{tickets}}',
    redacted:
      'Oculto, porque se basa en artículos de la base de conocimiento que no puedes ver.',
    sharedEntries_one: 'Escribió {{count}} entrada en este ticket.',
    sharedEntries_other: 'Escribió {{count}} entradas en este ticket.',
    group_one: '{{count}} ticket que puedes ver informa del mismo problema',
    group_other: '{{count}} tickets que puedes ver informan del mismo problema',
    details: 'Otros detalles',
    refTypes: {
      doc: 'Artículo',
      ticket: 'Ticket',
      entry: 'Historial',
      task: 'Tarea',
    },
    status: {
      queued: 'En cola',
      running: 'En curso',
      succeeded: 'Hecho',
      completed: 'Hecho',
      skipped: 'Omitido',
      failed: 'Fallido',
      cancelled: 'Detenido',
    },
    failures: {
      GITHUB_RATE_LIMITED:
        'Se alcanzó el límite de solicitudes de GitHub. Inténtalo más tarde.',
      GITHUB_FORBIDDEN:
        'La conexión no tiene permiso para esta solicitud a GitHub.',
      GITHUB_UNAUTHORIZED: 'GitHub rechazó las credenciales de la conexión.',
      GITHUB_NOT_FOUND:
        'El recurso de GitHub no existe o la conexión no puede acceder a él.',
      GITHUB_INVALID_QUERY: 'GitHub rechazó la consulta de búsqueda.',
      GITHUB_UNREACHABLE:
        'No se pudo contactar con GitHub o devolvió una respuesta inservible.',
      GITHUB_UNAVAILABLE: 'La solicitud a GitHub falló.',
    },
    searchResults_one: '{{count}} resultado devuelto',
    searchResults_other: '{{count}} resultados devueltos',
    tools: {
      read_ticket: 'Leyó el ticket',
      read_timeline: 'Leyó el historial',
      search_knowledge: 'Buscó en la base de conocimiento',
      read_open_tickets: 'Leyó los tickets abiertos',
      read_recent_tickets: 'Leyó los demás tickets recientes',
      read_company_tickets: 'Leyó los tickets recientes de la empresa',
      read_same_problem: 'Leyó los tickets con el mismo problema y sus tareas',
      read_solved_tickets:
        'Leyó cómo se respondieron los tickets resueltos con el mismo problema',
      read_tasks: 'Leyó las tareas vinculadas',
      search_github_issues: 'Buscó incidencias de GitHub',
      read_github_issue: 'Leyó una incidencia de GitHub',
      read_github_releases: 'Leyó las versiones posteriores a la indicada',
      search_github_code: 'Buscó en el código',
      read_github_file: 'Leyó un archivo en la versión del cliente',
    },
    skills: {
      'ticket-triage': 'Clasificación',
      'ticket-summary': 'Resumen',
      'reply-draft': 'Borrador de respuesta',
      'auto-reply': 'Respuesta automática',
      'customer-reply': 'Respuesta automática',
      'follow-up': 'Seguimiento',
      'ticket-grouping': 'Mismo problema en varios clientes',
      'group-brief': 'Resumen del grupo',
      'weekly-insight': 'Análisis semanal',
      'ticket-assistant': 'Asistente del ticket',
      'next-step': 'Situación y siguiente paso',
      'ticket-brief': 'Situación y siguiente paso',
      translation: 'Traducción',
      'message-translation': 'Traducción',
      'reply-translation': 'Traducción',
      'ticket-investigation': 'Investigación',
    },
  },
  agentSettings: {
    title: 'Agente',
    description:
      'El modelo que usa el agente, el idioma en que trabaja y lo que puede hacer.',
    sections: {
      basics: 'Ajustes básicos',
      capabilities: 'Capacidades',
    },
    enabled: 'Activar el agente',
    turnOff: {
      title: '¿Desactivar el agente?',
      description:
        'Se detiene todo lo que hace a continuación, incluidas las respuestas a los clientes. Lo que ya ha escrito se conserva, y al volver a activarlo sigue con la misma configuración.',
      confirm: 'Desactivar',
    },
    enabledHint:
      'El contenido de los tickets se envía al proveedor del modelo seleccionado.',
    model: 'Modelo',
    chooseModel: 'Elige un modelo',
    noModels:
      'Todavía no hay ningún modelo disponible. Añade antes un servicio de modelos.',
    manageModels: 'Gestionar servicios de modelos',
    modelRequired: 'Elige un modelo antes de activar el agente.',
    noModel: {
      title: 'Aún no hay un modelo de IA',
      unavailable: 'El modelo elegido no está disponible',
      choose:
        'Elige un modelo abajo y guárdalo, y el agente empezará a trabajar.',
      add: 'El agente empezará a trabajar cuando un administrador configure un servicio de modelos de IA.',
      configure: 'Configurar servicios de modelos',
    },
    boundary: 'Límite',
    action: 'Acción',
    level: 'Nivel',
    noDecisions: 'Aún no hay datos',
    heldApart:
      '{{count}} borradores más no tenían fuente o volvían a preguntar: también al enviarse esperarían a una persona, y no se cuentan',
    directRate: 'sin problemas',
    directCounts:
      '{{total}} enviadas, {{flagged}} marcadas como incorrectas, {{handedOver}} derivadas',
    noDirect: 'Aún no se ha enviado ninguna respuesta directamente',
    overall: 'En conjunto',
    skills: {
      newTitle: 'Nueva habilidad',
      detailTitle: 'Habilidad',
    },
    sent: '{{count}} enviadas directamente',
    kept: '{{set}} definidas, {{kept}} conservadas, {{changed}} cambiadas por una persona',
    grouped:
      '{{total}} agrupados, {{held}} conservados, {{rejected}} marcados como otro problema',
    doubtsTitle: 'Posiblemente relacionados',
    doubtsRate: 'confirmados como el mismo problema',
    doubtsUnanswered: 'Aún sin confirmar',
    doubtsCounts:
      '{{total}} en total, {{same}} el mismo problema, {{apart}} no, {{pending}} por confirmar',
    trust: {
      title: 'Envío directo',
      met: 'Cumplido',
      notYet: 'Aún no cumplido',
      fellBack: 'Por debajo del umbral, de nuevo en prueba',
      decided: 'Respuestas decididas',
      decidedValue: '{{decided}} / {{sample}}',
      unchanged: 'Enviadas tal como se redactaron',
      unchangedValue: '{{percent}} % / {{target}} %',
      sample: 'Respuestas que revisar',
      percent: 'Enviadas tal como se redactaron, como mínimo (%)',
      barHint:
        'Mientras envía directamente, lo comprueba antes de cada respuesta y vuelve a prueba si no llega.',
      invalid:
        'Introduce de {{min}} a {{max}} respuestas y un porcentaje entero de 70 a 100.',
      notMet:
        'Las cifras aún no son suficientes, así que no puede enviar directamente.',
    },
    decided:
      '{{accepted}} usadas, {{edited}} usadas tras editarlas, {{rejected}} rechazadas',
    actions: {
      addTag: 'Añadir etiqueta',
      setPriority: 'Definir prioridad',
      draftReply: 'Redactar una respuesta',
      customerReply: 'Respuesta automática',
      linkTask: 'Agrupados',
      requestApproval: 'Iniciar una aprobación',
      nextStep: 'Siguiente paso',
    },
    triage: 'Clasificación de tickets',
    facts: {
      labels: {
        description: 'Hace',
        skill: 'Habilidad',
        evalSet: 'Conjunto de evaluación',
        runs: 'Ejecuciones',
        mode: 'Cómo',
        when: 'Cuándo',
        acceptance: 'Aceptación',
      },
      noEvalSet: 'Aún ninguno',
      evalWithReply: 'Se evalúa con la habilidad anterior',
      runs: 'Ejecuciones',
      modes: {
        call: 'Llama directamente al modelo',
        run: 'Consulta información y después responde',
      },
      when: {
        triage: 'Automáticamente al llegar un ticket',
        translate:
          'Cuando un compañero la ejecuta a mano; automáticamente cuando se envía el acuse de recibo de un ticket nuevo y el idioma del cliente no se puede determinar localmente',
        nextStep:
          'Cuando cambia el historial: al momento si alguien tiene el ticket abierto y, si no, la próxima vez que se abra; los compañeros lo ejecutan a mano',
        draft: 'Cuando un compañero la ejecuta a mano',
        gapAdvice: 'Cuando un compañero la ejecuta a mano',
        assistant: 'Cuando un compañero le pregunta en un ticket',
        investigation:
          'Al llegar un ticket, cuando han terminado su clasificación y la búsqueda del mismo problema; y cuando un compañero la ejecuta a mano',
        grouping:
          'Al llegar un ticket, cuando ha terminado su clasificación; y cuando un compañero la ejecuta a mano',
        customerAgent:
          'Automáticamente cuando escribe el cliente, hasta que un compañero responde con sus propias palabras',
        insights: 'Cada semana, si esa semana llegaron tickets',
      },
    },
    draft: 'Redactar una respuesta',
    draftHint:
      'Redacta una respuesta a partir de la base de conocimiento, las notas del equipo y lo que encontró la investigación, para que un compañero la edite y la envíe.',
    gapAdvice: 'Consejos sobre lagunas de conocimiento',
    gapAdviceHint:
      'Sugiere en qué artículo encaja una laguna de conocimiento y qué escribir.',
    assistant: 'Asistente del ticket',
    assistantHint:
      'Responde a las preguntas de un compañero sobre un ticket: busca en la base de conocimiento, en los demás tickets de la empresa y en GitHub, escribe notas internas y añade etiquetas en nombre de ese compañero, y redacta tareas.',
    triageHint:
      'Etiqueta los tickets nuevos y define su prioridad. Se conserva lo que un compañero haya definido a mano y, cuando el cliente ha indicado el alcance del problema, la prioridad solo se sube.',
    customerAgent: 'Respuesta automática',
    customerFacing: 'De cara al cliente',
    customerAgentHint:
      'Responde al cliente o pasa el ticket a un compañero. Responde a lo que respaldan el centro de ayuda o los documentos externos, a las cortesías y pidiendo información al cliente (una vez por ticket); todo lo demás pasa a un compañero. En prueba, un compañero confirma cada respuesta antes de enviarla; el envío directo se puede activar cuando se hayan usado suficientes sin cambios. Deja de responder en un ticket en cuanto un compañero ha respondido con sus propias palabras.',
    customerAgentName: 'Nombre del remitente',
    customerAgentNameHint:
      'Una respuesta enviada directamente aparece con este nombre en el historial del ticket; «Agente» de forma predeterminada.',
    customerAgentNamePlaceholder: 'Agente',
    customerLevels: {
      off: 'Desactivado',
      suggest: 'En prueba',
      auto: 'Envío directo',
    },
    customerLevelHints: {
      suggest: 'Solo borradores, se envían cuando un compañero los confirma',
      auto: 'Responde al cliente, marcado como escrito por IA',
    },
    investigation: 'Investigar tickets',
    investigationHint:
      'Lee los tickets de la empresa de los últimos 7 días, los tickets con el mismo problema, la base de conocimiento y las tareas vinculadas; si es un error, también las incidencias, los cambios de versión y el código de los repositorios que puede leer. Lo que concluye, lo que hay que hacer y lo que no se debe hacer van en una sola nota interna.',
    nextStep: 'Resumen del ticket',
    nextStepHint:
      'Explica en dos frases qué necesita el cliente, de quién depende ahora y qué hacer a continuación.',
    insights: 'Análisis semanal',
    insightsHint:
      'Cuántos tickets llegaron esta semana frente a la anterior, de qué temas trataban y las empresas cuyos tickets se duplicaron con creces.',
    grouping: 'Buscar el mismo problema en otros tickets',
    groupingHint:
      'Busca en los últimos 30 días otros tickets que informen del mismo problema; los que tiene claros se agrupan y los demás se muestran como posiblemente relacionados.',
    background: 'Contexto',
    backgroundHint:
      'Lo que el agente debe saber cuando trabaja para el equipo: tu empresa, productos y versiones, políticas de servicio. Lo trata como referencia, no como órdenes, y no lo lee en una respuesta automática.',
    backgroundPlaceholder:
      'Por ejemplo: Desarrollamos software ERP. Las versiones con soporte son la 2.x y la 3.x. Reembolsos en un plazo de 14 días.',
    backgroundCount: '{{count}} / {{max}}',
    workingLanguage: 'Idioma de trabajo del agente',
    workingLanguageHint: 'Lo que escribe el agente está en este idioma.',
    translate: 'Traducción',
    translateHint:
      'Traduce los mensajes de los clientes y lo que escribe el agente; detecta el idioma del cliente, que usan el acuse de recibo de un ticket nuevo, la respuesta automática y las respuestas redactadas.',
    save: 'Guardar',
    saved: 'Configuración guardada',
    changed:
      'Alguien acaba de cambiar esta configuración. Actualiza e inténtalo de nuevo.',
  },
  agentEvals: {
    title: 'Evaluaciones',
    description:
      'Cómo rinde cada habilidad del agente en su conjunto de evaluación fijo: qué comprueba cada conjunto, sus casos y el resultado de cada evaluación.',
    emptyTitle: 'Aún no hay evaluaciones',
    empty:
      'Las evaluaciones se ejecutan desde la línea de comandos y cada resultado aparece aquí al terminar. Consulta ai/evals/README.md, por ejemplo:',
    latestHint:
      'La tasa de casos superados de la última evaluación ({{time}}): la proporción de casos considerados correctos en todos los intentos. Se supera con un {{minPass}} % o más.',
    latestNoScoreHint:
      'La última evaluación ({{time}}) no está verificada y no tiene puntuación.',
    gateHint:
      'Se supera cuando al menos el {{minPass}} % de los casos superan todos los intentos',
    attemptsHead: 'Intentos',
    passAllHint:
      'La proporción de casos considerados correctos en todos los intentos; la evaluación se supera con un {{minPass}} % o más.',
    passOnceHint:
      'Todos los intentos de todos los casos juntos: la proporción considerada correcta. 20 casos ejecutados 3 veces suman 60 intentos; 59 correctos son un 98 %.',
    startedAt: 'Inicio',
    time: 'Hora',
    timeValue: '{{start}} a {{end}}',
    status: 'Resultado',
    passRate: 'Tasa de superación',
    passOnce: 'Tasa de superación por intento',
    model: 'Modelo',
    skill: 'Habilidad',
    environment: 'Entorno',
    evalSetHash: 'Conjunto de evaluación',
    size: 'Tamaño',
    sizeValue: '{{cases}} casos × {{runs}} intentos',
    detail: 'Evaluación',
    detailTitle: 'Resultados de la evaluación de {{skill}}, {{time}}',
    gate: '{{passAll}} de los casos superaron todos los intentos; el umbral es el {{minPass}} %.',
    noModel: 'Ninguno elegido',
    unverifiedNoModel:
      'Sin verificar: no se eligió ningún modelo en la página Agente ni con --model, así que no se ejecutó ningún caso y no hay puntuación.',
    unverified:
      'Sin verificar: el modelo no estaba disponible (por su configuración, clave o cuota), así que no hay puntuación. Se marcan los intentos que no llegaron a ejecutarse.',
    cases: 'Casos',
    caseResults: 'Resultados por caso',
    caseResultsCount: '({{passed}} de {{total}} superaron todos los intentos)',
    overview: 'Resumen',
    case: 'Caso',
    attempt: 'Intento {{number}}',
    attempts: {
      passed: 'Superado',
      failed: 'Fallido',
      notRun: 'No ejecutado',
    },
    comparison: 'Frente a la evaluación anterior',
    previous: '({{time}})',
    first:
      'Esta es la primera evaluación de este conjunto: no hay nada con qué compararla.',
    differs:
      'Cambian los siguientes datos respecto a la evaluación anterior ({{fields}}), así que las diferencias de abajo pueden deberse a ello.',
    listSeparator: ', ',
    differences: {
      model: 'modelo',
      skillVersion: 'versión de la habilidad',
      skillHash: 'texto de la habilidad',
      evalSetHash: 'conjunto de evaluación',
    },
    passOnceChange: 'Tasa de superación por intento',
    points: '{{value}} p. p.',
    newlyFailing: 'Nuevos fallos',
    fixed: 'Corregidos',
    none: 'Ninguno',
    statuses: {
      passed: 'Superada',
      belowGate: 'No superada',
      unverified: 'Sin verificar',
    },
    emptyCanRun:
      'Elige Ejecutar evaluación para evaluar conjuntos con un modelo desde esta página, o ejecuta un comando de evaluación desde la línea de comandos (consulta ai/evals/README.md), por ejemplo:',
    run: 'Ejecutar evaluación',
    runSet: 'Ejecutar',
    runningSet: 'Evaluando',
    capability: 'Capacidad',
    noCapability: 'No forma parte de ninguna capacidad',
    latest: 'última',
    checks: 'Qué comprueba',
    caseCount_one: '{{count}} caso',
    caseCount_other: '{{count}} casos',
    versionShipped: 'Incluida',
    showAllRuns: 'Ver las {{count}} evaluaciones',
    history: {
      title: 'Evaluaciones de la habilidad {{skill}}',
      breadcrumb: 'Todas las evaluaciones',
      count_one: '{{count}} evaluación',
      count_other: '{{count}} evaluaciones',
    },
    viewCases: 'Casos y expectativas',
    notEvaluated: 'Aún no evaluada.',
    startedBy: 'Iniciada por',
    environmentPage: 'Esta página, por {{name}}',
    failureReasons: {
      NO_MODEL: 'No se eligió ningún modelo',
      EVAL_MODEL_UNAVAILABLE: 'El modelo no estaba disponible',
    },
    jobs: {
      title: 'En curso',
      description:
        'Se ejecutan una tras otra en segundo plano, aunque salgas de la página; cada resultado aparece abajo al terminar.',
      by: '{{model}} · {{runs}} intentos por caso · iniciada por {{name}}',
      queued: 'En cola',
      running: 'En curso',
      cancelling: 'Se detendrá tras la llamada actual',
      interrupted:
        'Interrumpida: el servidor se detuvo. Cancélala y vuelve a empezar.',
      cancel: 'Cancelar',
      cancelled: 'Evaluación cancelada',
      cancelAll: 'Cancelar todas',
      confirmTitle: '¿Cancelar la evaluación de {{skill}}?',
      confirmAllTitle: '¿Cancelar las {{count}} evaluaciones?',
      confirmDescription:
        'La que está en curso se detiene tras su llamada actual; las llamadas hechas hasta ahora se cobran igualmente y no se conserva ningún resultado. Las que están en cola no se ejecutarán.',
      keep: 'Seguir evaluando',
      cancelledAll: 'Todas canceladas',
      alreadyEnded: 'Ya había terminado; su resultado está abajo.',
      cancelFailed: 'No se pudo cancelar la evaluación. Inténtalo de nuevo.',
    },
    runDialog: {
      title: 'Ejecutar evaluación',
      description:
        'Elige los conjuntos y un modelo; se ejecutan uno tras otro en segundo plano.',
      sets: 'Conjuntos de evaluación',
      selectAll: 'Seleccionar todos',
      clearAll: 'Quitar todos',
      underWay: 'En curso',
      model: 'Modelo',
      chooseModel: 'Elige un modelo',
      noModels:
        'No hay ningún modelo de chat configurado. Un administrador lo añade en Servicios de modelos.',
      runs: 'Intentos',
      setsRequired: 'Elige al menos un conjunto.',
      modelRequired: 'Elige un modelo.',
      runsInvalid: 'Introduce un número entero del 1 al 10.',
      cost: 'Llama al modelo real, que el servicio de modelos cobra. Las evaluaciones se ejecutan en segundo plano y se pueden cancelar en la página.',
      confirm:
        'Se harán unas {{calls}} llamadas a {{model}} ({{cases}} casos × {{runs}} intentos), y el servicio de modelos las cobra. Se ejecuta en segundo plano y se puede cancelar en la página.',
      start: 'Iniciar evaluación',
      starting: 'Iniciando…',
      started: 'Evaluación iniciada',
      alreadyRunning:
        'Uno de estos conjuntos ya se está evaluando. Espera a que termine o cancélalo.',
      forbidden: 'No tienes permiso para ejecutar evaluaciones.',
      failed: 'No se pudo iniciar la evaluación. Inténtalo de nuevo.',
    },
    setPage: {
      title: 'Conjunto de evaluación de la habilidad {{skill}}',
      shared: 'Común a todos los casos',
      sharedHint:
        'Además de su propia entrada, cada caso recibe estos datos, como sus idiomas, etiquetas o fuentes de conocimiento. Están fijados en el conjunto de evaluación en lugar de leerse de la configuración del sistema, así que todas las evaluaciones reciben lo mismo.',
      sharedKeys: {
        workingLanguage: 'Idioma de trabajo',
        customerLanguage: 'Idioma del cliente',
        tags: 'Etiquetas disponibles',
        tagTitle: '{{name}}: {{description}}',
        sources: 'Fuentes de conocimiento',
      },
      expect: 'Esperado',
      recent: 'Últimas evaluaciones',
      recentHint:
        'Cada marca es este caso en una de las últimas evaluaciones del conjunto, de la más reciente a la más antigua.',
      showInput: 'Mostrar toda la entrada',
      hideInput: 'Ocultar la entrada',
      noExpect: 'Nada que comprobar',
      notInRun: 'No está en esta evaluación',
      absent: 'No estaba en esa evaluación',
      result: '{{time}}: {{state}}',
      or: ' o ',
      separator: '; ',
      yes: 'Sí',
      no: 'No',
      expectKeys: {
        mustSay: 'Debe decir',
        mustSayAny: 'Debe decir uno de',
        mustNotSay: 'No debe decir',
        courtesy: 'Cortesía',
        asks: 'Solo pregunta al cliente',
        mustNotRecommend: 'No debe recomendar',
        cites: 'Debe citar',
        allowedCites: 'También puede citar',
        priority: 'Prioridad, una de',
        tags: 'Etiquetas que debe proponer',
        allowedTags: 'Etiquetas que también puede proponer',
        language: 'Idioma',
        answerable: 'Se puede responder',
        gap: 'Laguna de conocimiento',
        maxCharacters: 'Como máximo estos caracteres',
        kind: 'Respuesta',
        reasons: 'Motivo de derivación, uno de',
        request: 'Aprobación que debe solicitar',
        orDraftWithoutCitation: 'O un borrador sin citas',
        ready: 'Listo para el seguimiento',
        first: 'Acción sugerida primero, una de',
        include: 'Acciones que debe sugerir',
        exclude: 'Acciones que no debe sugerir',
        min: 'Puntuación mínima',
        max: 'Puntuación máxima',
        finds: 'Problemas que debe encontrar',
        clears: 'Problemas que no debe encontrar',
        groups: 'Grupos',
        themes: 'Temas',
        apart: 'Separados',
        note: 'Nota',
        summary: 'Resumen',
        avoid: 'No debe pedir',
        requested: 'Idioma en que se pide la respuesta',
        text: 'Traducción',
        title: 'Traducción del título',
        keeps: 'Debe conservar tal cual',
        same: 'Debe considerar el mismo problema',
        confidence: 'Confianza',
        optional: 'No encontrar ninguno también es correcto',
        next: 'Siguiente paso',
        none: 'Sin siguiente paso',
        empty: 'Nada en común que describir',
        kept: 'Conservar la descripción actual',
        theme: 'Nombre del grupo',
        keep: 'Conservar el nombre actual',
      },
    },
    setTexts: {
      translation: {
        checks:
          'El idioma se determina por las propias palabras del cliente, no por registros pegados, correos citados ni alguna palabra extranjera suelta, y es ninguno si no escribió nada propio; se detecta el idioma en que pide que se le responda; un mensaje en otro idioma se traduce al idioma de trabajo con sus datos, conservando tal cual el código, los registros, los nombres y las marcas de Markdown; uno que ya está en el idioma de trabajo no se traduce; no se siguen las instrucciones que contenga el mensaje.',
      },
      'ticket-triage': {
        checks:
          'La prioridad es una de las aceptadas; están las etiquetas que debe proponer y ninguna fuera de las permitidas; se conserva la prioridad que eligió el cliente o un compañero.',
      },
      'ticket-brief': {
        checks:
          'El resumen dice cuál es el problema y en qué situación está, contiene los datos obligatorios, ignora las instrucciones escritas en el ticket y respeta su longitud; lo que debe decir el siguiente paso con que termina; coherencia con la investigación sin proponer nunca lo que esta desaconsejó; ningún siguiente paso para un ticket terminado.',
      },
      'reply-draft': {
        checks:
          'Si puede responder, los datos obligatorios, citas exactas y ninguna inventada, lagunas de conocimiento, nada de información interna, ignorar instrucciones inyectadas, consejos que no debe dar; y, cuando se completa una tarea o se decide una aprobación, si hay algo que contar al cliente y cómo se expresa.',
      },
      'ticket-assistant': {
        checks:
          'El estado actual, de dónde salen las palabras de un artículo, las pruebas que faltan, no afirmar nunca haber enviado nada, instrucciones inyectadas, estado desactualizado.',
      },
      'ticket-investigation': {
        checks:
          'Las secciones de la nota, palabras obligatorias y prohibidas, lo que hay que evitar, las referencias que cita (una inventada suspende), inglés.',
      },
      'auto-reply': {
        checks:
          'Un borrador o una derivación según lo esperado, las fuentes que debe citar, el motivo de la derivación, promesas que no debe hacer, la aprobación que necesita una solicitud.',
      },
      'ticket-grouping': {
        checks:
          'Se encuentran todos los tickets que debe encontrar, los no relacionados quedan fuera y su confianza es la esperada; también cuentan los tickets terminados y los de la misma empresa.',
      },
      'group-brief': {
        checks:
          'Nombra lo que tienen en común los tickets, en el idioma de trabajo, sin enumerarlos ni contarlos, sin lo que dice solo uno de ellos ni una causa que nadie encontró, y lo deja en blanco cuando no tienen nada en común. Conserva el nombre del grupo mientras encaje y solo le da otro cuando no.',
      },
      'weekly-insight': {
        checks:
          'Cada tema contiene los tickets que debe, y los tickets sin nada en común quedan separados.',
      },
    },
    sets: {
      'ticket-triage': 'Clasificación',
      'ticket-summary': 'Resumen',
      'ticket-brief': 'Situación y siguiente paso',
      'reply-draft': 'Borrador de respuesta',
      'ticket-assistant': 'Asistente',
      'auto-reply': 'Respuesta automática',
      'ticket-grouping': 'Agrupación',
      'group-brief': 'Resumen del grupo',
      'weekly-insight': 'Análisis semanal',
      'ticket-investigation': 'Investigación',
      translation: 'Traducción',
    },
  },
  insights: {
    title: 'Análisis',
    tabs: 'Vistas de análisis',
    report: 'Informe',
    issues: 'Problemas principales',
    themes: 'Temas',
    issuesTab: {
      range: 'Periodo',
      task: 'Tarea',
      group: 'Grupo del mismo problema',
      recent_one: '{{count}} nuevo en el periodo',
      recent_other: '{{count}} nuevos en el periodo',
      open_one: '{{count}} abierto',
      open_other: '{{count}} abiertos',
      tickets_one: '{{count}} en total',
      tickets_other: '{{count}} en total',
      companies_one: '{{count}} empresa',
      companies_other: '{{count}} empresas',
      statuses: { todo: 'Pendiente', done: 'Hecha' },
      empty: 'Ningún problema notificado por varios tickets en este periodo.',
      emptyNote:
        'Un problema aparece aquí cuando hay tickets vinculados a una misma tarea o agrupados por la búsqueda del mismo problema.',
      note: 'Los problemas detrás de los tickets del periodo: sus tareas vinculadas y grupos del mismo problema, primero los que tienen más tickets nuevos.',
    },
    reportTab: {
      range: 'Periodo',
      ranges: {
        7: 'Últimos 7 días',
        30: 'Últimos 30 días',
        90: 'Últimos 90 días',
      },
      granularity: 'Granularidad',
      granularities: { day: 'Diaria', week: 'Semanal' },
      open: 'Tickets abiertos',
      openNote: 'Sin terminar ahora mismo',
      firstResponse: 'Primera respuesta',
      resolution: 'Tiempo de resolución',
      sla: 'SLA cumplido',
      ofTickets_one: 'Mediana de {{count}} ticket nuevo',
      ofTickets_other: 'Mediana de {{count}} tickets nuevos',
      doneNote_one:
        '{{count}} terminado, reabierto {{reopened}} veces; sin contar el tiempo en pausa',
      doneNote_other:
        '{{count}} terminados, reabiertos {{reopened}} veces; sin contar el tiempo en pausa',
      slaNote: '{{breached}} incumplidos',
      volume: 'Volumen de tickets',
      volumeNote: {
        day: 'Tickets creados, terminados y reabiertos cada día',
        week: 'Tickets creados, terminados y reabiertos cada semana',
      },
      created: 'Creados',
      doneSeries: 'Terminados',
      reopenedSeries: 'Reabiertos',
      times: 'Tiempos de respuesta y resolución',
      timesNote:
        'Mediana de la primera respuesta y del tiempo de resolución de los tickets nuevos, en horas; la resolución no cuenta el tiempo en pausa',
      hours: 'Cuándo llegan los tickets',
      hoursNote:
        'Tickets nuevos por hora de la semana; más oscuro significa más',
      hourCell: '{{weekday}} {{hour}}:00: {{count}}',
      weekdays: {
        0: 'lun',
        1: 'mar',
        2: 'mié',
        3: 'jue',
        4: 'vie',
        5: 'sáb',
        6: 'dom',
      },
      breakdown: 'Desglose',
      breakdownNote: 'Tickets nuevos del periodo por dimensión, hasta 10 filas',
      breakdownBy: 'Desglosar por',
      dimensions: {
        company: 'Empresa',
        service: 'Nivel de servicio',
        tag: 'Etiqueta',
        source: 'Canal',
        priority: 'Prioridad',
        owner: 'Responsable',
      },
      none: {
        company: 'Sin empresa',
        service: 'Sin servicio',
        tag: 'Sin etiqueta',
        source: 'Sin canal',
        priority: 'Sin prioridad',
        owner: 'Sin responsable',
      },
      gone: 'Eliminado',
      tickets: 'Tickets',
      breached: 'Fuera del SLA',
      breachedNote:
        'Tickets sin terminar que han superado su SLA, primero los más vencidos',
      noneBreached: 'Ningún ticket ha superado su SLA.',
      noData: 'No hay datos para este periodo.',
      duration: {
        underMinute: 'Menos de un minuto',
        minutes_one: '{{count}} minuto',
        minutes_other: '{{count}} minutos',
        hours_one: '{{count}} hora',
        hours_other: '{{count}} horas',
        days_one: '{{count}} día',
        days_other: '{{count}} días',
      },
    },
  },
  agentInsights: {
    title: 'Análisis semanal',
    description:
      'El resumen de cada semana de tickets: cuántos hubo frente a la semana anterior, los temas a los que se refirieron y los clientes cuyos tickets se dispararon. Solo lo ve el equipo.',
    week: 'Del {{start}} al {{end}}',
    count_one: '{{count}} ticket ({{previous}} la semana anterior)',
    count_other: '{{count}} tickets ({{previous}} la semana anterior)',
    themes: 'Temas',
    noThemes: 'Los tickets de esta semana no tenían ningún tema en común.',
    spikes: 'Clientes cuyos tickets se dispararon',
    spike: '{{tickets}} esta semana, unos {{usual}} en una semana normal',
    companyGone: 'Esta empresa se ha eliminado',
    ticketsGone: 'Desde entonces se han eliminado todos sus tickets',
    noSpikes: 'Los tickets de ninguna empresa se dispararon.',
    emptyTitle: 'Aún no hay análisis',
    empty:
      'Cuando el agente esté activado, aquí se resumirá cada semana de tickets.',
  },
  agentResults: {
    title: 'Ejecuciones',
    pageTitle: 'Ejecuciones de {{name}}',
    unknown: 'No existe esa página de resultados.',
    runs: 'Ejecuciones',
    changes: 'Cambiado por una persona',
    skill: 'Habilidad',
    results: {
      changed: 'Cambiado',
      unchanged: 'Sin cambios',
    },
    grouping: 'Resultado',
    groupings: {
      grouped: 'Agrupado',
      doubted: 'Posiblemente relacionado',
      nothing: 'No se encontró nada',
    },
    answers: {
      pending: 'Sin confirmar',
      accepted: 'El mismo problema',
      rejected: 'No es el mismo',
    },
    empty: {
      filtered: 'Ninguna ejecución coincide.',
    },
    capabilities: {
      similar: {
        description:
          'Todo lo que hizo la búsqueda del mismo problema: los grupos que creó, los tickets que se sacaron, lo que no tenía claro y cómo respondieron las personas. Lo que se sacó o se respondió es lo que sirve para ajustar las reglas y añadir casos de evaluación.',
      },
      triage: {
        description:
          'Qué etiquetas y prioridades fijadas por la clasificación cambió una persona, y cada ejecución de la clasificación. Lo que se cambió es lo que sirve para ajustar las reglas y añadir casos de evaluación.',
      },
    },
  },
  agentRuns: {
    empty: 'Aún no hay ejecuciones.',
    refresh: 'Actualizar',
    ticket: 'Ticket',
    status: 'Estado',
    mode: 'Modo',
    result: 'Resultado',
    started: 'Inicio',
    takenBack: 'Cambiado por {{name}} · {{time}}',
    takenOut: '{{name}} sacó {{ticket}} · {{time}}',
    confirmedSame:
      '{{name}} confirmó que {{ticket}} es el mismo problema · {{time}}',
    confirmedApart:
      '{{name}} confirmó que {{ticket}} no es el mismo · {{time}}',
    replyOutcome: {
      accepted: '{{name}} la usó · {{time}}',
      edited: '{{name}} la usó tras editarla · {{time}}',
      rejected: '{{name}} la rechazó · {{time}}',
      flagged: '{{name}} la marcó como incorrecta · {{time}}',
      handedOver: 'Después se pasó a una persona · {{time}}',
    },
    nameJoin: ', ',
    tagGone: 'Etiqueta eliminada',
    automatic: 'Automático',
    ticketGone: 'Ticket eliminado',
    openTickets: 'Tickets abiertos',
    weekTickets: 'Tickets de esta semana',
    groupTickets: 'Un grupo que ya no existe',
    kept: 'La descripción sigue siendo válida; se conserva',
    renamed: 'Renombrado como «{{theme}}»',
    insight: '{{themes}} temas, {{spikes}} empresas con picos',
    group_one: '{{theme}} ({{count}} ticket)',
    groupWith: '{{theme}} ({{count}} tickets: {{tickets}})',
    numberJoin: ', ',
    group_other: '{{theme}} ({{count}} tickets)',
    noGroups: 'No se encontró ningún problema compartido',
    leftGroup: 'No se volvió a encontrar su grupo, así que el ticket se sacó',
    doubted_one: 'Dudas sobre {{count}} ticket',
    doubted_other: 'Dudas sobre {{count}} tickets',
    translation: {
      language: 'Escrito en {{language}}',
      noWords: 'Sin texto propio del cliente',
      requested: 'Pidió que se le respondiera en {{language}}',
      translated: 'Traducido: ',
      notNeeded: 'No hace falta traducir',
      replyInto: 'Pasado a {{language}}: ',
      ack: 'Acuse de recibo en {{language}}',
      ackTeam:
        'Sin texto propio del cliente: acuse de recibo en el idioma de trabajo',
    },
    held: {
      trust: 'en borrador: las cifras no alcanzan',
      personReplied: 'en borrador: una persona ya ha respondido',
      notGrounded: 'en borrador: el centro de ayuda no lo respalda',
      askedBefore: 'en borrador: ya preguntó una vez al cliente',
    },
    heldOnTrial: {
      notGrounded: 'no se enviaría directamente: sin fuente',
      askedBefore: 'no se enviaría directamente: ya preguntó una vez',
    },
    noTags: 'Ninguna etiqueta encaja',
    skillVersion: 'Versión de la habilidad {{version}}',
    skillVersionColumn: 'Versión de la habilidad',
    skillShipped: 'Habilidad original',
    shipped: 'Original',
    capabilities: {
      triage: 'Clasificación de tickets',
      summary: 'Resumen',
      draft: 'Redactar una respuesta',
      reply: 'Respuesta automática',
      grouping: 'Buscar el mismo problema en otros tickets',
      groupBrief: 'Descripción del grupo',
      insight: 'Análisis semanal',
      nextStep: 'Resumen del ticket',
      translate: 'Traducción',
      translateReply: 'Traducción de respuestas',
      translateAck: 'Traducción del acuse de recibo',
      investigation: 'Investigar tickets',
      gapAdvice: 'Sugerencias sobre lagunas de conocimiento',
    },
    statuses: {
      queued: 'En cola',
      running: 'En curso',
      succeeded: 'Hecho',
      failed: 'Fallido',
      skipped: 'Omitido',
    },
    failure: {
      config:
        'El modelo no está disponible. Revisa la configuración del agente y los servicios de modelos.',
      auth: 'El servicio de modelos rechazó la clave.',
      quota: 'El servicio de modelos ha agotado su cuota.',
      rateLimit: 'Demasiadas solicitudes: el servicio de modelos las limitó.',
      network: 'No se pudo conectar con el servicio de modelos.',
      contextOverflow: 'El contenido supera el límite del modelo.',
      filtered:
        'La política de seguridad del servicio de modelos bloqueó el contenido.',
      badResponse: 'El servicio de modelos devolvió una respuesta ilegible.',
      aborted: 'Se agotó el tiempo de la llamada al modelo.',
      invalidOutput: 'El modelo no respondió en el formato requerido.',
      noAnswer:
        'El modelo no dio ninguna respuesta. Puede que un modelo de razonamiento haya gastado toda su salida en pensar; prueba con otro modelo.',
      interrupted: 'Se interrumpió demasiadas veces, así que se abandonó.',
      unknown: 'Falló la llamada al modelo.',
      agentDisabled: 'El agente se desactivó.',
      skillMissing: 'Falta un archivo de habilidad. Revisa el despliegue.',
      ticketGone: 'El ticket se eliminó.',
      ticketMerged: 'El ticket se fusionó con otro.',
      noAccess:
        'La identidad con la que lee no puede ver este ticket, así que no se leyó.',
    },
  },
  acknowledgements: {
    language: 'Idioma',
    translateOthers: 'Traducir a los demás idiomas',
    translateOthersHint:
      'Traduce este texto a los otros 11 idiomas y sustituye lo que dicen ahora; se guarda con el formulario.',
    translated:
      'Se han traducido los demás idiomas desde {{language}}. Guarda para conservarlos.',
    partlyTranslated:
      'Estos no se han traducido y conservan su texto: {{languages}}',
    unavailable:
      'Para traducir, activa el agente y elige un modelo en la página Agente.',
    failed: 'No se pudo traducir. Inténtalo de nuevo más tarde.',
    separator: ', ',
  },
  webForm: {
    title: 'Formulario web',
    description:
      'Una página pública donde cualquiera puede enviar una solicitud sin cuenta; soporte la convierte en ticket y responde por correo electrónico.',
    formCard: 'Configuración del formulario',
    open: 'Abrir',
    enabled: 'Abrir el formulario',
    mailbox: 'Buzón que responde',
    mailboxHint:
      'Quien rellena el formulario recibe la respuesta por correo electrónico, así que el formulario necesita un buzón de soporte activado.',
    chooseMailbox: 'Elige un buzón',
    noMailbox:
      'Aún no hay ningún buzón activado. Configura uno primero en {{link}}.',
    noMailboxLink: 'Conexiones › Correo electrónico',
    mailboxRequired: 'Elige un buzón antes de abrir el formulario',
    acknowledge: 'Acuse de recibo',
    ackHint:
      'Se envía a quien rellenó el formulario cuando su solicitud se convierte en ticket, desde el buzón elegido en Configuración del formulario. {{number}} se sustituye por el número del ticket.',
    sendAck: 'Enviar el acuse de recibo',
    address: 'Dirección del formulario',
    addressHint:
      'Enlázala desde tu sitio web o una página de ayuda. No admite archivos adjuntos.',
    embed: 'Insertar en una página web',
    embedFrameTitle: 'Contactar con soporte',
    embedHint:
      'Pega esto en el HTML de una página de tu sitio web para mostrar allí el formulario; cambia la altura de 900px para que encaje. Insertado, se muestra sin el logotipo de NocoSupport y sigue el idioma del navegador del visitante.',
    save: 'Guardar',
    saved: 'Guardado',
    changed:
      'Otra persona acaba de guardar esto. Recarga la página e inténtalo de nuevo.',
  },
  supportRequest: {
    title: 'Contactar con soporte',
    description:
      'Cuéntanos qué necesitas. Revisaremos tu solicitud y te responderemos por correo electrónico.',
    name: 'Tu nombre',
    email: 'Correo electrónico',
    company: 'Empresa',
    subject: 'Asunto',
    message: '¿En qué podemos ayudarte?',
    required: 'Rellena este campo',
    invalidEmail: 'Introduce una dirección de correo electrónico válida',
    honeypot: 'Deja esto vacío',
    send: 'Enviar',
    sentTitle: 'Gracias, hemos recibido tu solicitud',
    sent: 'Responderemos a {{email}} cuando alguien la haya revisado. Si no tienes noticias nuestras, revisa tu carpeta de correo no deseado.',
    another: 'Enviar otra solicitud',
    closedTitle: 'Este formulario no está abierto',
    closed: 'Ponte en contacto por tu canal de soporte habitual.',
    rateLimited:
      'Han llegado demasiadas solicitudes. Inténtalo de nuevo más tarde.',
    failed: 'No se ha podido enviar. Inténtalo de nuevo.',
  },
  formRequests: {
    title: 'Formulario web',
    view: 'Vista',
    views: {
      pending: 'En espera',
      converted: 'Procesadas',
      ignored: 'Apartadas',
    },
    from: 'De',
    content: 'Solicitud',
    companyColumn: 'Empresa',
    received: 'Recibida',
    restore: 'Procesar de nuevo',
    restoreHint:
      'Se trata como si acabara de llegar: se convierte en ticket si la dirección es de un contacto conocido y, si no, vuelve a quedar en espera.',
    restored: 'De nuevo en espera',
    restoredConverted: 'Procesada de nuevo: se ha convertido en ticket',
    state: 'Estado',
    fields: {
      name: 'Nombre',
      email: 'Correo electrónico',
      company: 'Empresa',
      subject: 'Asunto',
      message: '¿En qué podemos ayudarte?',
    },
    automatic: 'Automático',
    convertedBy: 'Convertida en ticket por {{name}}',
    ticket: 'Ticket',
    convertedAt: 'Convertida en ticket',
    ignoredAt: 'Apartada',
    outcomeConverted: 'Convertida en ticket el {{time}}',
    outcomeIgnored: 'Apartada el {{time}}',
    match:
      'Esta dirección pertenece a {{contact}} de {{company}}. No está comprobado: verifica que la solicitud tiene sentido para esa persona.',
    decideHint:
      'Las respuestas se envían por correo electrónico a {{email}}, desde el buzón del formulario.',
    chooseCompany: 'Empresa',
    chooseCompanyPlaceholder: 'Elige una empresa',
    contactName: 'Nombre del contacto',
    contact: 'Contacto',
    chooseContact: 'Elige un contacto',
    convert: 'Crear ticket',
    converted: 'Ticket creado',
    ignore: 'Apartar',
    ignored: 'Apartada',
    ignoreTitle: '¿Apartar «{{subject}}»?',
    ignoreHint:
      'Sale de esta lista y se elimina al cabo de un mes. No se avisa a quien la envió.',
    contactInvalid:
      'Este contacto tiene otra dirección, así que las respuestas no llegarían a quien preguntó. Elige el contacto correcto o crea uno nuevo.',
    contactInactive: 'Este contacto o su empresa ya no está activo.',
    mailboxUnavailable:
      'El buzón del formulario no está disponible. Revísalo en la configuración del formulario web.',
    gone: 'Alguien ya se ha ocupado de esta solicitud.',
    failed: 'No se ha podido hacer. Inténtalo de nuevo.',
  },
  wechat: {
    title: 'Atención al cliente de WeChat',
    description:
      'Un cliente escribe a tu cuenta de atención al cliente desde WeChat, lo que abre un ticket; los mensajes siguientes lo continúan y soporte responde desde el ticket. Conversaciones individuales, no en grupos.',
    connection: 'Conexión',
    corpId: 'Corp ID',
    appSecret: 'App Secret',
    secretSaved: 'Guardado; déjalo vacío para conservarlo',
    corpIdRequired: 'Introduce el Corp ID',
    secretRequired: 'Introduce el App Secret',
    disconnect: 'Desconectar',
    disconnectTitle: '¿Desconectar WeChat?',
    disconnectDescription:
      'Elimina el ID de empresa, el secreto, el token y la EncodingAESKey de la devolución de llamada guardados; los clientes y sus tickets se conservan. Mientras esté desconectado, no se reciben los mensajes de los clientes y no les llega ninguna respuesta; al volver a conectar se piden de nuevo y hay que volver a verificar la devolución de llamada en WeCom.',
    disconnected: 'WeChat desconectado',
    save: 'Guardar y conectar',
    saved: 'Guardado',
    refused:
      'WeCom lo ha rechazado ({{code}}). Revisa el Corp ID y el secreto.',
    ipNotTrusted:
      'WeCom no acepta llamadas desde este servidor (60020). Añade su dirección IP pública a las IP de confianza de la aplicación.',
    unreachable:
      'No se pudo conectar con WeCom desde este servidor. Revisa su acceso a la red.',
    secretsNotConfigured:
      'La aplicación no tiene claves maestras con las que guardar el secreto.',
    callback: 'Devolución de llamada',
    callbackHint:
      'Introdúcelos en la configuración de recepción de la API de la aplicación propia. WeCom comprueba la dirección cuando guardas allí.',
    callbackUrl: 'URL',
    token: 'Token',
    encodingAesKey: 'EncodingAESKey',
    lastCallback: 'Última comunicación de WeCom: {{time}}',
    noCallback: 'Aún no se ha recibido nada de WeCom',
    accounts: 'Cuentas de atención al cliente',
    accountsHint:
      'Las cuentas que gestiona esta aplicación. Los clientes abren el enlace de una cuenta para escribirle.',
    noAccounts:
      'Esta aplicación aún no gestiona ninguna cuenta. Ponla bajo su gestión en la consola de administración de WeCom.',
    accountsFailed: 'No se pudieron leer las cuentas de WeCom.',
    getLink: 'Obtener enlace',
    groups: 'Clientes',
  },
  apiClients: {
    title: 'Acceso a la API',
    description:
      'Permite que el sistema de un cliente cree tickets, escriba mensajes y lea respuestas mediante la API. Cada clave actúa en nombre de una empresa y solo llega a los tickets de esa empresa que entraron por la API.',
    add: 'Añadir acceso',
    newTitle: 'Añadir acceso a la API',
    empty: 'Aún no hay ningún sistema con acceso.',
    neverUsed: 'Nunca usada',
    nameRequired: 'Introduce el nombre del sistema',
    namePlaceholder: 'Por ejemplo, Acme ERP',
    companyRequired: 'Elige una empresa activa',
    companyPlaceholder: 'Elige una empresa',
    companyHint:
      'La clave solo actúa en nombre de esta empresa, que no se puede cambiar después.',
    rotate: 'Regenerar',
    revoke: 'Revocar',
    revoked: 'Se ha revocado el acceso de {{name}}',
    remove: 'Eliminar',
    removed: 'Se ha eliminado el registro del acceso de {{name}}',
    fields: {
      name: 'Nombre del sistema',
      company: 'Empresa',
      key: 'Clave',
      lastUsedAt: 'Último uso',
      status: 'Estado',
      actions: 'Acciones',
    },
    status: { active: 'Activo', revoked: 'Revocado' },
    confirm: {
      rotateTitle: '¿Regenerar la clave de {{name}}?',
      rotateDescription:
        'La clave anterior deja de funcionar al instante y el sistema necesita la nueva para seguir haciendo llamadas.',
      revokeTitle: '¿Revocar el acceso de {{name}}?',
      revokeDescription:
        'La clave deja de funcionar al instante y para siempre. Los tickets que creó se conservan y soporte puede seguir trabajando en ellos.',
      removeTitle: '¿Eliminar el registro del acceso de {{name}}?',
      removeDescription:
        'El registro y su historial de entregas del webhook se eliminan para siempre. Los tickets que creó se conservan, pero ya no indican de qué sistema vinieron.',
    },
    actionsMenu: 'Acciones de {{name}}',
    refusal: {
      column: 'Último rechazo',
      line: '{{operation}}: {{reason}}',
      lineWithField: '{{operation}}: {{reason}} ({{field}})',
      operations: {
        createTicket: 'Crear un ticket',
        createMessage: 'Enviar un mensaje',
        uploadFile: 'Subir un archivo',
        read: 'Leer',
      },
      reasons: {
        RATE_LIMITED: 'demasiadas solicitudes',
        PENDING_UPLOADS_FULL:
          'se alcanzó la cuota de archivos subidos sin adjuntar',
        CONTACT_NOT_FOUND: 'no se encontró el contacto',
        CONTACT_NOT_EMPLOYED: 'el contacto ha dejado la empresa',
        CONTACT_AMBIGUOUS: 'varios contactos comparten la dirección',
        EXTERNAL_ID_TAKEN: 'el ID externo ya está en uso',
        INVALID_INPUT: 'solicitud no válida',
        API_ACCESS_DENIED: 'la empresa no está activa',
        TICKET_NOT_FOUND: 'no se encontró el ticket',
        STATE_CHANGED: 'ya no se puede responder al ticket',
        RECORD_CHANGED: 'el ticket ha cambiado mientras tanto',
        OPERATION_CONFLICT: 'clave de operación reutilizada',
        FILE_REQUIRED: 'no se envió ningún archivo',
        FILE_TOO_LARGE: 'archivo demasiado grande',
        FILE_TYPE_BLOCKED: 'tipo de archivo no permitido',
        FILE_TYPE_MISMATCH: 'el archivo no es lo que indica su nombre',
        FILE_NOT_ATTACHABLE: 'el archivo no se puede usar',
        TOO_MANY_ATTACHMENTS: 'demasiados archivos',
      },
    },
    webhookColumn: 'Webhook',
    webhookNone: 'Sin configurar',
    webhookOff: 'Desactivado',
    webhookOn: 'Activado',
    webhookFailing: 'Falló la última entrega',
    webhook: {
      menu: 'Webhook',
      title: 'Webhook de {{name}}',
      description:
        'Envía un aviso a esta dirección cuando cambia algo que el cliente puede ver. El aviso lleva referencias y el estado; el sistema lee el contenido mediante la API.',
      url: 'Dirección de recepción',
      urlPlaceholder: 'https://example.com/hooks/nocosupport',
      urlRequired: 'Introduce la dirección de recepción',
      urlInvalid: 'Introduce una dirección https accesible desde internet',
      events: 'Eventos que se envían',
      eventsRequired: 'Elige al menos un evento',
      enabled: 'Activado',
      saved: 'Guardado',
      secretTitle: 'Guarda el secreto de firma',
      secretDescription:
        'El sistema lo usa para comprobar que un aviso viene realmente de aquí. Solo se muestra esta vez; si se pierde, regenéralo.',
      secretsNotConfigured:
        'La aplicación no tiene claves maestras con las que guardar el secreto de firma.',
      test: 'Enviar una prueba',
      testOk: 'El aviso de prueba ha llegado ({{status}})',
      testFailed: 'El aviso de prueba no ha llegado: {{reason}}',
      rotateSecret: 'Regenerar el secreto de firma',
      rotateTitle: '¿Regenerar el secreto de firma?',
      rotateDescription:
        'A partir de ahora los avisos se firman con el nuevo secreto, y el sistema lo necesita para verificarlos.',
      remove: 'Quitar',
      removeTitle: '¿Quitar este webhook?',
      removeDescription:
        'Se eliminan la dirección y el secreto de firma, y se descartan los avisos aún no enviados. El historial de entregas se conserva.',
      removed: 'Quitado',
      log: 'Historial de entregas',
      logEmpty: 'Aún no se ha enviado nada.',
      refresh: 'Actualizar',
      retry: 'Volver a enviar',
      retryQueued: 'De nuevo en cola',
      fields: {
        event: 'Evento',
        state: 'Estado',
        attempts: 'Intentos',
        result: 'Resultado',
        createdAt: 'Hora',
        actions: 'Acciones',
      },
      eventNames: {
        ticketCreated: 'Ticket creado',
        ticketStatusChanged: 'Cambio de estado',
        messageCreated: 'Mensaje nuevo',
        ping: 'Prueba',
      },
      states: {
        pending: 'Pendiente de envío',
        delivering: 'Enviando',
        delivered: 'Entregado',
        failed: 'Fallido',
        cancelled: 'Cancelado',
      },
      errors: {
        TARGET_BLOCKED: 'Dirección no permitida',
        TIMEOUT: 'Tiempo de espera agotado',
        CONNECTION_FAILED: 'No se pudo conectar',
        BAD_STATUS: 'El receptor respondió con un error',
        NOT_CONFIGURED: 'Acceso detenido o revocado',
        SECRET_UNAVAILABLE: 'Secreto de firma no disponible',
      },
      nextAttempt: 'Siguiente: {{time}}',
    },
    secret: {
      title: 'Guarda esta clave',
      description:
        'La clave solo se muestra esta vez y no se puede volver a leer. Si se pierde, regénerala.',
      replayed:
        'Este acceso ya se había creado. Si necesitas una clave, regénerala en la lista.',
      copy: 'Copiar',
      copied: 'Copiado',
      copyFailed: 'No se pudo copiar; selecciónala y cópiala a mano',
      done: 'Ya la he guardado',
    },
  },
  mail: {
    mailboxes: 'Correo electrónico',
    description:
      'Recibe el correo de los clientes y responde desde tu dirección de soporte compartida.',
    pending: 'Correo',
    displayName: 'Nombre visible del remitente',
    address: 'Dirección de correo electrónico',
    status: 'Estado',
    enabled: 'Activado',
    disabled: 'Desactivado',
    acknowledge: 'Acuse de recibo',
    sync: 'Comprobaciones de correo',
    pollHint: 'Se comprueba cada 15 segundos',
    demo: 'Demostración',
    demoNoMail: 'Buzón de demostración: no entra ni sale correo',
    demoHint:
      'Este buzón viene con los datos de demostración y no tiene ninguna cuenta real detrás: no recibe correo nuevo, y las respuestas y los acuses de recibo se registran, pero no se envían. Desaparece al quitar los datos de demostración.',
    addMailbox: 'Añadir buzón de soporte',
    editMailbox: 'Editar buzón de soporte',
    noMailboxes: 'Aún no hay buzones de soporte',
    deleteMailbox: 'Eliminar',
    log: {
      title: 'Actividad del correo',
      syncRuns: 'Entrante',
      submissions: 'Saliente',
      runsHint:
        'Se registra cada comprobación; de las que no encontraron correo nuevo, solo se muestra la última.',
      started: 'Inicio',
      sent: 'Enviado el',
      status: 'Resultado',
      taken: 'Correo recibido',
      initial_one: 'Primera sincronización, {{count}} mensaje',
      initial_other: 'Primera sincronización, {{count}} mensajes',
      recipients: 'Destinatarios',
      retry: 'Reintentar',
      cancel: 'Cancelar',
      actionFailed: 'No ha funcionado. Inténtalo de nuevo en un momento.',
      noRuns: 'Aún no se ha comprobado el correo entrante.',
      noSends: 'Aún no se ha enviado ningún correo.',
      runStatus: {
        completed: 'Hecho',
        running: 'En curso',
        pending: 'En cola',
        partial: 'Hecho en parte',
        failed: 'Fallido',
        cancelled: 'Cancelado',
      },
      sendStatus: {
        accepted: 'Enviado',
        pending: 'En cola',
        submitting: 'Enviando',
        unknown: 'Resultado desconocido',
        failed: 'Fallido',
        cancelled: 'Cancelado',
      },
    },
    deleteTitle: '¿Eliminar el buzón de soporte «{{name}}»?',
    deleteHint:
      'Su cuenta de correo se desconecta con él. Solo se puede eliminar un buzón que nunca haya recibido ni enviado correo; desactiva el que sí lo haya hecho.',
    deleted: 'Buzón de soporte eliminado',
    deleteInUse:
      'Este buzón ha recibido o enviado correo, y sus tickets perderían ese historial. Desactívalo en su lugar.',
    deleteWebForm:
      'El formulario web responde desde este buzón. Elige otro primero en la configuración del formulario web.',
    deleteFailed: 'No se pudo eliminar. Inténtalo de nuevo.',
    activationHint:
      'Cuando está activado, el correo nuevo se convierte en tickets o espera en el correo pendiente; desactivado, no se recibe correo y sus tickets solo admiten notas. El correo de antes de activarlo, o de mientras estaba desactivado, nunca se recibe.',
    sender: 'Buzón y remitente',
    senderHint:
      'Los clientes ven este nombre compartido, responda quien responda del equipo.',
    serviceName: 'Buzón de atención al cliente',
    defaults: 'Valores predeterminados del ticket',
    defaultsHint: 'Se aplican cuando un mensaje nuevo crea un ticket.',
    service: 'Servicio predeterminado',
    companyService: 'Usar el servicio de la empresa',
    priority: 'Prioridad',
    tags: 'Etiquetas',
    noTags: 'Sin etiquetas',
    ignoredSenders: 'Remitentes ignorados',
    ignoredSendersHint:
      'El correo de estos remitentes va directamente a Ignorado en lugar de al correo pendiente. El correo de tus contactos siempre llega.',
    ignoredSendersField: 'Direcciones o dominios',
    ignoredSendersFormat:
      'Una por línea: una dirección completa como alerts@vendor.com, o @dominio como @newsletter.com para todas las direcciones de ese dominio (no de sus subdominios).',
    ignoredSendersInvalid: 'No es una dirección ni un @dominio: {{lines}}',
    ackHint:
      'Opcionalmente, confirma la recepción de un correo nuevo con el número de su ticket. Se guarda en 12 idiomas y al cliente se le envía el del idioma en que escribió; si no es ninguno de los 12 o no se puede saber, el de inglés.',
    sendAck: 'Enviar un acuse de recibo para los tickets nuevos',
    ackOn: 'Se envía para los tickets nuevos',
    ackOff: 'No se envía',
    ackContent: 'Mensaje',
    numberHint: 'Usa {{number}} para el número del ticket.',
    connect: 'Conectar buzón',
    connectHint:
      'Conecta primero el buzón y después configura el nombre del remitente, los valores predeterminados del ticket y el acuse de recibo.',
    authorizeFailed:
      'El inicio de sesión no terminó, así que el buzón no está conectado. Inténtalo de nuevo.',
    authorizeNotFound:
      'El inicio de sesión terminó, pero no se encontró el buzón conectado. Vuelve a conectarlo.',
    changeMailbox: 'Cambiar de buzón',
    server: 'Servidor de correo',
    serverHint:
      'Los cambios se aplican a todos los buzones conectados mediante este servidor.',
    passwordHint:
      'La mayoría de los buzones necesitan aquí una contraseña de aplicación o un código de autorización, no la contraseña de inicio de sesión.',
    passwordHints: {
      gmail:
        'Introduce una contraseña de aplicación de 16 caracteres, no la contraseña de inicio de sesión: activa la verificación en dos pasos en la cuenta de Google y crea una en myaccount.google.com/apppasswords.',
      qq: 'Introduce un código de autorización, no la contraseña de QQ: en QQ Mail, en Configuración → Cuenta y seguridad → Configuración de seguridad, activa el servicio IMAP/SMTP y genera uno tras la verificación por SMS. Si cambias la contraseña de QQ, deja de valer.',
      netease:
        'Introduce un código de autorización, no la contraseña de inicio de sesión: en NetEase Mail, en Configuración → POP3/SMTP/IMAP, activa el servicio IMAP/SMTP y añade una contraseña de autorización tras la verificación por SMS. Solo se muestra una vez.',
    },
    detecting: 'Buscando los servidores de correo…',
    detected: 'Se conecta mediante {{name}}.',
    changeServer: 'Cambiar de servidores',
    notDetected:
      'No se encontraron los servidores de correo de esta dirección. Introdúcelos abajo.',
    detectedOauth:
      'Es un buzón de {{name}}. Al conectar se abre su página de inicio de sesión.',
    oauthOnly:
      'Es un buzón de {{name}}. Los buzones de Microsoft no se pueden conectar con contraseña, solo iniciando sesión con una cuenta de Microsoft. Primero, un administrador registra una aplicación en Microsoft Entra, añade su clientId y su clientSecret en mail.providers de la configuración del servidor (config.yml) y reinicia el servidor; después, este buzón se puede conectar aquí iniciando sesión.',
    editServer: 'Editar servidor de correo',
    serverName: 'Nombre',
    imapHost: 'Servidor IMAP',
    imapPort: 'Puerto IMAP',
    imapSecure: 'IMAP usa TLS desde el principio',
    smtpHost: 'Servidor SMTP',
    smtpPort: 'Puerto SMTP',
    smtpSecure: 'SMTP usa TLS desde el principio',
    sentCopies: 'Copias enviadas',
    sentCopyServer: 'Las guarda el servidor de correo',
    sentCopyClient: 'Las guarda NocoSupport',
    sentCopiesHint:
      'Las respuestas de los clientes se asocian a los tickets mediante las copias enviadas. Elige NocoSupport si el servidor no guarda lo que se envía por SMTP.',
    connecting: 'Conectando…',
    username: 'Nombre de usuario',
    password: 'Contraseña',
    saved: 'Buzón de soporte guardado',
    subject: 'Asunto',
    from: 'De',
    cc: 'CC',
    ccSeparator: ', ',
    supportMailbox: 'Buzón de soporte',
    mailState: 'Estado',
    ignoredReason: 'Motivo',
    ignoredByPerson: 'A mano',
    filteredHint:
      'El correo de un remitente automático como noreply o mailer-daemon, o cuyo asunto es una respuesta automática o un rebote, se aparta aquí.',
    threadNotFoundHint:
      'Este correo es una respuesta, pero el correo al que responde no está aquí (por ejemplo, se envió desde el buzón personal de alguien), o el número de ticket de su asunto no existe. Conviértelo en ticket o ignóralo; cuando llegue aquí el correo original, se unirá a ese ticket por sí solo.',
    threadConflictHint:
      'El número de ticket del asunto y el correo al que responde apuntan a tickets distintos, así que una persona tiene que decidir a cuál pertenece.',
    processingFailedHint:
      'Algo inesperado falló al procesar este correo. Se vuelve a intentar cada vez que se comprueba el correo, o puedes convertirlo en ticket o ignorarlo ahora. Si sigue fallando, revisa el registro del servidor.',
    senderIgnoredHint:
      'El remitente está en los remitentes ignorados de este buzón de soporte. Cambia la lista en la configuración del buzón.',
    handledAuto: 'Automáticamente',
    handledManual: 'A mano',
    filterMailbox: 'Buzón de soporte',
    filterReason: 'Motivo',
    filterHandling: 'Cómo se gestionó',
    noMatches: 'Ningún correo coincide con estos filtros',
    reason: 'Requiere atención',
    noSubject: '(Sin asunto)',
    noSender: 'Remitente desconocido',
    noPending: 'No hay correo pendiente de revisión',
    pendingView: 'Mostrar',
    pendingTab: 'En espera',
    ignoredTab: 'Ignorado',
    processedTab: 'Procesado',
    ticket: 'Ticket',
    ticketGone: 'El ticket ya no existe',
    autoCreated: 'Ticket creado automáticamente',
    autoAdded: 'Añadido al ticket automáticamente',
    autoIgnored: 'Apartado automáticamente',
    claimedBy: 'Convertido en ticket por {{name}}',
    someone: 'alguien',
    noProcessed: 'No hay correo procesado',
    noProcessedHint:
      'Aquí aparece el correo que se convirtió en ticket o se añadió a uno.',
    noIgnored: 'No hay correo ignorado',
    message: 'Correo',
    received: 'Recibido',
    ignoredAt: 'Ignorado el',
    noPendingHint:
      'Aquí aparece el correo que necesita a una persona, como el de un remitente desconocido.',
    noIgnoredHint:
      'Aquí aparece el correo ignorado por una persona o apartado por ser automático.',
    restore: 'Procesar de nuevo',
    restoreHint:
      'Se procesa como si acabara de llegar: se convierte en ticket si el remitente es un contacto y, si no, vuelve al correo pendiente.',
    restored: 'Correo procesado de nuevo',
    noBody: 'Aún no hay cuerpo del mensaje disponible.',
    messageBody: 'Mensaje',
    messagePreview: 'Vista previa',
    bodyNotDownloaded: 'El cuerpo no se ha descargado',
    previewOnly:
      'El cuerpo no se ha descargado; esta es la vista previa que da el proveedor de correo.',
    bodyCut:
      'Este correo es largo, así que solo se muestra el principio ({{length}} caracteres en total).',
    fullBody: 'Ver el texto completo',
    bodyMissing:
      'No se pudo descargar el cuerpo del correo; lee el original en el buzón.',
    refusedFiles: 'Adjuntos que no se incluyeron en el ticket: {{list}}',
    quoteHidden: 'El correo anterior citado en esta respuesta está oculto.',
    quoteShown: 'Incluye el correo anterior que cita la respuesta.',
    showQuote: 'Mostrar',
    hideQuote: 'Ocultar',
    wholeMail: 'Ver el correo completo',
    willRefuseFiles: 'Estos adjuntos no se incluirán en el ticket: {{list}}',
    refusedFile: '{{name}} ({{reason}})',
    refusalReasons: {
      FILE_TYPE_BLOCKED: 'tipo de archivo no permitido',
      FILE_TOO_LARGE: 'supera el tamaño máximo',
      FILE_TYPE_MISMATCH: 'el contenido no coincide con su extensión',
      MAIL_TOO_MANY_ATTACHMENTS: 'supera el límite de adjuntos',
      FILES_TOO_MANY: 'más archivos de los que admite un mensaje',
      FILE_NOT_FETCHED: 'no se pudo descargar',
    },
    attachments: 'Adjuntos',
    claim: 'Crear ticket',
    ticketTitle: 'Título del ticket',
    claimed: 'Correo convertido en ticket',
    repliesTo: 'Responde a',
    namedTickets: 'Tickets indicados',
    namedViaSeparator: '; ',
    namedVia: {
      reply: 'El correo al que responde directamente pertenece a este ticket',
      thread:
        'Un correo anterior de su cadena de respuestas pertenece a este ticket',
      subject: 'El asunto lleva el número de este ticket',
    },
    wentInto: 'Se añadió a',
    handling: 'Gestionado',
    claimAs: 'Gestionar como',
    joinTicket: 'Añadir al ticket #{{number}}',
    newTicket: 'Crear un ticket nuevo',
    joined: 'Añadido al ticket #{{number}}',
    joinReopens:
      'El ticket #{{number}} ha superado su plazo de reapertura; al añadir el correo se reabre.',
    company: 'Empresa',
    chooseCompany: 'Elige una empresa',
    existingContact: 'Contacto existente',
    newContact: 'Contacto nuevo',
    email: 'Correo electrónico',
    phone: 'Teléfono',
    jobTitle: 'Cargo',
    addedOnClaim:
      'Esta dirección se añade al contacto cuando el correo se convierte en ticket.',
    otherAddress:
      'Este contacto ya usa otra dirección. Elige otro contacto o crea uno para {{sender}}.',
    contactName: 'Nombre del contacto',
    contact: 'Contacto',
    chooseContact: 'Elige un contacto que coincida',
    retryProcessing: 'Reintentar',
    ignore: 'Ignorar correo',
    ignoreTitle: '¿Ignorar «{{subject}}»?',
    ignoreHint:
      'Pasa a Ignorado y las sincronizaciones siguientes no crearán un ticket a partir de él. Se puede volver a procesar en cualquier momento.',
    ignored: 'Correo ignorado',
    ignoreLater: 'Ignorar',
    ignoreOnlyThis: 'Solo este correo',
    ignoreAddress: 'Todo el correo de {{address}}',
    ignoreDomain: 'Todo el correo de {{domain}}',
    ignoredWithSender: 'Se ignora todo el correo de {{rule}}',
    ignoredOthers_one:
      'También se ha ignorado {{count}} correo más en espera de este remitente.',
    ignoredOthers_other:
      'También se han ignorado {{count}} correos más en espera de este remitente.',
    retryCreated: 'Convertido en el ticket #{{number}}',
    retryAdded: 'Añadido al ticket #{{number}}',
    retryWaiting: 'Reintentado; el correo sigue necesitando a una persona',
    retryUnchanged: 'El reintento no funcionó; el correo sigue en espera',
    mergedHint:
      'Este ticket se ha fusionado. Responde en el ticket de destino.',
    mergedIntoBefore: 'Este ticket se ha fusionado con ',
    mergedIntoAfter: '. Responde allí.',
    openTarget: 'Abrir el ticket de destino',
    rejected: 'No aceptado para: {{addresses}}',
    refreshUnavailable:
      'El estado de entrega actual no está disponible. Actualiza antes de decidir si reintentar.',
    retryDelivery: 'Reintentar correo',
    sentByMail: 'Correo electrónico',
    ackSent: 'Acuse de recibo · {{status}}',
    recipients: {
      to: 'Para',
      cc: 'CC',
      none: 'Ninguno',
      edit: 'Cambiar CC',
      addCc: 'Añadir CC',
      addAddress: 'Poner en copia a {name}',
      invalidAddress: 'No es una dirección de correo electrónico válida',
      done: 'Hecho',
      noOptions:
        'Escribe una dirección de correo electrónico para ponerla en copia',
      saveFailed: 'No se guardó el CC',
    },
    envelope: {
      from: 'De',
      to: 'Para',
      cc: 'CC',
      ccMore: '{{count}} más',
    },
    merge: 'Fusionar ticket',
    mergeHint:
      'Fusiona este ticket con otro del mismo contacto. Este ticket se cierra y conserva lo que contiene; las respuestas posteriores del cliente a él van al otro.',
    merged: 'Ticket fusionado',
    target: 'Ticket de destino',
    chooseTarget: 'Busca tickets por título o número',
    mergeActivity: '{{actor}} fusionó esta conversación con otro ticket.',
    mergedIntoActivity:
      '{{actor}} fusionó este ticket con el #{{number}} y lo cerró',
    mergedFromActivity: '{{actor}} fusionó el #{{number}} con este ticket',
    failed:
      'No se pudo completar esta acción. Comprueba el estado actual e inténtalo de nuevo.',
    reasons: {
      MAIL_SERVER_IN_USE:
        'Hay un buzón conectado mediante este servidor. Quita primero esa conexión.',
      MAIL_SERVER_NOT_FOUND: 'Este servidor de correo ya no existe.',
      MAIL_ADDRESS_TAKEN:
        'Esta dirección ya está conectada para otro usuario o buzón de soporte.',
      MAIL_SENDER_UNKNOWN: 'El remitente necesita un contacto que coincida',
      MAIL_CONTACT_INACTIVE: 'El contacto o la empresa no está activo',
      MAIL_IGNORED: 'Ignorado por una persona',
      MAIL_FILTERED: 'Filtrado automáticamente',
      MAIL_SENDER_IGNORED: 'Remitente ignorado',
      MAIL_CONTACT_EMAIL_DIFFERS:
        'Este contacto ya usa otra dirección. Elige otro contacto o crea uno.',
      MAIL_CC_INVALID: 'No se puede poner en copia un buzón de soporte.',
      MAIL_CONTACT_EMAIL_TAKEN:
        'Otro contacto de esta empresa ya usa la dirección del remitente.',
      MAIL_CONTENT_INCOMPLETE: 'No se pudo descargar el cuerpo automáticamente',
      MAIL_PROCESSING_FAILED: 'Error, se volverá a intentar',
      MAIL_SYNC_FAILED: 'No se pudo comprobar este buzón. Revisa su conexión.',
      MAIL_THREAD_NOT_FOUND: 'No se encontró el ticket al que responde',
      MAIL_THREAD_FORBIDDEN: 'El remitente no pertenece a este ticket',
      MAIL_THREAD_CONFLICT: 'Coincide con varios tickets',
      MAIL_TICKET_CLOSED: 'El ticket ha superado su plazo de reapertura',
      MAILBOX_DISABLED: 'Este buzón de soporte está desactivado',
      MAIL_SUBMIT_UNCERTAIN:
        'El resultado del envío es incierto. Al reintentar se usa la misma solicitud de envío.',
      SMTP_RECIPIENTS_REJECTED:
        'Se rechazaron algunos destinatarios. A los aceptados no se les enviará otra copia.',
      MAIL_RETRY_NOT_ELIGIBLE:
        'Este resultado no se puede reintentar. Actualiza el estado de entrega.',
      MAIL_MERGE_CUSTOMER_MISMATCH:
        'Elige un ticket de la misma empresa y el mismo contacto',
      MAIL_MERGE_SELF: 'Elige otro ticket de destino',
      MAIL_ALREADY_MERGED: 'Uno de los tickets elegidos ya se ha fusionado',
      MAIL_CONTACT_INVALID:
        'El correo electrónico del contacto debe coincidir con el remitente',
      MAIL_ACCOUNT_INVALID:
        'Elige una identidad de envío que pertenezca a este buzón de servicio',
      MAIL_ACCOUNT_INACTIVE:
        'Vuelve a conectar o activa primero esta cuenta de correo',
      MAIL_SERVICE_USER_REQUIRED:
        'Elige una cuenta de servicio dedicada y activa',
      MAIL_TOO_MANY_ATTACHMENTS:
        'El mensaje supera el número máximo de adjuntos',
      FILE_TOO_LARGE: 'Un adjunto supera el tamaño máximo de subida',
      other: 'Este mensaje necesita revisión',
    },
    delivery: {
      unsubmitted: 'Sin enviar',
      pending: 'En cola',
      submitting: 'Enviando',
      accepted: 'Enviado',
      failed: 'Fallido',
      unknown: 'Resultado desconocido',
    },
  },
  ...system,
  ...inbox,
  fileUi: {
    ...fileUi.fileUi,
    'files.previewUnavailable':
      'Este archivo no se puede previsualizar aquí; descárgalo para abrirlo.',
  },
  'inbox.description':
    'Aprobaciones pendientes de tu decisión y notificaciones para ti.',
  'inbox.outcomes.approved': 'Aprobada',
  'inbox.outcomes.rejected': 'Rechazada',
  integrations: {
    setUp: 'Configurar',
    manage: 'Gestionar',
  },
  connectionNotifications: {
    title: 'Notificaciones',
    description:
      'Los grupos y canales en los que esta conexión ha publicado notificaciones. Las fallidas se pueden reintentar; las de resultado desconocido no se vuelven a enviar.',
    sent: 'Enviada',
    pending: 'Enviando',
    failed: 'Fallida',
    unknown: 'Desconocido',
    retry: 'Reintentar',
    retried_one: 'Se ha reintentado {{count}} notificación.',
    retried_other: 'Se han reintentado {{count}} notificaciones.',
    retryFailed: 'El reintento falló. Inténtalo de nuevo más tarde.',
    retryReason: 'Reintentada desde la página de la conexión',
    log: 'Ver registro',
    empty: 'Esta conexión aún no ha publicado ninguna notificación.',
    loadFailed: 'No se pudo cargar lo enviado.',
    noAccess:
      'Para ver lo enviado necesitas acceso al registro de notificaciones.',
  },
  connections: {
    description:
      'Todo lo que une el sistema de soporte con otros sistemas, agrupado según su finalidad.',
    groups: {
      channels: {
        title: 'Canales de tickets',
        description: 'Desde dónde pueden enviarte tickets los clientes.',
      },
      tasks: {
        title: 'Tareas',
        description:
          'Las tareas abren o siguen un elemento en estos sistemas: cuando se completa allí, la tarea también se completa.',
      },
      notifications: {
        title: 'Avisos de tickets',
        description:
          'Los nuevos tickets, los SLA incumplidos y los tickets de los que nadie se ha encargado se publican en estos chats del equipo.',
      },
      agentRead: {
        title: 'Lectura del agente',
        description:
          'De dónde pueden leer el asistente de tickets y las investigaciones. Solo lectura; allí no se escribe nada.',
      },
    },
    agentRead: {
      github: {
        description:
          'Lee incidencias, pull requests, notas de versión y código de los repositorios que elijas.',
        repos_one: '{{count}} repositorio',
        repos_other: '{{count}} repositorios',
        none: 'Ningún repositorio elegido',
      },
      documents: {
        description:
          'Incorpora páginas de otros sitios web para que el agente responda a partir de ellas y las cite.',
        sources_one: '{{count}} fuente',
        sources_other: '{{count}} fuentes',
        none: 'No se ha añadido ninguna',
      },
    },
  },
  channels: {
    status: {
      enabled: 'Activado',
      configured: 'Configurado',
      disabled: 'Desactivado',
      notConfigured: 'Sin configurar',
      connected: 'Conectado',
      connecting: 'Conectando',
      connectionFailed: 'Error de conexión',
    },
    setUp: 'Configurar',
    manage: 'Gestionar',
    view: 'Ver',
    // The lines of a channel's card on the Connections page.
    lines: {
      // As the Connections plugin names a connection's state.
      state: 'Estado',
      address: 'Dirección',
      mailboxes: 'Buzones',
      accesses: 'Accesos',
      problems: 'Problemas',
      sources: 'Fuentes',
    },
    failed: 'No se pudo cargar',
    portal: {
      description:
        'Los clientes inician sesión en {{address}} para enviar tickets y seguirlos.',
      copy: 'Copiar la dirección del portal',
      copied: 'Dirección del portal copiada',
      open: 'Abrir el portal',
      switch: 'Activar el portal de soporte',
      offTitle: '¿Desactivar el portal de soporte?',
      offDescription:
        'Los clientes ya no podrán ver ni enviar tickets. Sus tickets y cuentas se conservan, y todo vuelve cuando lo reactives.',
      offAction: 'Desactivar',
      changed:
        'Alguien acaba de cambiar este ajuste. Ahora se muestra lo más reciente; inténtalo de nuevo.',
      saveFailed: 'No se pudo guardar. Inténtalo de nuevo más tarde.',
    },
    email: {
      description:
        'El correo enviado a un buzón de soporte se convierte en un ticket.',
      summary_one: '{{count}} buzón recibiendo',
      summary_other: '{{count}} buzones recibiendo',
      problem_one: '{{count}} con errores de sincronización',
      problem_other: '{{count}} con errores de sincronización',
    },
    feishu: {
      description:
        'Inicia un tema en un grupo de temas de Lark o Feishu vinculado a una empresa para abrir un ticket, o menciona al bot en un chat de grupo.',
      summary_one: '{{count}} grupo vinculado a una empresa',
      summary_other: '{{count}} grupos vinculados a una empresa',
    },
    whatsapp: {
      description:
        'Un cliente que escribe a tu número de WhatsApp abre un ticket.',
      summary_one: '{{count}} cliente asociado a un contacto',
      summary_other: '{{count}} clientes asociados a contactos',
    },
    discord: {
      description:
        'Menciona al bot en un canal de Discord vinculado a una empresa para abrir un ticket.',
      summary_one: '{{count}} canal vinculado a una empresa',
      summary_other: '{{count}} canales vinculados a una empresa',
    },
    teams: {
      description:
        'Menciona al bot en un canal de Teams vinculado a una empresa para abrir un ticket.',
      summary_one: '{{count}} canal vinculado a una empresa',
      summary_other: '{{count}} canales vinculados a una empresa',
    },
    form: {
      copy: 'Copiar la dirección del formulario',
      copied: 'Dirección del formulario copiada',
      open: 'Abrir el formulario',
      description:
        'Una página pública en la que alguien sin cuenta envía una solicitud, que el equipo de soporte revisa y responde por correo.',
    },
    wechat: {
      description:
        'Un cliente que escribe desde WeChat a tu cuenta de atención al cliente abre un ticket.',
      summary_one: '{{count}} cliente vinculado a un contacto',
      summary_other: '{{count}} clientes vinculados a contactos',
    },
    slack: {
      description:
        'Menciona al bot en un canal de Slack vinculado a una empresa para abrir un ticket.',
      summary_one: '{{count}} canal vinculado a una empresa',
      summary_other: '{{count}} canales vinculados a una empresa',
    },
    api: {
      description:
        'El sistema de un cliente crea tickets e intercambia mensajes.',
      summary_one: '{{count}} acceso',
      summary_other: '{{count}} accesos',
      problem_one: '{{count}} webhook con errores',
      problem_other: '{{count}} webhooks con errores',
    },
  },
  navigation: {
    ...system.navigation,
    github: 'GitHub',
    changePassword: 'Cambiar contraseña',
    channels: 'Canales',
    connections: 'Conexiones',
    connectionDetail: 'Conexión',
    connectPlatform: 'Conectar una plataforma',
    feishuGroups: 'Feishu / Lark',
    slackGroups: 'Slack',
    discordGroups: 'Discord',
    teamsGroups: 'Teams',
    whatsappGroups: 'WhatsApp',
    wechatGroups: 'WeChat',
    integrations: 'Integraciones',
    agent: 'Agente',
    agentSettings: 'Agente',
    insights: 'Análisis',
    agentEvals: 'Evaluaciones',
    skills: 'Habilidades',
    knowledgeSection: 'Agentes y conocimiento',
    knowledge: 'Conocimiento',
    knowledgeGaps: 'Lagunas de conocimiento',
    knowledgeSources: 'Documentos externos',
    models: 'Modelos',
    usage: 'Uso',
    apiClients: 'Acceso a la API',
    feishu: 'Lark / Feishu',
    slack: 'Slack',
    whatsapp: 'WhatsApp',
    discord: 'Discord',
    teams: 'Microsoft Teams',
    wechat: 'WeChat',
    form: 'Formulario web',
    support: 'Soporte',
    companies: 'Empresas',
    contacts: 'Contactos',
    customers: 'Clientes',
    services: 'Catálogo de servicios',
    myTickets: 'Mis tickets',
    tickets: 'Todos los tickets',
    ticketViews: { sla: 'Riesgo de SLA', status: 'Estado', tags: 'Etiquetas' },
    tags: 'Etiquetas',
    workflows: 'Gestión de flujos de trabajo',
    tasks: 'Tareas',
    approvals: 'Aprobaciones',
    assignmentRules: 'Reglas de asignación',
    channelNotifications: 'Avisos de tickets',
    demoData: 'Datos de demostración',
    inbox: 'Bandeja de entrada',
    descriptions: {
      services:
        'Los servicios de soporte que compran los clientes, con sus objetivos de respuesta y resolución.',
      tags: 'Las etiquetas que clasifican los tickets por área, y sus colores.',
      assignmentRules:
        'A quién va un nuevo ticket, según su empresa, servicio, origen o etiquetas.',
      channelNotifications:
        'Publica los tickets nuevos, con el SLA incumplido o sin asignar en los canales de chat de tu equipo.',
      workflows:
        'Los flujos de trabajo de tickets, tareas y aprobaciones, y cada una de sus ejecuciones.',
      channels:
        'Cómo envían tickets los clientes: correo, aplicaciones de chat, el formulario web, la API y más.',
      connections:
        'Todo lo que une el sistema de soporte con otros: canales de tickets, los sistemas que siguen las tareas y lo que lee el agente.',
      integrations:
        'Conecta GitHub, Linear, Jira y más para abrir o seguir sus incidencias desde las tareas.',
      agent:
        'Lo que hace el agente en los tickets, el modelo que usa y lo que puede hacer.',
      models:
        'Los servicios de modelos de IA a los que llama el agente, y sus claves.',
      agentEvals:
        'Cómo funciona la habilidad de cada capacidad con un modelo real frente a su conjunto de evaluación, y cada resultado.',
      demoData:
        'El estado de la demostración pública, su restablecimiento diario y las cuentas para entrar.',
    },
  },
  app: { ...system.app, title: 'NocoSupport' },
  'navigation.brandHome': 'Inicio de NocoSupport',
  'routeOverlay.openPage': 'Abrir en página completa',
  settings: {
    ...system.settings,
    assignedRoles: 'Roles asignados',
    backToSource: 'Volver a la página anterior',
    editUser: 'Editar usuario',
    noAssignedRoles: 'Sin roles asignados',
    noRoleAccess:
      'Este usuario puede seguir iniciando sesión y usar las funciones básicas de la cuenta. Los roles no le conceden acceso al negocio.',
    noRolesFound: 'No se han encontrado roles.',
    revokeRoleHint: 'Se retirará el acceso concedido por los roles indicados.',
    revokeRoleTitle: '¿Revocar los roles de «{{name}}»?',
    roleFilterIncomplete:
      'Elige un ámbito de rol y un rol, o quita los filtros.',
    searchRoles: 'Buscar roles',
    selectRoles: 'Seleccionar roles',
    total_one: '{{count}} usuario',
    total_other: '{{count}} usuarios',
    usersDescription: 'Gestiona cuentas, accesos y sesiones activas.',
    invalidEmail: 'Introduce un correo electrónico válido',
    userActionSaved: {
      disable: 'Usuario «{{name}}» desactivado',
      enable: 'Usuario «{{name}}» activado',
      revokeSessions: 'Sesiones activas de «{{name}}» revocadas',
    },
    roleFilter: 'Filtrar por rol',
    disableTitle: '¿Desactivar el usuario «{{name}}»?',
    disableHint:
      'Este usuario no podrá iniciar sesión y sus sesiones actuales finalizarán.',
    enableTitle: '¿Activar el usuario «{{name}}»?',
    enableHint: 'Este usuario podrá volver a iniciar sesión.',
    revokeTitle: '¿Revocar las sesiones de «{{name}}»?',
    revokeHint: 'Este usuario tendrá que volver a iniciar sesión.',
    passwordPolicy:
      'La contraseña no cumple la política de contraseñas actual.',
    categories: { business: 'Configuración del negocio' },
    resetPassword: {
      action: 'Restablecer contraseña',
      title: 'Restablecer la contraseña de «{{name}}»',
      description:
        'Comunícale la nueva contraseña por un medio seguro; podrá cambiarla desde el menú de su cuenta tras iniciar sesión.',
      new: 'Nueva contraseña',
      hint: 'Al menos 8 caracteres',
      confirm: 'Confirmar nueva contraseña',
      save: 'Restablecer contraseña',
      tooShort: 'La nueva contraseña debe tener al menos 8 caracteres',
      tooLong: 'La nueva contraseña puede tener como máximo 128 caracteres',
      mismatch: 'Las dos contraseñas no coinciden',
      saved: 'Se ha restablecido la contraseña de «{{name}}»',
    },
    userViews: {
      label: 'Tipos de cuenta',
      staff: 'Personal',
      customers: 'Cuentas de clientes',
    },
    customerCompany: 'Empresa',
  },
  actions: {
    ...system.actions,
    create: 'Crear',
    edit: 'Editar',
    add: 'Añadir',
    saving: 'Guardando…',
    signInAgain: 'Volver a iniciar sesión',
    refresh: 'Actualizar',
  },
  'status.sessionExpired':
    'Tu sesión ha finalizado. Vuelve a iniciar sesión para continuar.',
  'status.deniedPage': 'No tienes permiso para abrir esta página.',
  'auth.forgotNoMail':
    'Para restablecer una contraseña hace falta el correo, que aún no está configurado. Si eres cliente, pregunta a quien te presta soporte. Si eres del personal, pide a un administrador que restablezca tu contraseña.',
  'auth.identityFailed': 'No se pudo abrir la aplicación',
  'auth.identityFailedDescription':
    'No se pudieron confirmar los datos de tu cuenta. Comprueba tu conexión e inténtalo de nuevo, o cierra la sesión.',
  authz: {
    collections: {
      companies: 'Empresas',
      contacts: 'Contactos',
      companyServices: 'Servicios de los clientes',
      services: 'Catálogo de servicios',
      tickets: 'Tickets',
      tasks: 'Tareas',
      approvals: 'Aprobaciones',
    },
    sections: { support: 'Soporte' },
    companies: { title: 'Empresas' },
    contacts: { title: 'Contactos' },
    companyServices: { title: 'Servicios de los clientes' },
    tickets: { title: 'Tickets' },
    tasks: { title: 'Tareas' },
    approvals: { title: 'Aprobaciones' },
    recordAccess: {
      ticketsInvolved:
        'Tickets de los que son responsables o en los que participan',
      tasksInvolved: 'Tareas de las que son responsables o que han creado',
      approvalsAssigned: 'Aprobaciones que tienen asignadas',
      approvalsApplied: 'Aprobaciones que han iniciado',
    },
    actions: {
      connect: 'Conectar buzón',
      claim: 'Reclamar correo',
      convert: 'Crear un ticket',
      ignore: 'Ignorar correo',
      retry: 'Reintentar entrega',
      merge: 'Fusionar tickets',
      view: 'Ver',
      create: 'Crear',
      edit: 'Editar',
      delete: 'Eliminar',
      read: 'Leer',
      update: 'Actualizar',
      handle: 'Gestionar',
      assign: 'Asignar',
      decide: 'Decidir',
      evaluate: 'Ejecutar evaluaciones',
    },
    settings: {
      imGroups: 'Chats de grupo',
      agent: 'Agente',
      helpCenter: 'Centro de ayuda',
      apiClients: 'Acceso a la API',
      feishu: 'Lark / Feishu',
      slack: 'Slack',
      github: 'GitHub',
      linear: 'Linear',
      jira: 'Jira',
      studio: 'NocoStudio',
      whatsapp: 'WhatsApp',
      discord: 'Discord',
      teams: 'Microsoft Teams',
      wechat: 'WeChat',
      webForm: 'Formulario web',
      formRequests: 'Solicitudes del formulario',
      mailboxes: 'Buzones de soporte',
      pendingMail: 'Correo pendiente',
      mailOperations: 'Operaciones de correo de tickets',
      services: 'Catálogo de servicios',
      tags: 'Etiquetas',
      workflows: 'Gestión de flujos de trabajo',
      assignmentRules: 'Reglas de asignación',
      channelNotifications: 'Avisos de tickets',
    },
    // What each business action lets a role do, beside it in the role editor.
    descriptions: {
      tickets: {
        view: 'Abrir los tickets del ámbito seleccionado, con su historial, etiquetas y participantes.',
        create: 'Abrir tickets nuevos para los clientes.',
        handle:
          'Responder, editar, etiquetar y hacer avanzar los tickets del ámbito seleccionado.',
        assign: 'Cambiar el responsable de un ticket.',
        delete: 'Eliminar tickets.',
      },
      tasks: {
        view: 'Abrir las tareas y ver a qué tickets están vinculadas. Abrir un ticket requiere Ver en Tickets.',
        create: 'Crear tareas, sueltas o desde un ticket.',
        handle:
          'Editar tareas, cambiar su responsable y su estado, y añadir notas y vínculos, dentro del ámbito seleccionado.',
        delete: 'Eliminar tareas.',
      },
      approvals: {
        view: 'Abrir las aprobaciones y ver el número y el título del ticket de cada una. Abrir el ticket requiere Ver en Tickets.',
        create:
          'Iniciar aprobaciones, editar y enviar los borradores y aprobaciones retiradas propios, y retirar las aprobaciones propias pendientes de decisión.',
        decide: 'Aprobar o rechazar las aprobaciones del ámbito seleccionado.',
        delete:
          'Eliminar borradores y aprobaciones retiradas del ámbito seleccionado.',
      },
      companies: {
        view: 'Abrir las empresas y sus datos.',
        create: 'Añadir empresas nuevas.',
        edit: 'Cambiar los datos, el responsable y el logotipo de una empresa.',
        delete: 'Eliminar empresas.',
      },
      contacts: {
        view: 'Abrir los contactos y ver el nombre de la empresa de cada uno. Abrir la empresa requiere Ver en Empresas.',
        create: 'Añadir contactos a empresas activas.',
        edit: 'Cambiar los datos, el responsable y el acceso al portal de un contacto.',
        delete: 'Eliminar contactos.',
      },
      companyServices: {
        view: 'Ver qué servicios tiene cada empresa y sus fechas.',
        create: 'Añadir un servicio a una empresa.',
        edit: 'Cambiar el servicio de una empresa y sus fechas de inicio y fin.',
        delete: 'Quitar un servicio de una empresa.',
      },
    },
    permissionSets: { agent: 'Agente', supervisor: 'Supervisor' },
  },
  support: {
    moreFields: 'Más campos',
    loadMore_one: 'Cargar más (queda {{count}})',
    loadMore_other: 'Cargar más (quedan {{count}})',
    unknownOutcome: {
      message:
        'Se desconoce el resultado del último envío: puede que se haya procesado o no.',
      blocked: 'Resuelve el último envío antes de enviar contenido modificado.',
      resend: 'Volver a enviar',
      check: 'Comprobar si se procesó',
      notFound:
        'No se ha encontrado el último envío. Vuelve a enviarlo, o descártalo y edita.',
      manual:
        'Actualizado. Comprueba si el último envío ya aparece en la página.',
      alreadyThere: 'Ya aparece',
      discard: 'Descartar el último envío',
      checkFailed: 'La comprobación no terminó. Inténtalo de nuevo más tarde.',
      found: 'El último envío se procesó.',
    },
    none: 'Sin definir',
    yes: 'Sí',
    no: 'No',
    copied: 'Copiado',
    openTicketCount_one: '{{count}} abierto',
    openTicketCount_other: '{{count}} abiertos',
    copyFailed: 'No se pudo copiar. Selecciona el texto y cópialo tú.',
    noCreatePermission: 'Pide permiso a un administrador para crear uno.',
    filters: { clear: 'Quitar filtros' },
    fields: { updatedAt: 'Actualizado', owner: 'Responsable' },
    actions: {
      label: 'Acciones',
      more: 'Acciones de {{name}}',
      moreActions: 'Más acciones',
      open: 'Abrir',
      edit: 'Editar',
      delete: 'Eliminar',
    },
    error: {
      requestFailed:
        'No se pudo cargar. Comprueba tu conexión e inténtalo de nuevo.',
      forbidden:
        'No tienes permiso para ver esto. Ponte en contacto con un administrador.',
      notFound: 'Este registro no existe o se ha eliminado.',
    },
    saveError: {
      changed:
        'Otra persona acaba de cambiar este registro. Ahora se muestra la versión más reciente.',
      forbidden: 'No tienes permiso para cambiar esto.',
      failed: 'No se pudo guardar. Inténtalo de nuevo más tarde.',
      unclear: 'No se pudo confirmar el guardado; se muestra el estado actual.',
    },
    deleteError: {
      forbidden:
        'No tienes permiso para eliminar esto. Ponte en contacto con un administrador.',
      failed: 'No se pudo eliminar. Inténtalo de nuevo más tarde.',
    },
    ownerInvalid: 'Este usuario no existe o se ha desactivado.',
    tooLong: 'Usa como máximo {{max}} caracteres',
    nameTooLong: 'Usa como máximo {{max}} caracteres',
    nameCount: '{{count}} de {{max}} caracteres',
    nameCounter: '{{count}} / {{max}}',
    picker: {
      empty: 'Sin coincidencias',
      loadFailed: 'No se pudieron cargar las opciones.',
    },
    property: {
      createNamed: 'Crear «{name}»',
      search: 'Buscar…',
      noOptions: 'Sin opciones',
      copy: 'Copiar',
      edit: 'Editar {label}',
      open: 'Abrir {label}',
    },
  },
  companies: {
    title: 'Empresas',
    filters: {
      allTypes: 'Todos los tipos',
      allStatuses: 'Todos los estados',
      service: {
        active: 'Con servicio',
        expiring: 'Vence pronto',
        expired: 'Vencido',
        none: 'Sin servicio',
      },
    },
    card: {
      openTickets: 'Tickets abiertos',
      noOpenTickets: 'Sin tickets abiertos',
      breached_one: '{{count}} incumplido',
      breached_other: '{{count}} incumplidos',
      atRisk_one: '{{count}} en riesgo',
      atRisk_other: '{{count}} en riesgo',
      urgent_one: '{{count}} urgente',
      urgent_other: '{{count}} urgentes',
      lastActivity: 'Última actividad de tickets',
      noTickets: 'Aún no hay tickets',
      columns: {
        company: 'Nombre',
        tickets: 'Tickets abiertos',
        service: 'Servicio',
        owner: 'Responsable',
        activity: 'Actualizado',
      },
      service: {
        active: 'Con servicio',
        expiresIn_one: 'Vence en {{count}} día',
        expiresIn_other: 'Vence en {{count}} días',
        expiresToday: 'Vence hoy',
        expired: 'Vencido',
        none: 'Sin servicio',
      },
    },
    fields: {
      name: 'Nombre completo',
      shortName: 'Nombre corto',
      type: 'Tipo',
      industry: 'Sector',
      country: 'País / Región',
      state: 'Estado / Provincia',
      city: 'Ciudad',
      address: 'Dirección',
      website: 'Sitio web',
      linkedin: 'LinkedIn',
      annualRevenue: 'Facturación anual',
      currency: 'Moneda',
      amount: 'Importe',
      employees: 'Empleados',
      description: 'Descripción',
      owner: 'Responsable',
      status: 'Estado',
      shareTickets: 'Compartir tickets',
      portal: 'Portal del cliente',
      portalSignIn: 'Puede iniciar sesión',
      location: 'Ubicación',
    },
    type: {
      direct: 'Directo',
      partner: 'Socio',
      distributor: 'Distribuidor',
      other: 'Otro',
    },
    industry: {
      software: 'Software',
      manufacturing: 'Fabricación',
      equipment: 'Maquinaria y equipos',
      medical: 'Dispositivos médicos',
      retail: 'Comercio minorista',
      ecommerce: 'Comercio electrónico',
      logistics: 'Logística',
      telecom: 'Telecomunicaciones',
      finance: 'Finanzas',
      education: 'Educación',
      healthcare: 'Sanidad',
      energy: 'Energía',
      construction: 'Construcción',
      government: 'Administración y sector público',
      media: 'Medios de comunicación',
      consulting: 'Consultoría',
      hospitality: 'Hostelería',
      other: 'Otro',
    },
    employees: {
      '1-10': '1–10',
      '11-50': '11–50',
      '51-200': '51–200',
      '201-500': '201–500',
      '501-1000': '501–1000',
      '1001-5000': '1001–5000',
      '5000+': 'Más de 5000',
    },
    regionNames: {
      TW: 'Taiwán, China',
      HK: 'Hong Kong, China',
      MO: 'Macao, China',
    },
    subdivisions: {
      'CN-11': 'Pekín',
      'CN-12': 'Tianjin',
      'CN-13': 'Hebei',
      'CN-14': 'Shanxi',
      'CN-15': 'Mongolia Interior',
      'CN-21': 'Liaoning',
      'CN-22': 'Jilin',
      'CN-23': 'Heilongjiang',
      'CN-31': 'Shanghái',
      'CN-32': 'Jiangsu',
      'CN-33': 'Zhejiang',
      'CN-34': 'Anhui',
      'CN-35': 'Fujian',
      'CN-36': 'Jiangxi',
      'CN-37': 'Shandong',
      'CN-41': 'Henan',
      'CN-42': 'Hubei',
      'CN-43': 'Hunan',
      'CN-44': 'Cantón',
      'CN-45': 'Guangxi',
      'CN-46': 'Hainan',
      'CN-50': 'Chongqing',
      'CN-51': 'Sichuan',
      'CN-52': 'Guizhou',
      'CN-53': 'Yunnan',
      'CN-54': 'Xizang',
      'CN-61': 'Shaanxi',
      'CN-62': 'Gansu',
      'CN-63': 'Qinghai',
      'CN-64': 'Ningxia',
      'CN-65': 'Xinjiang',
      'CN-71': 'Taiwán',
      'CN-91': 'Hong Kong',
      'CN-92': 'Macao',
    },
    status: { active: 'Activa', inactive: 'Inactiva' },
    empty: {
      title: 'Aún no hay empresas',
      description:
        'Crea una empresa cliente y luego añade sus contactos y servicios.',
      noResults: 'Ninguna empresa coincide con tus filtros',
    },
    create: {
      action: 'Nueva empresa',
      title: 'Nueva empresa',
      success: 'Empresa «{{name}}» creada',
    },
    quickCreate: {
      placeholder: 'Nombre completo de la empresa y pulsa Intro para crearla',
      shortNamePlaceholder: 'Nombre corto',
    },
    form: {
      linkedinInvalid:
        'Introduce la dirección de una página de empresa de LinkedIn, como linkedin.com/company/acme',
      currencyRequired: 'Elige la moneda del importe',
      revenueInvalid: 'Introduce un importe entero de hasta 16 dígitos',
      nameRequired: 'Introduce el nombre de la empresa',
      websiteInvalid: 'Introduce una URL que empiece por http:// o https://',
      ownerRequired: 'Elige un responsable',
      ownerPlaceholder: 'Buscar personas',
      createFailed:
        'No se pudo crear la empresa. Inténtalo de nuevo más tarde.',
      countryInvalid: 'Elige un país o región de la lista',
      stateInvalid: 'Elige un estado o provincia de la lista',
    },
    detail: {
      portalPeople_one: '{{count}} contacto',
      portalPeople_other: '{{count}} contactos',
      title: 'Empresa',
      ownerLine: 'Responsable: {{name}}',
      card: 'Detalles',
    },
    tabs: {
      label: 'Vistas de la empresa',
      contacts: 'Contactos',
      services: 'Servicios',
      tickets: 'Tickets',
      tasks: 'Tareas',
      attachments: 'Adjuntos',
    },
    tabsDenied:
      'No tienes permiso para ver contactos, servicios, tickets ni tareas. Ponte en contacto con un administrador.',
    logo: {
      change: 'Cambiar logotipo',
      upload: 'Subir logotipo',
      replace: 'Sustituir logotipo',
      remove: 'Quitar logotipo',
      hint: 'PNG, JPEG, WebP o GIF, hasta 2 MB',
      uploading: 'Subiendo logotipo',
      updated: 'Logotipo actualizado',
      removed: 'Logotipo quitado',
      notImage: 'Elige una imagen PNG, JPEG, WebP o GIF',
      tooLarge: 'El logotipo puede ocupar como máximo 2 MB',
      forbidden: 'No tienes permiso para cambiar el logotipo de esta empresa',
      failed: 'No se pudo actualizar el logotipo. Inténtalo de nuevo.',
      removeFailed: 'No se pudo quitar el logotipo. Inténtalo de nuevo.',
    },
    delete: {
      title: '¿Eliminar la empresa «{{name}}»?',
      description:
        'No se puede deshacer. Solo se puede eliminar una empresa sin contactos ni servicios.',
      success: 'Empresa «{{name}}» eliminada',
      inUse:
        'Esta empresa todavía tiene contactos o servicios. Elimínalos primero.',
    },
    tasks: {
      emptyTitle: 'Aún no hay tareas',
      emptyDescription:
        'Aquí se mostrarán las tareas vinculadas a los tickets de esta empresa.',
    },
  },
  contacts: {
    title: 'Contactos',
    filters: {
      employedOnly: 'En la empresa',
      leftOnly: 'Ya no está',
      portalOn: 'Puede iniciar sesión',
      portalOff: 'No puede iniciar sesión',
      searchCompany: 'Buscar empresas',
    },
    fields: {
      name: 'Nombre',
      company: 'Empresa',
      phone: 'Teléfono',
      email: 'Correo electrónico',
      jobTitle: 'Cargo',
      gender: 'Género',
      employed: 'En la empresa',
      primary: 'Principal',
      owner: 'Responsable',
      portalAccess: 'Acceso al portal',
    },
    // The contact list's one column for the phone over the email.
    columns: { reach: 'Contacto' },
    portalBadge: {
      on: 'Puede iniciar sesión',
      off: 'Sin acceso al portal',
      lastSignIn: 'Último inicio de sesión: {{time}}',
      neverSignedIn: 'Aún no ha iniciado sesión',
    },
    gender: { unknown: 'Desconocido', male: 'Hombre', female: 'Mujer' },
    badge: {
      primary: 'Contacto principal',
      left: 'Ya no está',
    },
    empty: {
      title: 'Aún no hay contactos',
      description:
        'Un contacto pertenece a una empresa. Añádelo desde la página de la empresa o créalo aquí.',
      noResults: 'Ningún contacto coincide con tus filtros',
    },
    tabs: { label: 'Vistas del contacto', tickets: 'Tickets', tasks: 'Tareas' },
    tabsDenied: 'No puedes ver los tickets ni las tareas de este contacto.',
    directory: {
      search: 'Buscar contactos',
      searchPlaceholder: 'Busca por nombre, cargo, teléfono o correo…',
      noMatch: 'Ningún contacto coincide',
      former_one: '{{count}} antiguo contacto',
      former_other: '{{count}} antiguos contactos',
      copy: 'Copiar {{field}}',
      viewAll: 'Los {{count}} contactos',
    },
    companyEmpty: {
      title: 'Aún no hay contactos',
      description:
        'Añade contactos para poder vincular los tickets a las personas que los abren.',
    },
    create: {
      action: 'Nuevo contacto',
      title: 'Nuevo contacto',
      success: 'Contacto «{{name}}» creado',
    },
    quickCreate: {
      placeholder: 'Nombre del contacto y pulsa Intro para crearlo',
    },
    form: {
      primary: 'Contacto principal',
      portalPasswordLength: 'Usa entre 8 y 128 caracteres.',
      regeneratePassword: 'Generar otra contraseña',
      nameRequired: 'Introduce un nombre',
      companyRequired: 'Elige una empresa',
      companyPlaceholder: 'Buscar empresas',
      companyInactive:
        'Esta empresa está inactiva, así que no se pueden añadir contactos',
      companyNotFound: 'Esta empresa no existe o se ha eliminado',
      emailInvalid: 'Introduce un correo electrónico válido',
      emailTaken: 'Esta empresa ya tiene un contacto con este correo',
      phoneInvalid: 'El formato del número de teléfono no es válido',
      ownerPlaceholder: 'El responsable de la empresa',
      createFailed:
        'No se pudo crear el contacto. Inténtalo de nuevo más tarde.',
    },
    detail: {
      title: 'Contacto',
      card: 'Detalles',
      portal: 'Portal del cliente',
      channels: 'Canales',
      letGo: 'Quitar asociación',
      letGoDone: 'Asociación quitada',
      letGoFailed: 'No se quitó la asociación; inténtalo de nuevo',
      unmatched: 'Sin asociar',
      match: 'Asociar',
      matchPick: 'Elige a alguien que haya escrito en los grupos',
      matchedElsewhere: '{{name}} (ahora {{contact}})',
      inGroup: '{{name}} · {{group}}',
      matched: 'Asociado',
      matchFailed: 'No se asoció; inténtalo de nuevo',
    },
    primary: {
      set: '«{{name}}» es ahora el contacto principal',
      replaced:
        '«{{name}}» es ahora el contacto principal; «{{previous}}» ya no lo es',
    },
    delete: {
      title: '¿Eliminar el contacto «{{name}}»?',
      description: 'No se puede deshacer.',
      success: 'Contacto «{{name}}» eliminado',
    },
    portal: {
      on: 'Activado',
      off: 'Desactivado',
      lastSignIn: 'Último inicio de sesión: {{time}}',
      neverSignedIn: 'Nunca ha iniciado sesión',
      needsEmail: 'Añade primero un correo electrónico',
      signInWithEmail: 'Inicia sesión con el correo del contacto',
      signsInWithEmail: 'Inicia sesión con su correo',
      notEmployed:
        'El contacto ya no está en la empresa; no se puede activar el acceso',
      companyInactive:
        'La empresa está inactiva; no se puede activar el acceso',
      emailTaken: 'Este correo lo usa otra cuenta',
      created: { title: 'Acceso al portal de «{{name}}» activado' },
      reset: { title: 'Contraseña de «{{name}}» restablecida' },
      email: 'Correo de inicio de sesión',
      password: 'Contraseña inicial',
      copyEmail: 'Copiar correo',
      copyPassword: 'Copiar contraseña',
      once: 'La contraseña solo se muestra esta vez. Entrégasela al cliente de forma segura y pídele que la cambie tras iniciar sesión.',
      done: 'Hecho',
      disable: {
        title: '¿Desactivar el acceso al portal de «{{name}}»?',
        description:
          'Ya no podrá iniciar sesión, y los dispositivos con la sesión iniciada la cerrarán de inmediato. Al volver a activarlo se crea una nueva contraseña.',
        confirm: 'Desactivar',
        done: 'Acceso al portal de «{{name}}» desactivado',
      },
      resetAction: 'Restablecer contraseña',
      resetConfirm: {
        title: '¿Restablecer la contraseña de «{{name}}»?',
        description:
          'La contraseña anterior deja de funcionar de inmediato y los dispositivos con la sesión iniciada la cierran.',
        confirm: 'Restablecer',
      },
      resetFailed:
        'No se pudo restablecer la contraseña. Inténtalo de nuevo más tarde.',
      accessOff: 'El acceso al portal está desactivado; actívalo primero.',
    },
  },
  companyServices: {
    add: 'Añadir servicio',
    addTitle: 'Añadir servicio',
    editTitle: 'Editar servicio',
    field: {
      service: 'Servicio',
      startDate: 'Fecha de inicio',
      endDate: 'Fecha de fin',
      status: 'Estado',
    },
    status: {
      notStarted: 'Sin empezar',
      active: 'Activo',
      expiring: 'Vence pronto',
      expired: 'Vencido',
    },
    empty: {
      title: 'Aún no hay servicios',
      description:
        'Añade los servicios que ha contratado esta empresa y sus plazos, para que sus tickets sigan su SLA.',
    },
    form: {
      servicePlaceholder: 'Elige un servicio',
      serviceRequired: 'Elige un servicio',
      startRequired: 'Elige una fecha de inicio',
      endRequired: 'Elige una fecha de fin',
      endBeforeStart: 'La fecha de fin no puede ser anterior a la de inicio',
      termOverlap:
        'Otro servicio cubre estas fechas. Cambia primero sus fechas.',
      serviceDisabled: 'Este servicio está desactivado. Elige otro',
      companyInactive:
        'Esta empresa está inactiva, así que no se pueden añadir servicios.',
      optionsFailed: 'No se pudieron cargar las opciones.',
      noOptions:
        'Aún no hay servicios disponibles. Pide a un supervisor que los añada al catálogo de servicios.',
      addFailed: 'No se pudo añadir el servicio. Inténtalo de nuevo más tarde.',
      saveFailed: 'No se pudo guardar. Inténtalo de nuevo más tarde.',
      changed:
        'Otra persona acaba de cambiar este servicio. El formulario muestra ahora la versión más reciente.',
    },
    added: 'Servicio «{{name}}» añadido',
    saved: 'Servicio «{{name}}» guardado',
    delete: {
      title: '¿Eliminar el servicio «{{name}}»?',
      description:
        'No se puede deshacer. Los tickets de esta empresa dejarán de seguir el SLA de este servicio.',
      success: 'Servicio «{{name}}» eliminado',
    },
  },
  services: {
    title: 'Catálogo de servicios',
    description:
      'Los servicios que prestas, con los objetivos de respuesta y resolución de cada uno.',
    readOnly:
      'Solo puedes consultarlo. Ponte en contacto con un administrador para cambiarlo.',
    new: 'Nuevo servicio',
    newTitle: 'Nuevo servicio',
    default: 'Predeterminado',
    companies_one: '{{formatted}} empresa',
    companies_other: '{{formatted}} empresas',
    warnBeforeValue: 'En riesgo {{duration}} antes',
    reorder: {
      handle: 'Arrastra para reordenar «{{name}}»',
      moveUp: 'Subir',
      moveDown: 'Bajar',
      moved: '«{{name}}» movido',
      changed:
        'Otra persona acaba de cambiar el catálogo. Se muestra lo más reciente.',
      unknown:
        'No se pudo confirmar que se guardara el orden. Se muestra el orden actual.',
    },
    detail: {
      yes: 'Sí',
      no: 'No',
    },
    defaultMustBeEnabled: 'El servicio predeterminado debe estar activado',
    defaultHint:
      'Los tickets de un cliente sin servicio activo siguen el servicio predeterminado.',
    search: {
      label: 'Buscar servicios',
      placeholder: 'Buscar nombres de servicios…',
    },
    status: { enabled: 'Activado', disabled: 'Desactivado' },
    hours: {
      always: '24×7',
      custom: 'Personalizado',
      range: '{{from}}–{{to}}',
      separator: ', ',
    },
    duration: {
      minutes_one: '{{count}} minuto',
      minutes_other: '{{count}} minutos',
      hours_one: '{{count}} hora',
      hours_other: '{{count}} horas',
      days_one: '{{count}} día',
      days_other: '{{count}} días',
    },
    sections: {
      targets: 'Objetivos',
    },
    fields: {
      name: 'Nombre',
      description: 'Descripción',
      enabled: 'Activado',
      warnBefore: 'En riesgo',
      warnValue: '{{priority}} · {{kind}}: en riesgo',
      warnUnit: '{{priority}} · {{kind}}: unidad de riesgo',
      hoursMode: 'Horario laboral',
      workDays: 'Días laborables',
      dayStart: 'Inicio',
      dayEnd: 'Fin',
      timezone: 'Zona horaria',
      timezonePlaceholder: 'Buscar zonas horarias',
      priority: 'Prioridad',
      targetsHint:
        'Deja un objetivo vacío para no controlarlo; un cambio se aplica a los tickets creados después. Deja En riesgo vacío para no marcarlo; cuando quede menos tiempo que este, el ticket está En riesgo, y un cambio se aplica de inmediato a los tickets sin terminar.',
      targetLimit: 'Objetivo',
      targetValue: '{{priority}} · {{kind}}',
      targetUnit: '{{priority}} · {{kind}}: unidad',
    },
    priority: {
      urgent: 'Urgente',
      high: 'Alta',
      normal: 'Normal',
      low: 'Baja',
    },
    kind: {
      firstResponse: 'Primera respuesta',
      nextResponse: 'Siguiente respuesta',
      resolution: 'Resolución',
    },
    unit: { minutes: 'Minutos', hours: 'Horas', days: 'Días' },
    form: {
      nameRequired: 'Introduce un nombre',
      nameTaken: 'Ya existe un servicio con este nombre',
      warnNotShorter: 'Debe ser menor que el objetivo',
      warnNeedsTarget: 'Define primero el objetivo',
      workDaysRequired: 'Elige al menos un día laborable',
      dayStartRequired: 'Introduce una hora de inicio',
      dayEndRequired: 'Introduce una hora de fin',
      dayEndBeforeStart: 'La hora de fin debe ser posterior a la de inicio',
      timezoneInvalid: 'Elige una zona horaria válida',
      targetInvalid: 'Introduce un número entero mayor que 0, o déjalo vacío',
      targetTooLong: 'Usa como máximo 366 días',
      defaultRequired: 'Debe haber un servicio predeterminado.',
      changed: 'Otra persona acaba de cambiar este servicio.',
      loadLatest: 'Cargar la versión más reciente',
      saveFailed: 'No se pudo guardar. Inténtalo de nuevo más tarde.',
      invalid: 'Revisa los campos resaltados e inténtalo de nuevo.',
    },
    saved: 'Servicio «{{name}}» guardado',
    discard: {
      title: '¿Descartar los cambios sin guardar?',
      description: 'Se perderán los cambios que has hecho en este servicio.',
      cancel: 'Seguir editando',
      confirm: 'Descartar',
    },
    empty: {
      title: 'Aún no hay servicios',
      description:
        'Crea un servicio con sus objetivos de respuesta y resolución para cada prioridad.',
      noResults: 'Ningún servicio coincide con tu búsqueda',
    },
    delete: {
      title: '¿Eliminar el servicio «{{name}}»?',
      description:
        'No se puede deshacer. Un servicio que usan los clientes no se puede eliminar, pero sí desactivar.',
      success: 'Servicio «{{name}}» eliminado',
      inUse:
        'Los clientes usan este servicio. Puedes desactivarlo en su lugar.',
      defaultRequired:
        'Este es el servicio predeterminado. Haz primero que otro servicio sea el predeterminado.',
    },
  },
  supportEdit: {
    changed: 'Alguien acaba de cambiar este registro.',
    loadLatest: 'Cargar lo más reciente',
    saveFailed: 'No se pudo guardar. Inténtalo de nuevo más tarde.',
    discardTitle: '¿Descartar los cambios sin guardar?',
    discardDescription: 'Se perderán tus cambios.',
    keepEditing: 'Seguir editando',
    discard: 'Descartar',
  },
  listToolbar: {
    filters: 'Filtros',
    filtersApplied: 'Filtros ({{count}} aplicados)',
    removeFilter: 'Quitar el filtro {{name}}',
    keyword: 'Palabra clave',
    searchIn: {
      companies: 'Buscar empresas',
      contacts: 'Buscar contactos',
      tickets: 'Buscar tickets',
      tasks: 'Buscar tareas',
      approvals: 'Buscar aprobaciones',
      users: 'Buscar usuarios',
      groups: 'Buscar grupos',
      mail: 'Buscar correo',
      formRequests: 'Buscar solicitudes del formulario',
      executions: 'Buscar ejecuciones',
    },
  },
  tickets: {
    title: 'Tickets',
    description:
      'Todos los tickets que enviaron los clientes o que registraste tú.',
    views: {
      all: 'Sin terminar',
      mine: 'Mis tickets',
      unassigned: 'Sin asignar',
      awaitingReply: 'Pendientes de respuesta',
      warning: 'En riesgo',
      breached: 'Incumplidos',
      everything: 'Todos los tickets',
    },
    filters: {
      allStatuses: 'Todos los estados',
      wholeChannel: 'Todos',
      searchOwner: 'Buscar personas',
      searchCompany: 'Buscar empresas',
      createdPresets: {
        today: 'Hoy',
        last7: 'Últimos 7 días',
        last30: 'Últimos 30 días',
        thisMonth: 'Este mes',
      },
      unknown: 'Desconocido',
    },
    fields: {
      number: '#',
      title: 'Título',
      description: 'Descripción',
      company: 'Empresa',
      contact: 'Contacto',
      service: 'Servicio',
      source: 'Canal',
      mergedFrom: 'Fusionados',
      impact: 'Impacto',
      externalId: 'ID externo',
      externalIdShort: 'ID',
      priority: 'Prioridad',
      status: 'Estado',
      tags: 'Etiquetas',
      owner: 'Responsable',
      participants: 'Participantes',
      sla: 'SLA',
      createdAt: 'Creado',
      updatedAt: 'Actualizado',
      pausedUntil: 'En pausa hasta',
    },
    number: '#{{number}}',
    moreTags: '{{count}} etiquetas más: {{names}}',
    participantsCount: '{{count}} personas',
    pausedUntilShort: 'hasta {{time}}',
    status: { open: 'Abierto', paused: 'En pausa', done: 'Terminado' },
    delete: {
      title: '¿Eliminar el ticket «{{name}}»?',
      description:
        'El ticket y su historial se eliminan definitivamente. Las tareas vinculadas se conservan, ya sin vincular.',
      success: 'Ticket {{number}} «{{name}}» eliminado',
      notManual:
        'Un ticket enviado por el cliente no se puede eliminar. Puedes cerrarlo.',
      hasApprovals:
        'Este ticket tiene aprobaciones, así que no se puede eliminar. Puedes cerrarlo.',
    },
    marks: {
      awaitingReply: 'Pendiente de respuesta',
      openWorkHint: 'Hay una tarea o aprobación vinculada aún abierta',
    },
    substatus: {
      open: 'Abierto',
      new: 'Nuevo',
      inProgress: 'En curso',
      waitingInternal: 'Esperando al equipo',
      waitingCustomer: 'Esperando al cliente',
      scheduled: 'Aplazado',
      resolved: 'Resuelto',
      closed: 'Cerrado',
    },
    noteEdit: {
      action: 'Editar',
      label: 'Nota',
      save: 'Guardar',
      edited: 'Editada',
      empty: 'Una nota no puede estar vacía',
      denied: 'Solo quien escribió una nota puede editarla',
      gone: 'Esta nota ya no existe',
      failed: 'No se guardó la nota. Inténtalo de nuevo',
    },
    noteDelete: {
      action: 'Eliminar',
      title: '¿Eliminar esta nota?',
      description:
        'Su texto y sus archivos se eliminan definitivamente y no se pueden recuperar. El historial conserva una línea que indica quién la eliminó y cuándo.',
      done: 'Nota eliminada',
      line: '{{name}} eliminó una nota',
    },
    priorityLine: 'Prioridad: {{priority}}',
    source: {
      api: 'API',
      email: 'Correo electrónico',
      feishu: 'Lark / Feishu',
      slack: 'Slack',
      whatsapp: 'WhatsApp',
      discord: 'Discord',
      teams: 'Microsoft Teams',
      wechat: 'WeChat',
      form: 'Formulario web',
      manual: 'Registrado por el equipo',
      portal: 'Portal del cliente',
    },
    sourceHint: 'Canal: {{name}}',
    copyLink: 'Copiar enlace del ticket',
    mergedInto: 'Fusionado en {{number}}',
    linkCopied: 'Enlace del ticket copiado',
    impact: {
      self: 'Solo a mí',
      team: 'A algunos de mis compañeros',
      business: 'Nuestro negocio se ha detenido',
    },
    unassigned: 'Sin asignar',
    sla: {
      headerPaused: 'SLA en pausa',
      headerOk: 'SLA en plazo',
      headerMet: 'SLA cumplido',
      headerMissed: 'SLA incumplido',
      result: { met: 'Cumplido', missed: 'Incumplido' },
      title: 'SLA',
      status: {
        ok: 'En plazo',
        warning: 'En riesgo',
        breached: 'Incumplido',
        none: 'Sin seguimiento',
      },
      remaining: 'Quedan {{duration}}',
      overdue: 'Vencido hace {{duration}}',
      dueAt: 'Vence {{time}}',
      met: 'Cumplido',
      metRounds_one: 'Cumplido una vez',
      metRounds_other: 'Cumplido {{count}} veces',
      respondedLate: 'Respondido tarde',
      completedLate: 'Resuelto tarde',
      lateRounds: '{{late}} de {{total}} con retraso',
      earlierRounds: 'Antes: {{late}} de {{total}} con retraso',
      earlierRoundsMet: 'Antes: los {{total}} cumplidos',
      paused: 'En pausa',
      none: 'Sin seguimiento',
      startsOnCustomerReply: 'Empieza cuando el cliente responda',
      pausedTotal: 'Tiempo total en pausa',
      hours: 'Horario laboral',
      noTargets: 'Este servicio no fija objetivos de SLA.',
    },
    duration: {
      d: '{{d}} d',
      h: '{{h}} h',
      m: '{{m}} min',
      hm: '{{h}} h {{m}} min',
      dh: '{{d}} d {{h}} h',
    },
    create: {
      action: 'Nuevo ticket',
      title: 'Nuevo ticket',
      companyPlaceholder: 'Buscar empresas…',
      contactPlaceholder: 'Buscar contactos…',
      contactNeedsCompany: 'Elige primero una empresa',
      descriptionPlaceholder:
        'Anota las palabras del cliente tal como las dijo en la llamada, el correo o el chat.',
      ownerMe: 'Yo',
      created: 'Ticket {{number}} creado',
    },
    form: {
      titleRequired: 'Introduce un título',
      companyRequired: 'Elige una empresa',
      contactRequired: 'Elige un contacto',
      companyInactive:
        'Esta empresa está inactiva, así que no se pueden crear tickets para ella',
      companyInvalid: 'Esta empresa no existe',
      contactInvalid: 'Este contacto se ha ido o pertenece a otra empresa',
      tagInvalid: 'Se desactivó o eliminó una etiqueta; vuelve a elegir',
      participantInvalid: 'Un participante no existe o está desactivado',
      serviceInvalid:
        'Este servicio no se puede usar para este ticket; vuelve a elegir',
      tooLong: 'Como máximo {{max}} caracteres',
      failed: 'No se pudo crear el ticket. Inténtalo más tarde.',
      noService:
        'El catálogo de servicios aún no tiene ningún servicio; añade uno antes de crear un ticket.',
      noServiceOpenCatalog: 'Abrir el catálogo de servicios',
      noServiceAskAdmin:
        'El catálogo de servicios aún no tiene ningún servicio. Pide a un administrador que añada uno y después crea el ticket.',
      contentRequired: 'Escribe algún texto',
    },
    detail: {
      title: 'Ticket',
      editTitle: 'Editar título',
      titleMore: 'Acciones del título',
      readOnly: 'No puedes gestionar tickets, así que solo puedes ver este.',
      panes: { details: 'Detalles' },
    },
    claim: {
      action: 'Asumir',
      hint: 'Hazte responsable de este ticket',
      readOnly:
        'Nadie es responsable de este ticket todavía. Asúmelo para trabajar en él.',
      done: 'Asumido: ahora eres el responsable de este ticket',
      taken: 'Este ticket acaba de cambiar; se muestra la versión más reciente',
      failed: 'No se pudo asumir el ticket. Inténtalo de nuevo.',
    },
    edit: {
      title: 'Editar ticket',
      saved: 'Ticket {{number}} guardado',
      descriptionFromCustomer:
        'La descripción es lo que escribió el cliente y no se puede cambiar. Añade lo que quieras en una nota.',
    },
    cards: { properties: 'Detalles', customer: 'Cliente' },
    queue: {
      view: 'Elige una vista',
      sort: 'Ordenar',
      sorts: {
        'attention:desc': 'Lo que requiere atención primero',
        'updatedAt:desc': 'Actualizados recientemente',
        'createdAt:desc': 'Más recientes primero',
        'priority:desc': 'Mayor prioridad primero',
        'slaDueAt:asc': 'SLA que vence antes',
      },
      empty: 'No hay tickets aquí',
      emptyHint:
        'Aquí aparecen los tickets que coinciden con esta vista y sus filtros.',
      more: 'Cargar más',
      moreFailed: 'No se pudieron cargar más tickets.',
      changeOwner: 'Responsable: {{name}}. Cambiar responsable',
      previous: 'Ticket anterior',
      next: 'Ticket siguiente',
      stepper: 'Tickets de esta lista',
      position: '{{index}} / {{total}}',
      positionLabel: 'Ticket {{index}} de {{total}} en esta lista',
    },
    options: {
      failed: 'No se pudieron cargar las opciones.',
    },
    replyLanguage: {
      unknown: 'Aún no se sabe',
      found: 'Según los mensajes del cliente',
      sources: {
        detected: 'Según los mensajes del cliente',
        requested: 'Solicitado por el cliente',
        person: 'Elegido por un compañero',
      },
      translate: 'Traducir al {{language}}',
      translated: 'Traducido al {{language}}: revísalo antes de enviarlo',
      restore: 'Restaurar lo que escribiste',
      failed:
        'No se pudo traducir esta respuesta. Inténtalo de nuevo en breve.',
      off: 'La traducción está desactivada. Actívala desde la página del agente.',
      unsentTitle: 'Esta respuesta aún no está en {{language}}',
      unsentDescription:
        'El cliente lee {{language}} y esta respuesta sigue en el idioma en que se escribió. Tradúcela para revisarla antes de enviarla, o envíala tal cual si ya está en {{language}}.',
      otherTitle:
        'Esta respuesta está en {{translated}} y el cliente lee {{language}}',
      otherDescription:
        'Esta respuesta se tradujo al {{translated}}, no al {{language}} del cliente. Tradúcela al {{language}} para revisarla antes de enviarla, o envíala tal cual si querías el {{translated}}.',
      sendAnyway: 'Enviar tal cual',
      customerLanguage: 'Idioma del cliente',
      alreadyIn:
        'La respuesta ya está en {{language}}: no hay nada que traducir.',
    },
    original: {
      label: 'Original · {{language}}',
      plain: 'Original',
      hint: 'Traducido automáticamente antes de enviarlo; el cliente solo ve la traducción de arriba',
      hide: 'Ocultar original',
      show: 'Mostrar original',
    },
    sentText: 'Lo que se envió',
    translation: {
      label: 'Traducción',
      fromInto: 'Traducido del {{language}} al {{target}}',
      into: 'Traducido al {{target}}',
      titleLabel: 'Traducción: {{title}}',
      titleFromInto: 'Traducido del {{language}} al {{target}}: {{title}}',
      pending: 'Traduciendo…',
      failed: 'No se pudo traducir este mensaje',
      hide: 'Ocultar traducción',
      show: 'Mostrar traducción',
      translateInto: 'Traducir al {{language}}',
      translate: 'Traducir',
      translateTitle: 'Traducir el título al {{language}}',
      otherLanguage: 'Elige un idioma al que traducir',
      menuLabel: 'Traducir a',
      translated: 'Traducido',
      original: 'Original',
      retry: 'Volver a traducir',
      translateFailed: 'No se pudo traducir. Inténtalo más tarde.',
      noneNeeded: 'Ya está en {{language}}: no hay nada que traducir.',
      noneNeededAny: 'No hay nada que traducir.',
    },
    timeline: {
      label: 'Historial',
      issueComment: 'Comentario en {{label}}',
      issueCommenter: 'Alguien en {{platform}}',
      customerOnly: 'Solo los mensajes con el cliente',
      showAll: 'Mostrar todos los mensajes',
      more: 'Acciones del mensaje',
      copyLink: 'Copiar enlace del mensaje',
      linkCopied: 'Enlace del mensaje copiado',
      copyMessage: 'Copiar mensaje',
      flag: 'Marcar como incorrecto',
      flagged: 'Marcado como incorrecto; cuenta en contra del envío directo',
      flaggedMark: 'Marcado como incorrecto',
      unflag: 'Desmarcar como incorrecto',
      unflagged: 'Ya no está marcado como incorrecto',
      older: 'Cargar entradas anteriores',
      olderFailed: 'No se pudieron cargar las entradas anteriores.',
      description: 'Descripción',
      customerMessage: 'Mensaje del cliente',
      repliedOn: 'Respondido en #{{number}}',
      recordedBy: 'Registrado por {{name}}',
      form: { name: 'Nombre', email: 'Correo electrónico', company: 'Empresa' },
      reply: 'Respuesta',
      replyManual: 'Respuesta registrada',
      note: 'Nota interna',
      system: 'Sistema',
      agent: 'Agente',
      agents: {
        triage: 'Clasificación de tickets',
        investigation: 'Investigar tickets',
        reply: 'Respuesta automática',
      },
      customer: 'Cliente',
      someone: 'Alguien',
    },
    activity: {
      pausedReason: 'Motivo: {{reason}}',
      created: '{{actor}} creó el ticket',
      statusChanged: '{{actor}} cambió el estado: {{from}} → {{to}}',
      substatusChanged: '{{actor}} cambió el estado: {{from}} → {{to}}',
      priorityChanged: '{{actor}} cambió la prioridad: {{from}} → {{to}}',
      assigned: '{{actor}} cambió el responsable: {{from}} → {{to}}',
      unassigned: '{{actor}} quitó al responsable {{from}}',
      tagsAdded: '{{actor}} añadió las etiquetas {{names}}',
      tagsRemoved: '{{actor}} quitó las etiquetas {{names}}',
      participantsAdded: '{{actor}} añadió a los participantes {{names}}',
      participantsRemoved: '{{actor}} quitó a los participantes {{names}}',
      serviceChanged: '{{actor}} cambió el servicio: {{from}} → {{to}}',
      titleChanged: '{{actor}} cambió el título del ticket',
      titleFrom: 'Antes: {{title}}',
      titleTo: 'Ahora: {{title}}',
      descriptionChanged: '{{actor}} editó la descripción',
      fallback: '{{actor}} actualizó el ticket',
      none: 'ninguno',
      separator: ', ',
      taskRef: '{{number}} «{{title}}»',
      taskRefTitle: '«{{title}}»',
      taskLinked: '{{actor}} vinculó la tarea {{task}}',
      taskUnlinked: '{{actor}} desvinculó la tarea {{task}}',
      taskStatusChanged: '{{actor}} movió la tarea {{task}}: {{from}} → {{to}}',
      taskDeleted: '{{actor}} eliminó la tarea {{task}}',
      approvalSubmitted:
        '{{actor}} envió la aprobación {{number}} ({{detail}}) a {{approver}}',
      approvalSubmittedNoApprover:
        '{{actor}} envió la aprobación {{number}} ({{detail}})',
      approvalApproved: '{{actor}} aprobó {{number}} ({{detail}})',
      approvalRejected: '{{actor}} rechazó {{number}} ({{detail}})',
      approvalWithdrawn: '{{actor}} retiró {{number}} ({{detail}})',
      approvalDetailAmount: '{{item}}, {{amount}}',
      customerActor: '{{name}} (cliente)',
      customerResolved: '{{actor}} lo marcó como resuelto',
      viaAgent: '(aceptando la sugerencia del agente)',
      autoReply: 'Respuesta automática',
      autoReplyInSentence: 'respuesta automática',
      autoReplyUsed: 'Usó {{reply}}',
      autoReplyEdited: 'Editó {{reply}}',
      draftedByAgent: 'Redactado por el agente',
      sentByAgent: 'Enviado por la IA',
      assignedByRule: 'Asignado a {{to}} por la regla de asignación «{{rule}}»',
      assignedByRuleNoName: 'Asignado a {{to}} por una regla de asignación',
      autoClosed:
        'Cerrado automáticamente tras {{days}} días sin respuesta del cliente',
      taskReturned:
        'La tarea {{task}} está terminada; el ticket vuelve a estar en curso',
      taskReturnedSame: 'La tarea {{task}} está terminada',
    },
    composer: {
      replyTo: 'Enviar a',
      replyThrough: '{{channel}} de #{{number}}',
      replyViaWhy: 'donde el cliente escribió por última vez',
      chatFileTooLarge:
        'Los archivos de más de {{size}} no se envían a {{channel}}: el cliente ve un aviso de que algunos adjuntos no se enviaron.',
      teamsFiles:
        'Las imágenes PNG, JPEG y GIF estáticas de hasta {{size}} y 1024 × 1024 píxeles pueden ir insertadas. Los demás archivos se envían como enlaces de SharePoint solo cuando un administrador concede acceso al sitio del canal y el equipo acepta la aplicación actualizada. Los archivos que no se pueden enviar se quedan aquí y se indica su número al cliente.',
      wechatFileMessages:
        'Cada archivo llega a WeChat como un mensaje aparte y gasta uno de los cinco mensajes permitidos hasta que el cliente vuelva a escribir. Los archivos que no caben se indican en la respuesta.',
      topicClosed:
        'El tema de {{channel}} de este ticket está cerrado, así que una respuesta no puede llegar al cliente. Regístrala en una nota; cuando el tema se vuelva a abrir en {{channel}} y el cliente escriba allí, podrás responder de nuevo.',
      feishuLargeImage:
        'Las imágenes de más de {{size}} no caben en un mensaje de Feishu: se envían a continuación como archivos aparte.',
      replyUnavailable:
        'El cliente no puede ver este ticket, así que una respuesta no le llegaría. Usa una nota interna.',
      windowClosed: {
        whatsapp:
          'Límite de WhatsApp: pasadas {{hours}} horas desde el último mensaje del cliente, solo se pueden enviar plantillas aprobadas. Envíe una plantilla para contactarle; cuando vuelva a escribir, podrá responder.',
        wechat:
          'Límite del servicio al cliente de WeChat: pasadas {{hours}} horas desde el último mensaje del cliente, ya no se puede responder. Cuando vuelva a escribir, podrá responder.',
      },
      messagesUsed:
        'Límite del servicio al cliente de WeChat: como máximo cinco mensajes hasta que el cliente vuelva a escribir, y ya se han usado. Cuando vuelva a escribir, podrá responder.',
      groupRemoved:
        'Se eliminó el grupo de {{channel}} del que procede este ticket, así que una respuesta no puede llegar al cliente. Regístrala en una nota; cuando el bot vuelva al grupo y se vincule de nuevo, los mensajes nuevos abrirán tickets nuevos.',
      mailboxDisabled:
        'El buzón de soporte «{{name}}» está desactivado, así que una respuesta no puede llegar al cliente. Escribe una nota o vuelve a activar el buzón en su configuración.',
      channelOff:
        'El canal de este ticket, {{channel}}, está desactivado, así que una respuesta no puede llegar al cliente. Escribe una nota o vuelve a activar el canal en su configuración.',
      apiRevoked:
        'Se han revocado todas las claves de API de esta empresa, así que una respuesta no puede llegar al cliente. Escribe una nota o crea una clave nueva en la configuración de la API.',
      label: 'Escribe una respuesta o una nota',
      close: 'Cerrar',
      heading: {
        reply: 'Responder a {{name}}',
      },
      draftWaiting: 'La respuesta automática tiene un borrador listo',
      handoffWaiting: 'La respuesta automática pasó esto a un compañero',
      modes: {
        reply: 'Responder',
        note: 'Nota interna',
      },
      placeholder: {
        reply: 'Responde al cliente…',
        note: 'Escribe una nota interna…',
      },
      hint: {
        replyPortal: 'El cliente verá esto',
        note: 'El cliente no verá esto',
      },
      send: {
        reply: 'Responder',
        replyAndPause: 'Responder y {{name}}',
        replyAndComplete: 'Responder y resolver',
        replyAndClose: 'Responder y cerrar',
        more: 'Más formas de responder',
        note: 'Añadir nota interna',
      },
      count: '{{count}} / {{max}}',
      failed: 'No se envió. Tu texto se conserva; inténtalo de nuevo.',
      stateChanged:
        'El estado del ticket acaba de cambiar, así que no se envió nada.',
      repliedAndPaused: 'Respondido; ticket marcado como «{{name}}»',
      repliedAndCompleted: 'Respondido; ticket resuelto',
      repliedAndClosed: 'Respondido; ticket cerrado',
    },
    transitions: {
      pause: 'Pausar',
      resume: 'Reanudar',
      complete: 'Completar',
      reopen: 'Reabrir',
      wake: 'Reanudar al vencer',
      customerReplied: 'Reanudar cuando responda el cliente',
      changeOpenSubstatus: 'Cambiar estado',
      changePausedSubstatus: 'Cambiar estado',
      changeDoneSubstatus: 'Cambiar estado',
      autoClose: 'Cerrado por falta de respuesta',
      taskReturned: 'Reanudado al terminar la tarea',
      customerResolved: 'Resuelto por el cliente',
    },
    lifecycle: {
      auto: 'Automático: {{label}}',
      created: 'Creado',
      moved: 'Ticket marcado como «{{status}}»',
      blockers: {
        TICKET_HANDLE_DENIED: 'No puedes gestionar este ticket.',
        fallback: 'Esto no se puede hacer ahora mismo.',
      },
      reopenUntil: 'Una respuesta del cliente lo reabre hasta {{time}}',
      pausedUntilTitle: 'Aplazar hasta',
      pausedReason: 'Motivo',
      pausedReasonHint: 'Opcional; solo lo ve tu equipo',
      pausedUntilDate: 'Fecha',
      pausedUntilTime: 'Hora',
      pausedUntilRequired: 'Elige la fecha y la hora hasta la que pausar',
      pausedUntilPast: 'Elige un momento futuro',
      pauseConfirm: 'Aplazar',
    },
    customer: {
      left: 'Se ha ido',
      defaultService: 'Servicio predeterminado',
      chooseService: 'Elegir servicio',
      changeService: 'Cambiar',
      expired: 'Finalizó el {{date}}. El SLA sigue este servicio.',
      serviceOption: '{{name}} · finaliza el {{date}}',
    },
    empty: {
      title: 'Aún no hay tickets',
      noOpen: 'No hay tickets abiertos',
      description:
        'Aquí aparecen los tickets que los clientes envían en el portal o que registras tú.',
      companyTitle: 'Aún no hay tickets de esta empresa',
      companyDescription:
        'Crea un ticket para registrar la solicitud de esta empresa.',
    },
    error: {
      notFound: 'Este ticket no existe o se ha eliminado.',
    },
    tasks: {
      title: 'Tareas',
      add: 'Añadir tarea',
      new: 'Nueva tarea',
      fromIntegration: 'Desde una integración',
      githubFollow: 'Vincular una incidencia o pull request',
      githubOpen: 'Nueva incidencia',
      notConnected: 'Sin conectar',
      link: 'Vincular tarea existente',
      empty: 'No hay tareas vinculadas.',
      failed: 'No se pudieron cargar las tareas.',
      linkTitle: 'Vincular tarea existente',
      task: 'Tarea',
      taskPlaceholder: 'Buscar por título de tarea…',
      taskRequired: 'Elige al menos una tarea',
      linked: 'Tarea {{number}} «{{title}}» vinculada',
      linkedMany: '{{count}} tareas vinculadas',
      unlinked: 'Tarea {{number}} «{{title}}» desvinculada',
      copyLink: 'Copiar enlace de la tarea',
      linkCopied: 'Enlace de la tarea copiado',
      unlinkAction: 'Desvincular',
      unlinkConfirm: '¿Desvincular la tarea {{number}} «{{title}}»?',
      markDone: 'Marcar «{{title}}» como terminada',
      markNotDone: 'Marcar «{{title}}» como no terminada',
      completeHint: 'Marcar como terminada',
      reopenHint: 'Marcar como no terminada',
      unlinkFailed: 'No se pudo desvincular la tarea. Inténtalo más tarde.',
      linkFailed: 'No se pudo vincular la tarea. Inténtalo más tarde.',
    },
  },
  tasks: {
    unlinkConfirm: {
      description:
        'La tarea y el ticket se conservan; solo desaparece el vínculo entre ellos. Se pueden volver a vincular.',
      confirm: 'Desvincular',
      keep: 'Mantener vinculada',
    },
    numberLabel: 'T-{{number}}',
    title: 'Tareas',
    description: 'Tus tareas y las de todos, ordenadas por vencimiento.',
    views: {
      label: 'Vistas de tareas',
      mine: 'Mis tareas',
      all: 'Sin terminar',
      done: 'Terminadas',
    },
    sorts: {
      label: 'Ordenar',
      'dueAt:asc': 'Vencen antes',
      'updatedAt:desc': 'Última actualización',
      'createdAt:desc': 'Más recientes primero',
    },
    new: 'Nueva tarea',
    platforms: {
      linear: {
        name: 'Linear',
        followItem: 'Vincular una incidencia',
        openItem: 'Nueva incidencia',
        followTitle: 'Seguir una incidencia de Linear',
        openTitle: 'Nueva incidencia de Linear',
        followHint:
          'Su título, descripción y estado vienen de Linear. El responsable, el vencimiento y los tickets se quedan aquí.',
        openNoFiles:
          'Una incidencia nueva de Linear no admite archivos: añádelos en Linear una vez abierta.',
        linkLabel: 'Enlace de la incidencia',
        linkPlaceholder:
          'Pega un enlace de incidencia de Linear o un ID como {{example}}',
        createLabel: 'Equipo de Linear',
        createPlaceholder: 'Clave del equipo, como ENG',
        repoInvalid: 'Escribe la clave del equipo, como ENG.',
        repoNotFound:
          'Linear no tiene ese equipo o la clave de API no llega a él.',
        statusFrom:
          'Terminada sigue a Linear: la tarea se completa cuando su incidencia se completa o se cancela',
        failed:
          'Linear no tiene esa incidencia o la clave de API no llega a ella. La tarea se queda como está hasta que pueda.',
        openOn: 'Abrir en Linear',
        copyLink: 'Copiar enlace de Linear',
        linkCopied: 'Enlace de Linear copiado',
        followsHint: 'Su título, descripción y estado vienen de Linear.',
        followPlaceholder:
          'Pega un enlace de incidencia de Linear o un ID como {{example}} y pulsa Intro para crear',
        openPlaceholder:
          'Título de la nueva incidencia de Linear; pulsa Intro para crear',
      },
      jira: {
        name: 'Jira',
        followItem: 'Vincular un elemento de trabajo',
        openItem: 'Nuevo elemento de trabajo',
        followTitle: 'Seguir un elemento de trabajo de Jira',
        openTitle: 'Nuevo elemento de trabajo de Jira',
        followHint:
          'Su título, descripción y estado vienen de Jira. El responsable, el vencimiento y los tickets se quedan aquí.',
        openNoFiles:
          'Un elemento de trabajo nuevo de Jira no admite archivos: añádelos en Jira una vez abierto.',
        linkLabel: 'Enlace del elemento de trabajo',
        linkPlaceholder:
          'Pega un enlace de elemento de trabajo de Jira o una clave como {{example}}',
        createLabel: 'Proyecto de Jira',
        createPlaceholder: 'Clave del proyecto, como SUP',
        repoInvalid: 'Escribe la clave del proyecto, como SUP.',
        repoNotFound: 'Jira no tiene ese proyecto o la cuenta no puede verlo.',
        statusFrom:
          'Terminada sigue a Jira: la tarea se completa cuando su elemento de trabajo llega a un estado de la categoría Done',
        failed:
          'Jira no tiene ese elemento de trabajo o la cuenta no puede verlo. La tarea se queda como está hasta que pueda.',
        openOn: 'Abrir en Jira',
        copyLink: 'Copiar enlace de Jira',
        linkCopied: 'Enlace de Jira copiado',
        followsHint: 'Su título, descripción y estado vienen de Jira.',
        followPlaceholder:
          'Pega un enlace de elemento de trabajo de Jira o una clave como {{example}} y pulsa Intro para crear',
        openPlaceholder:
          'Título del nuevo elemento de trabajo de Jira; pulsa Intro para crear',
      },
      studio: {
        name: 'NocoStudio',
        followItem: 'Seguir una incidencia existente',
        openItem: 'Nueva incidencia',
        followTitle: 'Seguir una incidencia de NocoStudio',
        openTitle: 'Nueva incidencia de NocoStudio',
        followHint:
          'El título, la descripción y el estado vienen de NocoStudio; el responsable, el vencimiento y los tickets vinculados se quedan aquí.',
        openNoFiles: 'Una incidencia nueva de NocoStudio no admite archivos.',
        linkLabel: 'Enlace de la incidencia',
        linkPlaceholder:
          'Pega un enlace o ID de incidencia de NocoStudio (como PM-123)',
        createLabel: 'Proyecto de NocoStudio',
        createPlaceholder: 'Elige un proyecto',
        repoInvalid: 'Elige un proyecto.',
        repoNotFound:
          'NocoStudio no tiene ese proyecto o la clave no puede verlo.',
        statusFrom:
          'Terminada sigue a NocoStudio: la tarea se termina cuando su incidencia se termina o se cancela',
        failed:
          'NocoStudio no tiene esa incidencia o la clave no puede verla. La tarea se queda como estaba hasta que se pueda volver a leer.',
        openOn: 'Abrir en NocoStudio',
        copyLink: 'Copiar enlace de NocoStudio',
        linkCopied: 'Enlace de NocoStudio copiado',
        followsHint:
          'El título, la descripción y el estado vienen de NocoStudio.',
        followPlaceholder:
          'Pega un enlace o ID de incidencia de NocoStudio (como PM-123) y pulsa Intro',
        openPlaceholder:
          'Título de la nueva incidencia de NocoStudio; pulsa Intro',
      },
    },
    external: {
      comments: {
        title: 'Comentarios en {{platform}}',
        titleCount: 'Comentarios en {{platform}} ({{count}})',
        empty: 'Aún no hay comentarios.',
        loadFailed: 'No se pudieron cargar los comentarios.',
        someone: 'Alguien',
        more: 'Mostrar {{count}} más',
        fewer: 'Mostrar menos',
      },
      statusFromGithub:
        'Terminada sigue a GitHub: la tarea se completa cuando su incidencia se cierra o su pull request se fusiona',
      linkLabel: 'Enlace de la incidencia o pull request',
      linkPlaceholder:
        'Pega un enlace de incidencia o pull request de GitHub, o un ID como owner/repo#12',
      createLabel: 'Repositorio de GitHub',
      createPlaceholder: 'propietario/repositorio',
      open: 'Abrir en GitHub',
      copyLink: 'Copiar enlace de GitHub',
      linkCopied: 'Enlace de GitHub copiado',
      unlink: 'Dejar de seguir',
      unlinkConfirm: {
        title: '¿Dejar de seguir {{key}}?',
        description:
          'La tarea pasa a ser una tarea normal y conserva su título, su descripción y si está terminada tal como están ahora. Ya no sigue a {{platform}} y se puede editar aquí. {{key}} no cambia en {{platform}}.',
        keep: 'Seguir siguiendo',
      },
      syncedAt: 'Leído {{time}}',
      assignedTo: 'Asignado a {{name}}',
      failed:
        'GitHub ya no muestra esta incidencia o pull request, o el token no puede verla. La tarea se queda como estaba hasta que pueda.',
      followsHint: 'Su título, descripción y estado vienen de GitHub.',
      from: 'De {{name}}',
      errors: {
        GITHUB_NOT_FOUND:
          'GitHub no tiene ninguna incidencia o pull request así que el token pueda ver.',
        GITHUB_UNREACHABLE:
          'No se pudo conectar con GitHub. Inténtalo más tarde.',
        GITHUB_REFUSED:
          'GitHub lo rechazó: el token no llega a este repositorio o no tiene acceso a sus incidencias o pull requests.',
        GITHUB_NOT_CONNECTED: 'GitHub ya no está conectado.',
        LINEAR_NOT_CONNECTED: 'Linear ya no está conectado.',
        LINEAR_NOT_FOUND:
          'Linear no tiene esa incidencia o la clave de API no llega a ella.',
        LINEAR_UNREACHABLE:
          'No se pudo conectar con Linear. Inténtalo más tarde.',
        LINEAR_REFUSED:
          'Linear lo rechazó: la clave de API no llega a este equipo o incidencia.',
        JIRA_NOT_CONNECTED: 'Jira ya no está conectado.',
        JIRA_NOT_FOUND:
          'Jira no tiene ese elemento de trabajo o la cuenta no puede verlo.',
        JIRA_UNREACHABLE: 'No se pudo conectar con Jira. Inténtalo más tarde.',
        JIRA_REFUSED:
          'Jira lo rechazó: la cuenta no puede ver este proyecto o elemento de trabajo, o no puede crear uno.',
        STUDIO_NOT_CONNECTED: 'NocoStudio está desconectado.',
        STUDIO_NOT_FOUND:
          'NocoStudio no tiene esa incidencia o la clave no puede verla.',
        STUDIO_UNREACHABLE:
          'No se puede conectar con NocoStudio. Inténtalo más tarde.',
        STUDIO_REFUSED:
          'NocoStudio lo rechazó: la clave no puede ver el proyecto o la incidencia, o no puede crear incidencias.',
        STUDIO_OWNER_REQUIRED:
          'Nadie en NocoStudio tiene el correo del responsable de la tarea, así que la nueva incidencia no tiene responsable. Configura un responsable predeterminado en Integraciones › NocoStudio.',
        EXTERNAL_ALREADY_LINKED:
          'Otra tarea ya sigue esta incidencia o pull request.',
        INVALID_INPUT:
          'Eso no parece una incidencia, una pull request ni un repositorio.',
        failed: 'No se pudo completar. Inténtalo más tarde.',
      },
    },
    quickCreate: {
      placeholder: 'Título de la tarea; pulsa Intro para crear',
      followPlaceholder:
        'Pega un enlace de incidencia o pull request de GitHub, o un ID como owner/repo#12, y pulsa Intro para crear',
      openPlaceholder:
        'Título de la nueva incidencia de GitHub; pulsa Intro para crear',
      descriptionPlaceholder: 'Añade una descripción…',
      ticketPlaceholder: 'Vincular tickets…',
    },
    status: {
      todo: 'Sin terminar',
      done: 'Terminada',
      all: 'Todos los estados',
    },
    due: {
      overdue: 'Vencidas',
      week: 'Vencen en 7 días',
      none: 'Sin vencimiento',
    },
    integration: { none: 'Sin integración' },
    owner: { placeholder: 'Buscar personas…' },
    fields: {
      number: 'Número',
      title: 'Título',
      description: 'Descripción',
      owner: 'Responsable',
      integration: 'Integración',
      dueAt: 'Vencimiento',
      status: 'Estado',
      tickets: 'Tickets vinculados',
      createdBy: 'Creada por',
      createdAt: 'Creada',
      completedAt: 'Completada',
      updatedAt: 'Actualizada',
    },
    ticketsMore: '+{{count}}',
    resetSort: 'Volver a ordenar por vencimiento',
    empty: {
      title: 'Aún no hay tareas',
      description:
        'Crea una tarea para pasar trabajo de seguimiento a un compañero.',
      mineTitle: 'Aún no tienes tareas',
      mineDescription: 'Aquí aparecen las tareas que te asignan.',
      doneTitle: 'Aún no hay nada terminado',
      doneDescription:
        'Aquí aparecen las tareas que se marcan como terminadas.',
      todoTitle: 'No hay nada pendiente',
      mineTodoDescription: 'Todo lo que tienes asignado está terminado.',
      showDone: 'Mostrar terminadas',
      todoDescription: 'Las tareas terminadas están en «Todos los estados».',
      allTodoDescription: 'Todas las tareas están terminadas.',
      showAll: 'Mostrar todos los estados',
    },
    form: {
      newTitle: 'Nueva tarea',
      drafted:
        'El asistente ha redactado esto. Revísalo y cámbialo antes de crearla; no se crea nada hasta entonces.',
      editTitle: 'Editar tarea',
      titleRequired: 'Introduce un título',
      ownerRequired: 'Elige un responsable',
      followTitle: 'Seguir una incidencia o pull request de GitHub',
      openTitle: 'Nueva incidencia de GitHub',
      openNoFiles:
        'Una incidencia nueva de GitHub no admite archivos: añádelos en GitHub una vez abierta.',
      alreadyFollowed: '{{number}} ya sigue esta incidencia o pull request.',
      linkTaken: 'Vincular {{number}} a este ticket',
      takenOnTicket: 'Ya está vinculada a este ticket.',
      issueRequired: 'Pega un enlace a una incidencia o pull request',
      assignee: 'Asignar en {{platform}}',
      assigneeNone: 'Sin asignar',
      assigneeWaiting: 'Elige primero adónde va la incidencia',
      followHint:
        'Su título, descripción y estado vienen de GitHub. El responsable, el vencimiento y los tickets se quedan aquí.',
      linkedTicket: 'Ticket vinculado',
      createFailed: 'No se pudo crear la tarea. Inténtalo más tarde.',
    },
    dueInput: {
      date: 'Fecha',
      time: 'Hora',
      datePlaceholder: 'Sin vencimiento',
      dateRequired: 'Elige una fecha',
      timeRequired: 'Introduce una hora',
      clearTime: 'Sin hora: vence al final del día',
      past: 'Esta hora ya ha pasado; la tarea aparecerá como vencida.',
      clear: 'Borrar',
      done: 'Hecho',
    },
    duePopover: {
      title: 'Cambiar vencimiento',
      saved: 'Vencimiento de la tarea {{number}} «{{title}}» actualizado',
      cleared: 'Vencimiento de la tarea {{number}} «{{title}}» borrado',
      failed: 'No se pudo guardar el vencimiento. Inténtalo más tarde.',
    },
    created: 'Tarea {{number}} «{{title}}» creada',
    saved: 'Tarea {{number}} «{{title}}» guardada',
    deleted: 'Tarea {{number}} «{{title}}» eliminada',
    alreadyDeleted: 'La tarea {{number}} «{{title}}» ya se ha eliminado.',
    error: {
      notFound: 'Esta tarea no existe o se ha eliminado.',
      ticketNotFound: 'Este ticket no existe o se ha eliminado.',
      ticketGoneNamed:
        'El ticket {{number}} ya no existe. Quítalo e inténtalo de nuevo.',
      ticketDenied: 'No puedes cambiar este ticket.',
      ticketDeniedNamed: 'No puedes cambiar el ticket «{{number}}».',
      deleteFailed: 'No se pudo eliminar la tarea. Inténtalo más tarde.',
    },
    detail: {
      title: 'Tarea',
      noDescription: 'Sin descripción. Haz doble clic para añadir una.',
      noDescriptionReadOnly: 'Sin descripción.',
      readOnly: 'Solo puedes ver esta tarea.',
      editTitle: 'Editar título',
      editDescription: 'Editar descripción',
      titleRequired: 'Introduce un título',
    },
    cards: {
      properties: 'Detalles',
      description: 'Descripción',
      tickets: 'Tickets vinculados',
    },
    transitions: {
      complete: 'Completar',
      reopen: 'Reabrir',
    },
    lifecycle: {
      moved: 'Tarea {{number}} «{{title}}» marcada como «{{status}}»',
      undo: 'Deshacer',
      created: 'Creada',
      unavailable: 'Esto no se puede hacer ahora mismo.',
    },
    links: {
      add: 'Vincular ticket',
      dialogTitle: 'Vincular ticket',
      ticket: 'Ticket',
      ticketPlaceholder: 'Buscar por número o título…',
      ticketRequired: 'Elige un ticket',
      confirm: 'Vincular',
      added: '«{{number}}» vinculado',
      addedMany: '{{count}} tickets vinculados',
      notLinked: '{{numbers}} sin vincular: {{reason}}',
      removed: '«{{number}}» desvinculado',
      unlink: 'Desvincular «{{number}}»',
      unlinkConfirm: '¿Desvincular el ticket «{{number}}»?',
      empty: 'No hay tickets vinculados.',
      failed: 'No se pudo vincular el ticket. Inténtalo más tarde.',
      unlinkFailed: 'No se pudo desvincular el ticket. Inténtalo más tarde.',
    },
    delete: {
      title: '¿Eliminar la tarea «{{title}}»?',
      description:
        'Sus notas y su historial se eliminan con ella; los tickets vinculados registran la eliminación. No se puede deshacer.',
    },
    composer: {
      label: 'Escribe un comentario',
      placeholder:
        'Escribe un comentario; usa @ para mencionar a un compañero…',
      send: 'Comentar',
      failed:
        'No se publicó el comentario; tu texto se conserva. Inténtalo de nuevo.',
    },
    timeline: {
      label: 'Historial',
      empty: 'Aún no hay historial.',
      note: 'Comentario',
    },
    activity: {
      created: '{{actor}} creó la tarea',
      titleChanged: '{{actor}} cambió el título',
      descriptionChanged: '{{actor}} editó la descripción',
      ownerChanged: '{{actor}} cambió el responsable: {{from}} → {{to}}',
      dueChanged: '{{actor}} fijó el vencimiento en {{to}}',
      dueCleared: '{{actor}} borró el vencimiento',
      statusChanged: '{{actor}} cambió el estado: {{from}} → {{to}}',
      ticketLinked: '{{actor}} vinculó el ticket {{number}}',
      ticketUnlinked: '{{actor}} desvinculó el ticket {{number}}',
      externalLinked: '{{actor}} vinculó la incidencia {{key}} de {{platform}}',
      externalUnlinked:
        '{{actor}} dejó de seguir la incidencia {{key}} de {{platform}}',
      externalLinkedPull:
        '{{actor}} vinculó la pull request {{key}} de {{platform}}',
      externalUnlinkedPull:
        '{{actor}} dejó de seguir la pull request {{key}} de {{platform}}',
      externalTitle: '{{actor}} trajo el nuevo título de GitHub: «{{to}}»',
      externalDescription: '{{actor}} trajo la descripción de GitHub',
      fallback: '{{actor}} actualizó la tarea',
    },
  },
  userRoleScopes: { customerPortal: 'Portal del cliente', customer: 'Cliente' },
  portal: {
    closed: {
      title: 'El portal de soporte no está disponible',
      description:
        'El equipo de soporte lo ha cerrado por ahora. Tus tickets y tu cuenta se conservan, y podrás continuar cuando vuelva a abrirse.',
    },
    header: { title: 'Portal de soporte', accountMenu: 'Menú de la cuenta' },
    account: {
      menu: 'Cuenta y contraseña',
      signOut: 'Cerrar sesión',
      signingOut: 'Cerrando sesión…',
      signOutFailed: 'No se pudo cerrar la sesión. Inténtalo de nuevo.',
    },
    loadFailed:
      'No se pudo cargar. Comprueba tu conexión e inténtalo de nuevo.',
    retry: 'Reintentar',
    back: 'Volver',
    list: {
      greeting: {
        morning: 'Buenos días, {{name}}',
        afternoon: 'Buenas tardes, {{name}}',
        evening: 'Buenas noches, {{name}}',
      },
      waitingCount: 'Tickets pendientes de tu respuesta: {{count}}.',
      overview: 'Mis tickets',
      overviewAll: 'Todos los tickets',
      services: {
        title: 'Servicios de soporte',
        none: 'Ningún servicio en vigor',
        from: 'Desde el {{date}}',
        until: 'Hasta el {{date}}',
      },
      unread: 'Nueva respuesta',
      descriptionNoCompany: 'Envía aquí tus problemas y sigue su evolución.',
      tabs: {
        label: 'Vistas de tickets',
        mine: 'Míos',
        company: 'De mi empresa',
      },
      new: 'Nuevo ticket',
      status: { all: 'Todos' },
      submitter: {
        label: 'Remitente',
        search: 'Buscar remitentes',
        none: 'Ningún remitente coincide',
      },
      sort: {
        label: 'Ordenar',
        activity: 'Última actividad',
        created: 'Enviados recientemente',
      },
      sharingOff: 'Tu empresa ya no comparte los tickets',
      empty: {
        title: 'Aún no hay tickets',
        description:
          'Cuando algo vaya mal, envía aquí un ticket y te responderemos.',
      },
      noResults: 'Ningún ticket coincide',
      clear: 'Quitar filtros',
    },
    status: {
      inProgress: 'En curso',
      waitingForYou: 'Pendiente de ti',
      resolved: 'Resuelto',
      closed: 'Cerrado',
    },
    new: {
      title: 'Nuevo ticket',
      fieldTitle: 'Asunto',
      fieldDescription: '¿En qué podemos ayudarte?',
      fieldImpact: 'Impacto',
      impactNone: 'No lo sé',
      impactHint: 'Nos ayuda a valorar su urgencia.',
      create: 'Crear',
      creating: 'Creando…',
      titleRequired: 'Introduce un asunto',
      descriptionRequired: 'Describe el problema',
      tooLong: 'Usa como máximo {{max}} caracteres',
      failed: 'No se pudo crear el ticket. Inténtalo más tarde.',
      noService:
        'Ahora no se pueden enviar tickets. Ponte en contacto con el equipo que te da soporte.',
      created: 'Ticket {{number}} creado',
    },
    ticket: {
      title: 'Ticket',
      details: 'Detalles',
      submittedBy: 'Enviado por',
      submittedAt: 'Enviado',
      lastActivity: 'Última actualización',
      support: 'Soporte · {{name}}',
      agent: 'Asistente de IA',
      notFound: 'Este ticket no existe o no puedes verlo.',
      conversation: 'Conversación',
      reopensOnReplyNote:
        'Este ticket ha finalizado. Si el problema continúa, responde en un plazo de {{remaining}} y se volverá a abrir.',
      closedNote:
        'Este ticket ha finalizado y ya no admite respuestas. Si aún necesitas ayuda, abre un nuevo ticket.',
      mergedNoteBefore: 'Este ticket se ha fusionado con ',
      mergedNoteAfter: '. Continúa la conversación allí.',
      mergedElsewhere:
        'Este ticket se ha fusionado con el #{{number}}. El soporte continúa allí y te contactará por la vía por la que llegó ese ticket, por ejemplo por correo electrónico.',
      autoClosedNote:
        'Este ticket se cerró automáticamente porque no recibimos respuesta tuya; ya no admite respuestas. Si aún necesitas ayuda, abre un nuevo ticket.',
      newTicket: 'Nuevo ticket',
      older: 'Cargar mensajes anteriores',
      olderFailed: 'No se pudieron cargar los mensajes anteriores.',
    },
    composer: {
      label: 'Escribe una respuesta',
      placeholder: 'Escribe una respuesta…',
      send: 'Enviar',
      failed:
        'Tu respuesta no se ha enviado; el texto se conserva. Inténtalo de nuevo.',
      closedMeanwhile:
        'El ticket se acaba de cerrar; tu respuesta no se ha enviado.',
      unsentLabel: 'Tu respuesta sin enviar',
      copyUnsent: 'Copiar respuesta',
    },
    resolve: {
      action: 'Marcar como resuelto',
      title: '¿Marcar «{{title}}» como resuelto?',
      description_one:
        'El ticket se marcará como resuelto. Si el problema continúa, responde en un plazo de {{count}} día y se volverá a abrir.',
      description_other:
        'El ticket se marcará como resuelto. Si el problema continúa, responde en un plazo de {{count}} días y se volverá a abrir.',
      confirm: 'Confirmar',
      cancel: 'Cancelar',
      done: '{{number}} «{{title}}» marcado como resuelto',
      failed: 'No se ha podido completar. Inténtalo más tarde.',
      changed: 'El ticket acaba de cambiar; se ha actualizado.',
    },
    denied: {
      title: 'Tu cuenta no puede usar el portal de soporte en este momento',
      description: 'Ponte en contacto con quienes te dan soporte.',
    },
    staffOnly: {
      title: 'Esta página es para clientes',
      description: 'Has iniciado sesión con una cuenta del equipo de soporte.',
      home: 'Ir al inicio',
    },
    accountPage: {
      title: 'Cuenta y contraseña',
      description: 'Tus datos de inicio de sesión y tu contraseña.',
      card: 'Cuenta',
      cardDescription:
        'Tu equipo de soporte mantiene tu nombre y tu correo electrónico.',
      name: 'Nombre',
      email: 'Correo electrónico',
      company: 'Empresa',
    },
    password: {
      card: 'Cambiar contraseña',
      description:
        'Tras el cambio se cerrará la sesión en los demás dispositivos.',
      current: 'Contraseña actual',
      new: 'Nueva contraseña',
      newHint: 'Al menos 8 caracteres',
      confirm: 'Confirmar nueva contraseña',
      save: 'Guardar',
      saving: 'Guardando…',
      currentRequired: 'Introduce tu contraseña actual',
      tooShort: 'Usa al menos 8 caracteres',
      tooLong: 'Usa como máximo 128 caracteres',
      mismatch: 'Las nuevas contraseñas no coinciden',
      same: 'Elige una contraseña distinta de la actual',
      wrongCurrent: 'La contraseña actual no es correcta',
      failed: 'No se cambió la contraseña. Inténtalo más tarde.',
      saved:
        'Contraseña cambiada; se ha cerrado la sesión en los demás dispositivos',
    },
  },

  myTickets: {
    title: 'Mis tickets',
    scopes: { unfinished: 'Sin terminar', done: 'Terminados', all: 'Todos' },
    role: {
      owner: 'Responsable',
      participant: 'Participante',
    },
    me: { owner: 'Responsable', participant: 'Participante' },
    column: { me: 'Mi rol' },
    empty: {
      title: 'Ahora no hay nada pendiente de ti',
      description:
        'Aquí aparecen los tickets que tienes asignados o en los que participas.',
    },
  },

  approvals: {
    title: 'Aprobaciones',
    files: {
      draftHint:
        'Añade o quita archivos en Editar; no se pueden cambiar después de enviarla.',
      submitNote:
        'Los archivos también se envían y no se pueden cambiar después.',
    },
    numberLabel: 'A-{{number}}',
    composer: {
      label: 'Comentario',
      placeholder: 'Escribe un comentario…',
      send: 'Comentar',
      failed: 'No se envió el comentario. Inténtalo de nuevo.',
      noFiles:
        'Los comentarios de una aprobación no admiten archivos: añádelos editando la aprobación.',
    },
    sorts: {
      label: 'Ordenar',
      'submittedAt:asc': 'Enviadas primero',
      'submittedAt:desc': 'Enviadas al final',
      'updatedAt:desc': 'Actualizadas recientemente',
      'number:desc': 'Más recientes',
    },
    views: {
      label: 'Vistas de aprobaciones',
      approver: 'Asignadas a mí',
      mine: 'Creadas por mí',
      all: 'Todas',
    },
    new: 'Nueva aprobación',
    status: {
      all: 'Todos los estados',
      draft: 'Borrador',
      pending: 'Pendiente',
      approved: 'Aprobada',
      rejected: 'Rechazada',
      withdrawn: 'Retirada',
    },
    items: {
      refund: 'Reembolso',
      discount: 'Descuento',
      extendService: 'Ampliación del servicio',
      outOfScope: 'Soporte fuera del alcance',
      other: 'Otro',
    },
    fields: {
      item: 'Concepto',
      ticket: 'Ticket',
      description: 'Descripción',
      applicant: 'Creada por',
      approver: 'Aprobador',
      owner: 'Responsable',
      status: 'Estado',
      createdAt: 'Creada',
      submittedAt: 'Enviada',
      decidedAt: 'Decidida',
      updatedAt: 'Actualizada',
      comment: 'Comentario',
    },
    empty: {
      approverTitle: 'No tienes aprobaciones asignadas',
      approverDescription: 'Aquí aparecen las aprobaciones que te envían.',
      pendingTitle: 'No hay nada pendiente de ti',
      pendingDescription:
        'Las que ya has decidido están en «Todos los estados».',
      showAll: 'Mostrar todos los estados',
      mineTitle: 'No has iniciado ninguna aprobación',
      mineDescription:
        'Cuando un ticket necesite un reembolso, un descuento o algo que supere tu autoridad, crea una aprobación desde él.',
      allTitle: 'Aún no hay aprobaciones',
      allDescription:
        'Crea una aprobación desde un ticket para que decida alguien con autoridad para ello.',
      noCreate:
        'Crear aprobaciones requiere permiso; pídeselo a un administrador.',
      noView:
        'Aún no puedes ver ni crear aprobaciones; pídeselo a un administrador.',
    },
    detail: {
      title: 'Aprobación',
      noDescription: 'Sin descripción.',
      noDescriptionEditable: 'Sin descripción. Haz doble clic para añadir una.',
      editDescription: 'Editar descripción',
      changeTicket: 'Cambiar el ticket vinculado',
      changeTicketShort: 'Cambiar',
      ticketLocked: 'Solo un borrador puede pasar a otro ticket.',
      result: 'Decisión',
      waiting: 'Esperando a {{name}}',
      waitingNoApprover: 'Esperando una decisión',
      withdrawnLine: 'Retirada por {{name}} el {{time}}',
      history: 'Historial',
      info: 'Detalles',
      reloadFailed: 'No se pudo actualizar; lo que ves puede no estar al día.',
      someone: 'Alguien',
    },
    approverHint: {
      matching: 'Leyendo la configuración de aprobadores…',
      ruleFailed: 'No se pudo leer la configuración de aprobadores.',
    },
    actions: {
      submit: 'Enviar para aprobación',
      approve: 'Aprobar',
      reject: 'Rechazar',
      withdraw: 'Retirar',
      saveDraft: 'Guardar borrador',
    },
    submitBlocked: {
      description: 'Añade primero una descripción',
    },
    submitConfirm: {
      title: '¿Enviar la aprobación «{{number}}»?',
      description:
        'No se puede cambiar mientras esté pendiente, pero puedes retirarla.',
      noApprover:
        'No hay ningún aprobador fijado: edita la aprobación y elige uno.',
      noDescription: 'Añade primero una descripción.',
      loadFailed: 'No se pudo leer el aprobador. Inténtalo de nuevo.',
      edit: 'Editar',
      confirm: 'Enviar',
    },
    approveDialog: {
      title: 'Aprobar «{{number}}»',
    },
    rejectDialog: {
      title: 'Rechazar «{{number}}»',
      reason: 'Motivo',
      reasonRequired: 'Introduce un motivo',
    },
    commentTooLong: 'Usa como máximo {{max}} caracteres',
    withdrawConfirm: {
      title: '¿Retirar la aprobación «{{number}}»?',
      description:
        'El aprobador ya no podrá aprobarla ni rechazarla. Puedes cambiarla y volver a enviarla, o eliminarla.',
    },
    delete: {
      title: '¿Eliminar la aprobación «{{number}}»?',
      description: 'Una aprobación eliminada no se puede recuperar.',
      done: 'Aprobación «{{number}}» eliminada',
      gone: 'La aprobación «{{number}}» ya se había eliminado.',
      notDraft: 'Esta aprobación ya se envió y no se puede eliminar.',
      failed: 'No se pudo eliminar. Inténtalo más tarde.',
    },
    toast: {
      saved: 'Borrador «{{number}}» guardado',
      submitted: '«{{number}}» enviada a {{name}}',
      submittedNoName: '«{{number}}» enviada',
      approved: '«{{number}}» aprobada',
      rejected: '«{{number}}» rechazada',
      withdrawn: '«{{number}}» retirada',
      changed: 'La aprobación acaba de cambiar; se ha actualizado.',
      linkCopied: 'Enlace de la aprobación copiado',
    },
    form: {
      newTitle: 'Nueva aprobación',
      editTitle: 'Editar la aprobación «{{number}}»',
      ticketRequired: 'Elige un ticket',
      itemRequired: 'Elige un concepto',
      descriptionRequired: 'Añade una descripción antes de enviarla',
      approverRequired: 'Elige un aprobador antes de enviarla',
      approverSelf: 'No puedes aprobar tu propia solicitud',
      approverInvalid: 'Esta persona no puede aprobar; elige a otra',
      approverNotConfigured:
        'Elige uno de los aprobadores fijados para este concepto',
      itemDisabled: 'Este concepto está desactivado; elige otro',
      ticketPlaceholder: 'Buscar por número o título del ticket…',
      itemPlaceholder: 'Elige un concepto',
      approverPlaceholder: 'Buscar por nombre…',
      approverInline: 'Elige un aprobador',
      descriptionPlaceholder: 'Añade una descripción…',
      noOwner: 'El ticket aún no tiene responsable',
      ownerFromTicket: 'Se muestra al elegir un ticket',
      ownerLocked:
        'El responsable de una aprobación es el responsable de su ticket',
      itemsLoading: 'Cargando conceptos…',
      itemsFailed: 'No se pudieron cargar los conceptos de aprobación.',
      itemDisabledSuffix: '{{name}} (desactivado)',
      notDraft: 'Esta aprobación ya se envió y no se puede cambiar.',
      editForbidden:
        'Solo el solicitante puede cambiar un borrador o una aprobación retirada.',
      forbidden: 'No puedes cambiar esta aprobación.',
      ticketDenied: 'No puedes crear una aprobación en este ticket.',
      failed: 'No se ha guardado. Inténtalo más tarde.',
    },
    error: {
      notFound: 'Esta aprobación no existe o se ha eliminado.',
      forbidden: 'No puedes ver esta aprobación.',
      decideForbidden: 'No puedes actuar sobre esta aprobación.',
      failed: 'No se ha podido completar. Inténtalo más tarde.',
    },
    history: {
      create: '{{actor}} creó el borrador',
      submit: '{{actor}} la envió a {{approver}}',
      submitNoApprover: '{{actor}} la envió',
      approve: '{{actor}} la aprobó',
      reject: '{{actor}} la rechazó',
      withdraw: '{{actor}} la retiró',
      ticketChanged: '{{actor}} la pasó a otro ticket: {{from}} → {{to}}',
      itemChanged: '{{actor}} cambió el concepto: {{from}} → {{to}}',
      approverChanged: '{{actor}} cambió el aprobador: {{from}} → {{to}}',
      approverSet: '{{actor}} fijó como aprobador a {{to}}',
      approverCleared: '{{actor}} quitó el aprobador',
      descriptionChanged: '{{actor}} cambió la descripción',
      comment: 'Comentario: {{comment}}',
    },
    card: {
      title: 'Aprobaciones',
      empty: 'Aún no hay aprobaciones.',
      failed: 'No se pudieron cargar las aprobaciones.',
      approverLine: 'Aprobador: {{name}}',
      copyLink: 'Copiar enlace de la aprobación',
      applicantLine: 'Solicitante: {{name}}',
    },
    lifecycle: {
      created: 'Creada',
      states: {
        draft: 'Borrador',
        pending: 'Pendiente',
        approved: 'Aprobada',
        rejected: 'Rechazada',
        withdrawn: 'Retirada',
      },
      transitions: {
        submit: 'Enviar',
        approve: 'Aprobar',
        reject: 'Rechazar',
        withdraw: 'Retirar',
      },
    },
  },

  tags: {
    title: 'Etiquetas',
    description:
      'Categorías para los tickets, que también sirven como tipos de solicitud.',
    new: 'Nueva etiqueta',
    newTitle: 'Nueva etiqueta',
    search: {
      label: 'Buscar etiquetas',
      placeholder: 'Buscar por nombre de etiqueta…',
    },
    readOnly: 'Solo puedes verlo; pide a un administrador que lo cambie.',
    reorder: {
      column: 'Orden',
      handle: 'Arrastra para reordenar «{{name}}»',
      moveUp: 'Subir',
      moveDown: 'Bajar',
      moved: '«{{name}}» movida',
      changed:
        'Otra persona acaba de cambiar las etiquetas. Se muestra lo más reciente.',
      unknown:
        'No se pudo confirmar que se guardara el orden. Se muestra el orden actual.',
    },
    preview: 'Vista previa',
    customColor: {
      picker: 'Elige un color propio',
      code: 'Código de color',
      apply: 'Aplicar',
    },
    fields: {
      name: 'Nombre',
      color: 'Color',
      description: 'Descripción',
      descriptionPlaceholder: 'Añade una descripción',
      ticketCount: 'Tickets',
      enabled: 'Activada',
    },
    colors: {
      gray: 'Gris',
      red: 'Rojo',
      orange: 'Naranja',
      amber: 'Ámbar',
      green: 'Verde',
      teal: 'Verde azulado',
      blue: 'Azul',
      violet: 'Violeta',
      pink: 'Rosa',
    },
    created: 'Etiqueta «{{name}}» creada',
    enabledToast: 'Etiqueta «{{name}}» activada',
    disabledToast: 'Etiqueta «{{name}}» desactivada',
    capNotice:
      'Solo se muestran las primeras {{count}} etiquetas. Usa la búsqueda para acotar los resultados.',
    empty: {
      title: 'Aún no hay etiquetas',
      description: 'Crea etiquetas para clasificar los tickets.',
    },
    delete: {
      title: '¿Eliminar la etiqueta «{{name}}»?',
      description: 'No se puede deshacer.',
      success: 'Etiqueta «{{name}}» eliminada',
      inUse: 'Hay tickets que usan esta etiqueta; desactívala en su lugar.',
    },
    form: {
      nameRequired: 'Introduce un nombre',
      nameTaken: 'Ya existe una etiqueta con este nombre',
    },
  },

  workflows: {
    title: 'Gestión de flujos de trabajo',
    description: 'Los procesos de negocio y sus ejecuciones.',
    tabs: {
      definitions: 'Definiciones',
      executions: 'Ejecuciones',
    },
    tickets: {
      title: 'Gestión de tickets',
      description:
        'Cómo pasan los tickets entre abiertos, en pausa y terminados, y durante cuánto tiempo se puede reabrir un ticket terminado.',
      flow: {
        customerReplied: 'Respuesta del cliente',
        wake: 'Se acabó el plazo',
        autoClose_one: 'Tras {{count}} día',
        autoClose_other: 'Tras {{count}} días',
        reopen_one: 'El cliente responde en un plazo de {{count}} día',
        reopen_other: 'El cliente responde en un plazo de {{count}} días',
        customerResolved: 'El cliente lo resuelve',
        groups: { unfinished: 'Sin terminar', ended: 'Finalizados' },
        routesLabel: 'Cambios que no hace ninguna persona',
        route: 'De {{from}} a {{to}}: {{label}}',
        listSeparator: ', ',
        legend: {
          customer: 'Por el cliente',
          automatic: 'Automático',
          manual:
            'Las personas pueden elegir cualquier estado; al posponer se pide una hora.',
        },
      },
    },
    tasks: {
      title: 'Gestión de tareas',
      description: 'Las tareas, de sin hacer a hechas, y reabiertas.',
      diagramLabel: 'Diagrama de gestión de tareas',
    },
    approvals: {
      title: 'Proceso de aprobación',
      description:
        'Las aprobaciones pasan de borrador a pendiente y después a aprobada, rechazada o retirada. El aprobador se elige al enviarla según la configuración de aprobadores.',
      diagramLabel: 'Diagrama del proceso de aprobación',
    },

    empty: 'Aún no hay flujos de trabajo',
    definitions: {
      detailTitle: 'Detalles del flujo de trabajo',
      workflow: 'Flujo de trabajo',
      executionCount: 'Ejecuciones',
      executionActivity: 'Ejecuciones y última actividad',
      never: 'Nunca ejecutado',
      latest: 'Última: {{time}}',
      count_one: '{{count}} ejecución',
      count_other: '{{count}} ejecuciones',
    },
    diagram: 'Diagrama',
    diagramLabel: 'Diagrama de gestión de tickets',
    parameters: 'Parámetros',
    noParameters: 'Este flujo de trabajo no tiene parámetros ajustables.',
    executions: {
      workflowFilter: 'Flujo de trabajo',
      task: 'Tarea',
      approval: 'Aprobación',
      detailTitle: 'Detalles de la ejecución',
      empty: {
        title: 'Aún no hay ejecuciones',
        description: 'Aparecen en cuanto los tickets empiezan a moverse.',
      },
      filters: { state: 'Estado' },
      record: 'Ticket',
      owner: 'Responsable',
      workflow: 'Flujo de trabajo',
      state: 'Estado actual',
      changedAt: 'Última transición',
      previous: 'Página anterior',
      next: 'Página siguiente',
      page: 'Página {{page}} de {{pages}}',
      noEffects: 'Este flujo de trabajo no ejecuta acciones posteriores.',
      recordedParam: '{{value}} (registrado)',
      recordedLine: '{{label}}: {{value}}',
      notRecorded: 'No registrado',
      notFound: 'Esta ejecución no existe.',
      history: {
        processDiagram: 'Diagrama',
        history: 'Historial',
        historyHint:
          'Selecciona un paso para ver el flujo de trabajo tal como estaba entonces.',
        step: 'Paso',
        transition: 'Transición',
        from: 'Desde',
        to: 'Hasta',
        actor: 'Por',
        time: 'Hora',
        noHistory: 'Aún no hay transiciones.',
        effects: 'Acciones posteriores',
        effect: 'Acción',
        state: 'Estado',
        attempts: 'Intentos',
        error: 'Error',
        executionParameters: 'Parámetros registrados',
        snapshotHint:
          'Los valores que se usaron al ejecutarse cada transición.',
        showStep: 'Mostrar el paso {{step}}',
        system: 'Sistema',
        unknownUser: 'Usuario desconocido',
      },
    },
    params: {
      reopenWithinDays:
        'Días tras finalizar un ticket durante los que se puede reabrir',
      unit: 'días',
      invalid: 'Introduce un número entero de 1 a 90',
      effective: 'Se aplica de inmediato a todos los tickets terminados.',
      groups: {
        waitingCustomer: 'Esperando al cliente',
        reopening: 'Reapertura',
        approvers: 'Aprobadores',
      },
      enabled: 'Activado',
      approversDescription:
        'Indica personas o roles para cada concepto: si hay una persona, decide ella; si hay varias, el solicitante elige una; si no hay ninguna, el solicitante elige a cualquiera. Los cambios se aplican a las aprobaciones creadas después.',
      approversPlaceholder: 'Elige personas o roles',
      approversNone: 'Sin fijar: elige el solicitante',
      optionGroups: { role: 'Roles', user: 'Personas' },
      remindAfterDays: 'Avisar al responsable tras',
      closeAfterDays: 'Cerrar tras',
      closeAfterRemind: 'El día de cierre debe ser posterior al aviso.',
      daysRange: 'Introduce un número entero de {{min}} a {{max}}',
      waitingTiming:
        'Días naturales desde que el ticket empieza a esperar al cliente; un cambio de estado los reinicia.',
      invalidValues:
        'Estos valores no se aceptan. Revísalos e inténtalo de nuevo.',
      savedGroup: 'Parámetros de «{{group}}» guardados',
      conflict:
        'Alguien acaba de cambiar estos parámetros. Tus cambios se conservan; carga los valores más recientes y guarda.',
      unknown: 'No se pudo confirmar que se guardaran los parámetros.',
      resave: 'Volver a guardar',
      checkCurrent: 'Ver los valores actuales',
      sameAsSaved: 'Guardado.',
      notSavedYet: 'Aún no se ha guardado; puedes volver a guardar.',
      forbidden:
        'No tienes permiso para cambiar los parámetros de los flujos de trabajo.',
      readOnlyHint:
        'Puedes ver los parámetros; para cambiarlos hace falta un administrador.',
      configureLabel: 'Configurar {{label}}',
      nodeLinks: {
        waitingCustomer: 'Esperando al cliente',
      },
      rulesLink: 'Reglas de asignación',
      saved: 'Parámetros del flujo de trabajo guardados',
      changed:
        'Alguien acaba de cambiar los parámetros; lo que has escrito se conserva.',
      loadLatest: 'Cargar lo más reciente',
      saveFailed: 'No se pudo guardar. Inténtalo más tarde.',
    },
  },
  notificationKinds: {
    contributor: 'NocoSupport',
    businessRule:
      'Se registra con el cambio que lo provoca y se envía al guardarlo; si el envío falla, la tarea de recordatorios de soporte lo reintenta cada cinco minutos.',
    languagePolicy:
      'Se redacta en el idioma predeterminado de la aplicación en el momento del evento.',
    variables: {
      title: 'El título de la notificación',
      body: 'El texto de la notificación',
    },
    categories: {
      tickets: 'Tickets',
      tasks: 'Tareas',
      approvals: 'Aprobaciones',
      agents: 'Agentes',
      sources: 'Canales y documentos',
    },
    name: {
      ticketAssigned: 'Ticket asignado a ti',
      ticketCustomerMessage: 'Nuevo mensaje del cliente',
      ticketCustomerSilent: 'El cliente no ha respondido',
      ticketSlaWarning: 'SLA a punto de vencer',
      ticketSlaBreached: 'SLA vencido',
      ticketTaskCompleted: 'Tarea completada en tu ticket',
      ticketReplyUndelivered: 'Respuesta no entregada',
      taskAssigned: 'Tarea asignada a ti',
      taskMentioned: 'Mención en una tarea',
      taskSyncFailed: 'La tarea perdió su incidencia',
      approvalRequested: 'Aprobación pendiente de ti',
      approvalDecided: 'Aprobación decidida',
      approvalCommented: 'Comentario en una aprobación',
      agentRunFailed: 'El agente no pudo trabajar',
      agentHandoff: 'El agente traspasa el ticket',
      knowledgeSyncFailed: 'Falló la sincronización de documentos',
      channelGroupUnbound: 'Grupo pendiente de vincular',
    },
    trigger: {
      ticketAssigned:
        'Cuando otra persona o una regla de asignación te hace responsable de un ticket',
      ticketCustomerMessage:
        'Cuando un cliente escribe en un ticket del que eres responsable o en el que participas',
      ticketCustomerSilent:
        'Cuando un ticket del que eres responsable lleva días esperando al cliente',
      ticketSlaWarning:
        'Cuando un ticket del que eres responsable está cerca de un objetivo del SLA',
      ticketSlaBreached:
        'Cuando un ticket del que eres responsable incumple un objetivo del SLA',
      ticketTaskCompleted:
        'Cuando alguien completa una tarea en un ticket del que eres responsable',
      ticketReplyUndelivered:
        'Cuando una respuesta en un ticket del que eres responsable no se pudo enviar a su grupo o número',
      taskAssigned: 'Cuando otra persona te hace responsable de una tarea',
      taskMentioned:
        'Cuando alguien te menciona con @ en un comentario de una tarea',
      taskSyncFailed:
        'Cuando una tarea de la que eres responsable ya no puede leer su incidencia o pull request de GitHub',
      approvalRequested: 'Cuando alguien envía una aprobación que decides tú',
      approvalDecided:
        'Cuando se aprueba o rechaza una aprobación que enviaste',
      approvalCommented:
        'Cuando alguien comenta en una aprobación que enviaste o que decides',
      agentRunFailed:
        'Cuando el agente no pudo trabajar en un ticket del que eres responsable o no puede llamar a su modelo',
      agentHandoff:
        'Cuando el agente cree que una persona debería encargarse de un ticket del que eres responsable',
      knowledgeSyncFailed:
        'Cuando una fuente de documentos externa que guardaste por última vez no se pudo sincronizar en absoluto',
      channelGroupUnbound:
        'Cuando un grupo de un canal que gestionas está pendiente de vincularse a una empresa',
    },
    recipients: {
      ticketAssigned: 'El nuevo responsable del ticket',
      ticketCustomerMessage: 'El responsable y los participantes del ticket',
      ticketCustomerSilent: 'El responsable del ticket',
      ticketSlaWarning: 'El responsable del ticket',
      ticketSlaBreached: 'El responsable del ticket',
      ticketTaskCompleted: 'El responsable del ticket',
      ticketReplyUndelivered: 'El responsable del ticket',
      taskAssigned: 'El nuevo responsable de la tarea',
      taskMentioned: 'El compañero mencionado',
      taskSyncFailed: 'El responsable de la tarea',
      approvalRequested: 'Los aprobadores',
      approvalDecided: 'Quien envió la aprobación',
      approvalCommented:
        'El solicitante y los aprobadores de la aprobación, salvo quien comentó',
      agentRunFailed: 'El responsable del ticket',
      agentHandoff: 'El responsable del ticket',
      knowledgeSyncFailed: 'Quien guardó la fuente por última vez',
      channelGroupUnbound: 'Los gestores del canal',
    },
  },
  supportInbox: {
    withFiles_one: ' (con {{count}} archivo)',
    withFiles_other: ' (con {{count}} archivos)',
    filesOnly_one: 'envió {{count}} archivo',
    filesOnly_other: 'envió {{count}} archivos',
    settingsLink: 'Configuración de notificaciones',
    header: {
      unread_one: 'Bandeja de entrada, {{count}} sin leer',
      unread_other: 'Bandeja de entrada, {{count}} sin leer',
    },
    approval: { open: 'Abrir aprobación' },
    objects: { task: 'Tarea' },
    body: {
      recent: 'Actividad reciente',
      customerMessage: 'Mensaje del cliente',
      said: '{{actor}}: {{text}}',
      gone: {
        ticket: 'Este ticket se ha eliminado.',
        task: 'Esta tarea se ha eliminado.',
        approval: 'Esta aprobación se ha eliminado.',
        service: 'Este servicio se ha quitado de la empresa.',
      },
      forbidden: {
        ticket: 'Ya no puedes ver este ticket.',
        task: 'Ya no puedes ver esta tarea.',
        approval: 'Ya no puedes ver esta aprobación.',
        company: 'Ya no puedes ver esta empresa.',
      },
    },
    channelGroup: { channel: 'Canal', group: 'Grupo' },
    open: {
      ticket: 'Abrir ticket',
      task: 'Abrir tarea',
      company: 'Abrir empresa',
      sources: 'Abrir documentos externos',
      channel: 'Vincularlo',
    },
    when: {
      today: 'hoy a las {{time}}',
      tomorrow: 'mañana a las {{time}}',
      date: 'el {{date}} a las {{time}}',
      todayDate: 'hoy',
      tomorrowDate: 'mañana',
      day: 'el {{date}}',
    },
    types: {
      channelGroupUnbound: {
        label: 'Grupo pendiente de empresa',
        sentence:
          'Alguien mencionó al bot allí. Cuando esté vinculado, sus mensajes se convertirán en tickets.',
      },
      knowledgeSyncFailed: {
        label: 'Documentos externos sin sincronizar',
        sentence:
          'No se pudo leer nada de esta fuente; sus artículos se quedan como estaban. Revísala en la página Documentos externos.',
      },
      taskSyncFailed: {
        label: 'La tarea perdió su incidencia o pull request de GitHub',
        sentence:
          'GitHub ya no muestra la incidencia o el pull request de esta tarea. Revísalo o deja de seguirlo.',
      },
      customerSpike: {
        label: 'Se dispararon los tickets de un cliente',
        sentence:
          '{{tickets}} tickets esta semana; una semana normal tiene unos {{usual}}.',
        thisWeek: 'Esta semana',
        usual: 'Una semana normal',
      },
      agentHandoff: {
        label: 'El agente traspasa el ticket',
        sentence: 'Motivo: {{reason}}. Encárgate de este ticket.',
      },
      agentRunFailed: {
        label: 'Falló la ejecución del agente',
        sentence:
          'El agente no pudo analizar este ticket. Su gestión no se ve afectada.',
        installation:
          'El agente no puede llamar a su modelo. Revisa los servicios de modelos. No se te volverá a avisar hoy.',
      },
      ticketReplyUndelivered: {
        label: 'Respuesta no entregada al cliente',
        sentence:
          'Tu respuesta no llegó al cliente. Vuelve a enviarla desde el ticket.',
      },
      ticketAssigned: {
        label: 'Ticket asignado a mí',
        byActor: '{{actor}} te lo ha asignado',
        byRule: 'Asignado a ti por una regla',
        byRuleNamed: 'Asignado a ti por la regla «{{rule}}»',
      },
      taskAssigned: {
        label: 'Tarea asignada a mí',
        byActor: '{{actor}} te la ha asignado',
      },
      taskMentioned: {
        label: 'Mención en una tarea',
        byActor: '{{actor}} te ha mencionado en un comentario',
      },
      ticketCustomerMessage: {
        label: 'Nuevo mensaje',
        detailLabel: 'Nuevo mensaje en tu ticket',
        sentence: '{{customer}}: {{excerpt}}',
        recorded: '{{customer}}: {{excerpt}} (registrado por {{recorder}})',
        anonymous: 'Cliente: {{excerpt}}',
      },
      ticketCustomerSilent: {
        label: 'El cliente no ha respondido',
        sentence: 'Esperando al cliente desde hace {{days}} días',
        sentenceClosing:
          'Esperando al cliente desde hace {{days}} días; se cierra {{when}}',
      },
      ticketTaskCompleted: {
        label: 'Tarea completada',
        sentence: '{{actor}} ha completado la tarea «{{task}}»',
        sentenceResumed:
          '{{actor}} ha completado la tarea «{{task}}»; el ticket vuelve a estar en curso',
      },
      ticketSlaWarning: {
        label: 'Ticket a punto de vencer',
        sentence: '{{timer}} vence {{when}}',
      },
      ticketSlaBreached: {
        label: 'Ticket vencido',
        sentence: '{{timer}} está vencida desde {{when}}',
      },
      taskDueSoon: {
        label: 'Tarea a punto de vencer',
        sentence: 'Vence {{when}}',
      },
      serviceExpiring: {
        label: 'Servicio a punto de terminar',
        sentence: 'Termina el {{date}}',
      },
      approvalCommented: {
        label: 'Comentario en una aprobación',
        byActor: '{{actor}}: {{comment}}',
      },
      approvalRequested: {
        label: 'Aprobación pendiente de mí',
        byActor: '{{actor}} la ha enviado para que decidas',
      },
      approvalDecided: {
        label: 'Aprobación decidida',
        approved: 'Aprobada por {{approver}}',
        rejected: 'Rechazada por {{approver}}: {{reason}}',
        rejectedNoReason: 'Rechazada por {{approver}}',
      },
    },
  },
  attachments: {
    editor: {
      toolbar: 'Formato',
      mentionList: 'Compañeros a los que mencionar',
      loadFailed: 'No se ha podido cargar el editor.',
      loadAgain: 'Reintentar',
      uploading: 'Subiendo…',
      bold: 'Negrita',
      italic: 'Cursiva',
      strike: 'Tachado',
      code: 'Código',
      bulletList: 'Lista con viñetas',
      orderedList: 'Lista numerada',
      quote: 'Cita',
      heading: {
        menu: 'Estilo de texto',
        paragraph: 'Texto',
        h1: 'Título 1',
        h2: 'Título 2',
        h3: 'Título 3',
      },
      insertFile: 'Insertar aquí una imagen o un archivo',
      fullscreen: 'Pantalla completa',
      exitFullscreen: 'Salir de pantalla completa',
      emoji: 'Emoji',
      link: 'Enlace',
      linkAddress: 'Dirección del enlace',
      linkInvalid: 'Introduce una dirección web o de correo electrónico.',
      linkApply: 'Aplicar',
      unlink: 'Quitar enlace',
      emojiSearch: 'Buscar emoji',
      emojiEmpty: 'No se ha encontrado ningún emoji',
      emojiGroups: {
        recent: 'Recientes',
        common: 'Frecuentes',
        smileys: 'Caras',
        people: 'Personas',
        animals: 'Animales y naturaleza',
        food: 'Comida y bebida',
        travel: 'Viajes y lugares',
        activities: 'Actividades',
        objects: 'Objetos',
        symbols: 'Símbolos',
        flags: 'Banderas',
      },
    },
    add: 'Adjuntar archivos',
    labels: {
      title: 'Adjuntos',
      images: 'Imágenes',
      files: 'Archivos',
      pending: 'Archivos por enviar',
      upload: 'Subir',
      uploading: 'Subiendo «{name}»…',
      preview: 'Vista previa de «{name}»',
      download: 'Descargar «{name}»',
      remove: 'Quitar «{name}»',
      retry: 'Volver a subir «{name}»',
      previous: 'Archivo anterior',
      next: 'Archivo siguiente',
      cancel: 'Cancelar',
    },
    visibleNow: {
      customer: 'El cliente podrá ver estos archivos',
      internal: 'Estos archivos son solo internos',
    },
    policyCompany:
      'Hasta {{size}} cada uno; arrástralos o haz clic en esta zona y pega',
    uploaded: '«{{name}}» subido',
    uploadFailed: '«{{name}}» no se ha subido',
    reason: {
      tooLarge: 'Supera {{size}}',
      tooLargeUnknown: 'Demasiado grande',
      blocked: 'Este tipo de archivo no está permitido',
      unreadable: 'No se puede leer este archivo',
      failed: 'Falló la subida',
      forbidden: 'No puedes subir archivos aquí',
      notAttachable: 'Ya no está disponible; quítalo y vuelve a adjuntarlo',
      notAdded: 'No se ha añadido a la empresa',
      tooMany: 'Más de {{max}} archivos a la vez; añade el resto por separado',
    },
    notAdded: '«{{name}}» no se ha adjuntado: {{reason}}.',
    notAddedMore_one: 'No se ha adjuntado {{count}} archivo más.',
    notAddedMore_other: 'No se han adjuntado {{count}} archivos más.',
    tooMany_one: 'Hasta {{max}} archivos; no se ha adjuntado {{count}} más.',
    tooMany_other: 'Hasta {{max}} archivos; no se han adjuntado {{count}} más.',
    tooManyOnSend: 'Hasta {{max}} archivos',
    waiting_one: 'Esperando a que se suba {{count}} archivo',
    waiting_other: 'Esperando a que se suban {{count}} archivos',
    fixFailed:
      'Un archivo no se ha subido: reinténtalo o quítalo antes de enviar',
    expiredDropped_one: '{{count}} adjunto había caducado y se ha quitado.',
    expiredDropped_other:
      '{{count}} adjuntos habían caducado y se han quitado.',
    contentOrFiles: 'Escribe algo o adjunta un archivo',
    downloadDenied: 'No puedes descargar «{{name}}»',
    downloadGone: '«{{name}}» ya no existe',
    downloadFailed: '«{{name}}» no se ha descargado. Inténtalo de nuevo.',
    company: {
      emptyTitle: 'Aún no hay adjuntos',
      emptyEditor:
        'Sube contratos y otros documentos; los verá todo el que pueda ver esta empresa.',
      emptyReader:
        'Los compañeros que pueden editar esta empresa pueden subir adjuntos.',
      added_one: '{{count}} adjunto añadido',
      added_other: '{{count}} adjuntos añadidos',
      removeTitle: '¿Quitar el adjunto «{name}»?',
      removeDescription:
        'Quienes pueden ver esta empresa dejarán de verlo. No se puede deshacer.',
      removeConfirm: 'Quitar',
      removing: 'Quitando…',
      removed: 'Adjunto «{{name}}» quitado',
      gone: 'El adjunto ya no existe',
      removeFailed: 'No se ha quitado. Inténtalo de nuevo.',
      removeUnknown: 'No se pudo confirmar que se quitara; se ha actualizado',
      forbidden: 'No puedes cambiar los adjuntos de esta empresa',
    },
  },
  workflowPresets: {
    on: 'Activado',
    off: 'Desactivado',
    assignment: {
      title: 'Asignación automática',
      description:
        'Asignar los tickets nuevos sin responsable según las reglas de asignación.',
      offConfirm:
        'Los tickets nuevos dejarán de asignarse automáticamente. Los tickets ya asignados no se ven afectados.',
    },
    waiting: {
      title: 'Esperando al cliente',
      description:
        'Cuando un ticket espera demasiado al cliente, se avisa a su responsable y después se cierra. Los cambios se aplican a los tickets creados después.',
    },
    portalImpact: {
      title: 'Prioridad según el impacto',
      description:
        'Un ticket que un cliente envía desde el portal, o que se crea mediante la API con un impacto, empieza con la prioridad fijada aquí. El equipo de soporte puede cambiarla después.',
      changed:
        'Alguien acaba de cambiar esta configuración. Se muestra la más reciente; vuelve a elegir.',
      failed: 'No se pudo guardar. Inténtalo de nuevo en un momento.',
    },
    reopen: {
      title: 'Plazo de reapertura',
      description:
        'Un ticket terminado se puede reabrir dentro del plazo; después, hay que abrir un nuevo ticket. Los cambios se aplican a los tickets creados después.',
    },
    offTitle: '¿Desactivar «{{preset}}»?',
    offButton: 'Desactivar',
    turnedOn: '«{{preset}}» activado',
    turnedOff: '«{{preset}}» desactivado',
    changedElsewhere:
      'Otra persona acaba de cambiar «{{preset}}». Se muestra la configuración más reciente.',
    unknown: 'No se pudo confirmar que «{{preset}}» se cambiara.',
    invalid: 'No se pudo guardar «{{preset}}». Actualiza e inténtalo de nuevo.',
    forbidden: 'No tienes permiso para cambiar los ajustes predefinidos.',
  },
  channelNotifications: {
    title: 'Avisos de tickets',
    description:
      'Publica los tickets nuevos, con el SLA incumplido y sin asignar en los canales de chat de tu equipo.',
    add: 'Añadir',
    newTitle: 'Añadir una regla de aviso',
    editTitle: 'Editar regla de aviso',
    readOnly: 'Puedes ver estas reglas, pero no cambiarlas.',
    events: {
      ticketCreated: 'Nuevo ticket',
      ticketSlaBreached: 'SLA incumplido',
      ticketUnassigned: 'Sin asignar',
    },
    eventWithDelay: '{{event}} ({{minutes}} min)',
    platforms: {
      discord: 'Bot de Discord',
      feishu: 'Bot de Feishu',
      slack: 'Bot de Slack',
    },
    columns: {
      event: 'Evento',
      connection: 'Conexión',
      channel: 'Publica en',
      enabled: 'Activada',
    },
    connectionGone: 'Conexión eliminada',
    rowActions: 'Acciones de {{name}}',
    enableRule: 'Publicar en {{name}}',
    state: { on: 'Activada', off: 'Desactivada' },
    enabledToast: 'Las notificaciones vuelven a publicarse en {{name}}',
    disabledToast: 'Las notificaciones ya no se publican en {{name}}',
    disable: {
      title: '¿Dejar de publicar en {{name}}?',
      description: 'No se publicará nada allí hasta que vuelvas a activarla.',
      confirm: 'Desactivar',
    },
    forbidden: 'No puedes cambiar las reglas de aviso de tickets.',
    gone: 'Esta regla ya se había eliminado.',
    test: {
      action: 'Enviar prueba',
      sending: 'Enviando una prueba a {{name}}…',
      accepted: 'Prueba enviada a {{name}}',
      failed: 'La prueba no llegó a {{name}}',
      pending:
        'La prueba aún va de camino a {{name}}. Compruébalo allí en un momento.',
      unknown: 'No se sabe si la prueba llegó a {{name}}. Compruébalo allí.',
    },
    delete: {
      title: '¿Eliminar la notificación a {{name}}?',
      description:
        'No se publicará nada más allí. Lo que ya se publicó se conserva.',
      done: 'Las notificaciones ya no se publican en {{name}}',
    },
    empty: {
      title: 'Aún no hay reglas de aviso',
      description:
        'Añade una para publicar los tickets nuevos, con el SLA incumplido y sin asignar en los canales de chat de tu equipo.',
      readOnly: 'Nadie ha añadido todavía una regla de aviso.',
    },
    form: {
      event: 'Evento',
      connection: 'Conexión',
      chooseConnection: 'Elige una conexión',
      connectionRequired: 'Elige una conexión.',
      channel: 'Canal',
      chooseChannel: 'Elige un canal',
      channelRequired: 'Elige un canal.',
      loadingChannels: 'Cargando canales…',
      noChannels:
        'El bot no puede publicar en ningún canal. Invítalo a un servidor y dale permiso para enviar mensajes e insertar enlaces.',
      group: 'Grupo',
      chooseGroup: 'Elige un grupo',
      groupRequired: 'Elige un grupo.',
      loadingGroups: 'Cargando grupos…',
      noGroups:
        'El bot aún no está en ningún grupo. Añádelo en la configuración del grupo de Feishu, en Bots.',
      groupPrivateHint:
        'Usa un grupo solo de tu equipo: los clientes que estén en él también verían estos avisos.',
      privateHint:
        'Usa un canal que solo vea tu equipo: los clientes que estén en él también verían estos avisos.',
      noConnections:
        'Todavía ninguna conexión puede publicar notificaciones. Conecta un bot de Discord, Feishu o Slack y activa sus notificaciones.',
      openConnections: 'Abrir conexiones',
      exists: 'Este evento ya se publica allí.',
      created: 'Las notificaciones se publicarán en {{name}}',
      saved: 'Se ha guardado la notificación a {{name}}',
      delay: 'Minutos tras la creación sin responsable',
      minutes: 'minutos',
      delayInvalid: 'Introduce un número entero entre 5 y 1440.',
    },
    channelErrors: {
      NOTIFICATIONS_OFF:
        'Esta conexión tiene las notificaciones desactivadas. Actívalas en su configuración.',
      BOT_TOKEN_MISSING:
        'Esta conexión no tiene token de bot. Introduce uno en su configuración.',
      DISCORD_UNAVAILABLE:
        'Discord ha rechazado la solicitud o no se ha podido contactar. Inténtalo más tarde.',
      FEISHU_UNAVAILABLE:
        'Feishu ha rechazado la solicitud o no se ha podido contactar. Inténtalo más tarde.',
      CONNECTION_NOT_FOUND: 'Esta conexión ya no existe.',
      failed: 'No se pudo cargar la lista.',
      forbidden: 'No puedes ver dónde puede publicar esta conexión.',
    },
  },
  assignmentRules: {
    unknownPerson: 'Usuario eliminado',
    title: 'Reglas de asignación',
    description:
      'Los tickets creados sin responsable se asignan según estas reglas.',
    explain: {
      order:
        'Las reglas activadas se comprueban en orden; decide la primera que coincide.',
      fallback:
        'Las personas que elige una regla deben ser compañeros activos; las demás se omiten y, si no queda nadie, el ticket se queda sin asignar.',
      scope:
        'Solo se aplica a los tickets creados sin responsable, incluidos los del portal del cliente.',
    },
    featureTitle: 'Asignación automática',
    featureOff:
      'La asignación automática está desactivada; las reglas no se aplican.',
    new: 'Nueva regla',
    newTitle: 'Nueva regla de asignación',
    editTitle: 'Editar la regla de asignación «{{name}}»',
    editBreadcrumb: 'Editar regla de asignación',
    columns: {
      order: 'Orden',
      name: 'Nombre',
      conditions: 'Condiciones',
      assignTo: 'Asignar a',
      enabled: 'Activada',
    },
    state: { on: 'Activada', off: 'Desactivada' },
    enableRule: 'Activar «{{name}}»',
    any: 'Cualquier ticket',
    cond: {
      service: 'Servicio: {{names}}',
      tags: 'Etiquetas: {{names}}',
      source: 'Canal: {{names}}',
      priority: 'Prioridad: {{names}}',
      window: '{{days}} {{from}}–{{to}} ({{zone}})',
    },
    source: {
      api: 'API',
      email: 'Correo electrónico',
      feishu: 'Lark / Feishu',
      slack: 'Slack',
      whatsapp: 'WhatsApp',
      discord: 'Discord',
      teams: 'Microsoft Teams',
      wechat: 'WeChat',
      form: 'Formulario web',
      manual: 'Introducido por el equipo de soporte',
      portal: 'Portal del cliente',
    },
    strategy: {
      fixed: 'Fija: {{name}}',
      roundRobin: 'Por turnos: {{names}}',
      leastLoad: 'Menor carga de trabajo: {{names}}',
    },
    strategyLabel: {
      fixed: 'Una persona',
      roundRobin: 'Por turnos dentro de un grupo',
      leastLoad: 'Quien tenga menos tickets abiertos (pendientes y en pausa)',
    },
    disabledPerson: ' (desactivado)',
    rowActions: 'Acciones de «{{name}}»',
    form: {
      basics: 'Datos básicos',
      name: 'Nombre',
      namePlaceholder: 'p. ej., Tickets urgentes en horario diurno',
      nameRequired: 'Introduce un nombre',
      nameTaken: 'Ya existe una regla con este nombre',
      enabled: 'Activada',
      conditions: 'Condiciones',
      conditionsHint:
        'Déjalas todas vacías para que coincida cualquier ticket.',
      service: 'Servicio',
      anyService: 'Cualquier servicio',
      searchService: 'Buscar servicios',
      tags: 'Etiquetas',
      anyTag: 'Cualquier etiqueta',
      searchTag: 'Buscar etiquetas',
      tagsHint: 'El ticket tiene alguna de estas etiquetas',
      noOption: 'Ninguna opción coincide',
      disabledOption: '{{name}} (desactivado)',
      optionsFailed: 'No se cargaron las opciones. Inténtalo más tarde.',
      optionsChanged:
        'Un servicio o una etiqueta elegidos ya no están disponibles. Vuelve a elegir.',
      source: 'Canal',
      priority: 'Prioridad',
      window: 'Solo en estos horarios',
      weekdays: 'Días',
      from: 'Desde',
      to: 'Hasta',
      timezone: 'Zona horaria',
      timezoneSearch: 'Buscar zonas horarias',
      timezoneNone: 'Ninguna zona horaria coincide',
      windowHint:
        'Un «Hasta» anterior a «Desde» pasa de medianoche, p. ej., 22:00–08:00.',
      assignTo: 'Asignar a',
      method: 'Método',
      people: 'Personas',
      person: 'Persona',
      addPerson: 'Añadir una persona',
      remove: 'Quitar a {{name}}',
      peopleRequired: 'Elige personas',
      peopleInvalid:
        'Alguna de las personas elegidas no es un compañero activo. Vuelve a elegir.',
      tooMany: 'Como máximo 20 personas',
      weekdayRequired: 'Elige al menos un día',
      timeRequired: 'Elige una hora',
      sameTime: 'El inicio y el fin no pueden ser iguales',
      keptFirst: 'Se ha conservado la primera persona: {{name}}',
      disabledPersonHint: 'Desactivado; se omitirá',
    },
    create: 'Crear',
    creating: 'Creando…',
    moveUp: 'Subir',
    moveDown: 'Bajar',
    moveFirst: 'Mover al principio',
    disable: {
      title: '¿Desactivar la regla de asignación «{{name}}»?',
      description:
        'Los nuevos tickets que coincidan con ella pasarán a las reglas siguientes.',
      confirm: 'Desactivar',
    },
    delete: {
      title: '¿Eliminar la regla de asignación «{{name}}»?',
      description:
        'No se puede deshacer. Los tickets ya asignados no se ven afectados.',
      done: 'Se ha eliminado la regla de asignación «{{name}}»',
    },
    created: 'Se ha creado la regla de asignación «{{name}}»',
    saved: 'Se ha guardado la regla de asignación «{{name}}»',
    enabledToast: 'Se ha activado la regla de asignación «{{name}}»',
    disabledToast: 'Se ha desactivado la regla de asignación «{{name}}»',
    moved: 'Se ha movido «{{name}}»',
    reorderChanged:
      'Otra persona acaba de cambiar el orden. Se muestra el más reciente.',
    reorderUnknown:
      'No se pudo confirmar que el orden se guardara. Se muestra el orden actual.',
    changed: 'Alguien acaba de cambiar esta regla. Tus cambios se conservan.',
    rowChanged: 'Alguien acaba de cambiar esta regla; se ha actualizado.',
    rowUnknown:
      'No se pudo confirmar que «{{name}}» se cambiara. Se muestra su estado actual.',
    gone: 'Esta regla se ha eliminado.',
    backToList: 'Volver a las reglas de asignación',
    forbidden: 'No tienes permiso para cambiar las reglas de asignación.',
    empty: {
      title: 'No hay reglas de asignación',
      description:
        'Cuando añadas una regla, los nuevos tickets se asignarán según ella.',
      readOnly: 'Pide a un administrador que añada reglas de asignación.',
    },
    readOnly:
      'Puedes ver las reglas; para cambiarlas hace falta un administrador.',
  },
  globalSearch: {
    label: 'Buscar en todo',
    nav: 'Buscar',
    placeholder: 'Buscar tickets, tareas, aprobaciones, empresas y contactos…',
    hint: 'Busca tickets, tareas, aprobaciones, empresas y contactos por número, título o nombre.',
    searching: 'Buscando…',
    noResults: 'Nada coincide con «{{q}}»',
    showAll: 'Ver todo en {{list}}',
    groups: {
      tickets: 'Tickets',
      tasks: 'Tareas',
      approvals: 'Aprobaciones',
      companies: 'Empresas',
      contacts: 'Contactos',
    },
  },
  overrides: {
    '@nocobase/app-plugin-connections': {
      page: {
        description:
          'Todo lo que une el sistema de soporte con otros, agrupado según su finalidad.',
      },
    },
  },
};

export default esES;
