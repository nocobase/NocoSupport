import type { SystemResource } from '../system/en-US.js';

/**
 * The template's copy (`../system/en-US.ts`: the shell, the sign-in pages, shared components, the Settings pages and the
 * Database Explorer) in es-ES. The template does not ship this language, so this file is the application's own and a
 * template upgrade leaves it alone; one that adds keys to the English fails the type check here until they are
 * translated. Taken from NocoCRM's translation of the same template copy.
 */
const system: SystemResource = {
  databaseExplorer: {
    title: 'Explorador de base de datos',
    description:
      'Consulta en modo de solo lectura las conexiones de base de datos, la estructura de las tablas, los índices y las restricciones.',
    connection: 'Conexión',
    chooseConnection: 'Elige una conexión',
    defaultConnection: 'Predeterminada',
    schemaManagement: {
      managed: 'Gestionado por la aplicación',
      external: 'Gestionado externamente',
    },
    tables: 'Tablas',
    tablesIn: 'Tablas en {{connection}}',
    searchTables: 'Buscar por nombre o título de tabla',
    clearSearch: 'Borrar búsqueda',
    tableCount_one: '{{count}} tabla',
    tableCount_other: '{{count}} tablas',
    tablesMatched_one: '{{count}} tabla coincidente de {{total}}',
    tablesMatched_other: '{{count}} tablas coincidentes de {{total}}',
    loadingTables_one: 'Cargando tablas… {{count}} leídas hasta ahora',
    loadingTables_other: 'Cargando tablas… {{count}} leídas hasta ahora',
    truncated_one:
      'Solo se muestra la primera tabla ({{count}}); la búsqueda solo incluye esa tabla.',
    truncated_other:
      'Solo se muestran las primeras {{count}} tablas; la búsqueda solo incluye estas tablas.',
    partial_one:
      'La carga se detuvo tras {{count}} tabla; la búsqueda solo incluye esa tabla.',
    partial_other:
      'La carga se detuvo tras {{count}} tablas; la búsqueda solo incluye estas tablas.',
    selectedHidden: 'La tabla abierta «{{table}}» no coincide con la búsqueda.',
    kind: {
      table: 'Tabla',
      view: 'Vista',
      materializedView: 'Vista materializada',
    },
    kindLabel: 'Tipo',
    collectionName: 'Nombre',
    tableName: 'Tabla',
    schema: 'Esquema',
    fields: 'Campos',
    fieldsOf: 'Campos de {{table}}',
    searchFields: 'Buscar por nombre, título, descripción o tipo de campo',
    fieldCount_one: '{{count}} campo',
    fieldCount_other: '{{count}} campos',
    fieldsMatched_one: '{{count}} campo coincidente de {{total}}',
    fieldsMatched_other: '{{count}} campos coincidentes de {{total}}',
    column: {
      field: 'Campo',
      type: 'Tipo y atributos',
      nullable: 'Admite nulos',
      references: 'Referencia a',
    },
    primaryKey: 'Clave primaria',
    yes: 'Sí',
    no: 'No',
    notReported: 'No informado',
    notApplicable: 'No aplicable',
    relationNullable: 'Relación, no columna',
    nullableTag: {
      yes: 'Admite nulos',
      no: 'No nulo',
      unknown: 'Nulabilidad no informada',
    },
    none: 'Ninguno',
    warnings_one: '{{count}} nota de inspección',
    warnings_other: '{{count}} notas de inspección',
    warningDescription: 'Algunos detalles pueden estar incompletos.',
    backToTables: 'Todas las tablas',
    selectTable: 'Selecciona una tabla para ver sus campos.',
    loading: 'Cargando',
    signIn: 'Iniciar sesión',
    retry: 'Reintentar',
    notice: {
      unauthenticated: 'La sesión ha caducado',
      forbidden: 'No tienes permiso para explorar bases de datos',
      connectionNotFound: 'Esta conexión no existe',
      tableNotFound: 'Esta tabla no existe en la conexión',
      unavailable: 'La base de datos no está disponible en este momento',
      failed: 'No se pudo cargar la información de la base de datos',
      noConnections: 'No hay conexiones de base de datos configuradas',
      noTables: 'Esta conexión no tiene tablas',
      noFields: 'Esta tabla no tiene campos',
      unresolvable:
        'La definición guardada de esta tabla no coincide con la base de datos, por lo que no se puede mostrar. Pide a un administrador que las concilie.',
      nameConflict:
        'El nombre de una tabla no cumple las reglas de nomenclatura de la conexión, o dos tablas obtienen el mismo nombre con ellas, por lo que no se pueden listar las tablas. Cambia el nombre de la tabla o ajusta la configuración de nombres de la conexión.',
      tableNameConflict:
        'El nombre de esta tabla no cumple las reglas de nomenclatura de la conexión u obtiene el mismo nombre que otra tabla, por lo que no se pueden mostrar sus detalles. Cambia el nombre de la tabla o ajusta la configuración de nombres de la conexión.',
      readDenied:
        'La cuenta de base de datos no tiene permiso para leer este esquema',
      invalidRequest: 'La base de datos rechazó esta solicitud',
      timeout: 'La base de datos no respondió a tiempo',
    },
    hint: {
      noConnections:
        'Añada una en database.connections de config.yml y reinicie la aplicación.',
      noTables:
        'Las tablas aparecerán aquí cuando se creen en esta base de datos.',
      noFields: 'Los campos aparecerán aquí cuando se añadan a esta tabla.',
    },
    refresh: 'Actualizar',
    tableComment: 'Comentario:',
    structureView: 'Vista de estructura',
    view: { logical: 'Definición lógica', physical: 'Estructura física' },
    attribute: {
      default: 'Valor predeterminado {{value}}',
      autoIncrement: 'Autoincremental',
      unique: 'Único',
      length: 'Longitud {{value}}',
      precision: 'Precisión {{value}}',
      values_one: '{{count}} opción',
      values_other: '{{count}} opciones',
    },
    relation: {
      belongsTo: 'Muchos a uno',
      hasOne: 'Uno a uno',
      hasMany: 'Uno a muchos',
      belongsToMany: 'Muchos a muchos',
    },
    indexes: 'Índices',
    constraints: 'Restricciones',
    itemCount_one: '{{count}} elemento',
    itemCount_other: '{{count}} elementos',
    index: { partial: 'Parcial', valid: 'Válido', invalid: 'No válido' },
    sql: {
      viewDefinition: 'Definición de la vista (SQL de solo lectura)',
      copy: 'Copiar SQL',
      copied: 'SQL copiado',
      copyFailed: 'No se pudo copiar el SQL',
      expand: 'Mostrar todo',
      collapse: 'Mostrar menos',
    },
    physical: {
      loading: 'Leyendo la estructura física',
      columns: 'Columnas',
      foreignKeys: 'Claves foráneas',
      indexes: 'Índices',
      constraints: 'Restricciones únicas y de comprobación',
      noDefault: 'Sin valor predeterminado',
    },
    warning: {
      partial: 'Solo se pudo leer una parte de {{aspect}}.',
      incomplete: 'Solo se pudo leer una parte de {{aspect}}.',
      unsupported: 'Esta base de datos no informa de {{aspect}}.',
      jsonDefault:
        'El valor predeterminado de un campo JSON no es un JSON válido; se muestra tal como lo escribió la base de datos.',
    },
    aspect: {
      columns: 'las columnas',
      primaryKey: 'la clave primaria',
      uniqueConstraints: 'las restricciones únicas',
      indexes: 'los índices',
      foreignKeys: 'las claves foráneas',
      checkConstraints: 'las restricciones de comprobación',
      comments: 'los comentarios',
      viewDefinition: 'la definición de la vista',
      unknown: 'la estructura',
    },
  },
  pendingFeedback: {
    working: 'Procesando…',
    longWait: 'Está tardando más de lo habitual. Puedes seguir esperando.',
  },
  taskProgress: {
    queued: 'Esperando para empezar',
    running: 'En curso',
    completed: 'Completado',
    failed: 'Error',
    canceled: 'Cancelado',
    count: '{{processed}} de {{total}}',
    processed: '{{processed}} procesados',
    background: 'Sigue ejecutándose aunque salgas de esta página.',
  },
  listFeedback: {
    loading: 'Cargando',
    forbidden: 'Acceso denegado',
    unauthenticated: 'La sesión ha caducado',
    refreshFailed:
      'No se ha podido actualizar; se muestran los datos anteriores',
    retry: 'Reintentar',
    retrying: 'Reintentando…',
    clear: 'Borrar filtros',
    signIn: 'Iniciar sesión',
  },
  flowDiagram: {
    controls: 'Controles del diagrama',
    fitView: 'Ajustar a la vista',
    fullscreen: 'Pantalla completa',
    exitFullscreen: 'Salir de pantalla completa',
    escapeHint: 'Pulsa Esc para salir',
    leavesTo: 'Lleva a',
    arrivesFrom: 'Viene de',
    otherRoutes: 'Otras rutas',
    minimap: 'Vista general del diagrama',
    configure: 'Configurar',
    overview: 'Vista general del diagrama',
    actualSize: 'Tamaño real',
    states: 'Estados',
    transitions: 'Transiciones',
    configurable: 'Parámetros',
    current: 'Actual',
    visited: 'Recorrido',
    initial: 'Inicial',
    final: 'Final',
    state: 'Estado',
    zoomOut: 'Alejar',
    zoomIn: 'Acercar',
    fit: 'Ajustar a la vista',
    empty: 'No hay estados que mostrar.',
    loading: 'Organizando el diagrama…',
    failed: 'No se puede organizar este diagrama.',
    nodeHelp: 'Pulsa Intro o Espacio para seleccionar un estado.',
    edgeHelp: 'Pulsa Intro o Espacio para seleccionar una transición.',
  },
  settings: {
    listChanged: 'La lista ha cambiado. Inténtalo de nuevo.',
    setup: {
      title: 'Requisitos previos de la función',
      checking: 'Comprobando la configuración actual…',
      checkAgain: 'Volver a comprobar',
      ready: 'Los requisitos comprobados están listos.',
      missing: 'Revisa los elementos de configuración siguientes.',
      manageMembers: 'Gestionar miembros',
      manageMembersFor: 'Gestionar los miembros de {{role}}',
      unavailable: 'No se puede comprobar ahora. Inténtalo de nuevo.',
      signIn:
        'Tu sesión ha caducado. Vuelve a iniciar sesión para comprobar la configuración.',
      forbidden:
        'No tienes acceso para comprobar esta configuración. Contacta con un administrador.',
      invalid:
        'No se ha podido verificar este requisito. Pide a quien mantiene la aplicación que revise su configuración.',
    },
    permissionManagement: 'Gestión de permisos',
    defaultAccess: {
      title: 'Ámbitos de datos predeterminados',
    },
    identityConflict: 'Este correo o nombre de usuario ya está en uso.',
    signInAgain: 'Volver a iniciar sesión',
    title: 'Configuración del sistema',
    back: 'Volver',
    navigation: 'Navegación de la configuración',
    personal: {
      title: 'Configuración personal',
      navigation: 'Navegación de la configuración personal',
      empty: 'Aún no hay configuración personal.',
      appearance: {
        title: 'Preferencias',
        description:
          'Elige el idioma de la interfaz, el modo de color y el tema.',
        pageDescription:
          'Elige tu propio idioma de interfaz, modo de color y tema. Los cambios solo se aplican a tu cuenta.',
        languageSection: 'Idioma',
        language: 'Idioma de la interfaz',
        appearanceSection: 'Modo de color y tema',
        preset: 'Tema',
      },
    },
    home: {
      empty: 'Aún no hay ajustes disponibles para ti.',
    },
    permissionManagementDescription:
      'Define qué puede abrir y hacer cada rol, y qué datos puede ver.',
    users: 'Usuarios',
    roles: 'Roles y permisos',
    newUser: 'Nuevo usuario',
    newRole: 'Nuevo rol',
    editRole: 'Editar rol',
    name: 'Nombre',
    enabled: 'Habilitado',
    disabled: 'Deshabilitado',
    cancel: 'Cancelar',
    saving: 'Guardando…',
    confirm: 'Confirmar',
    discardTitle: '¿Descartar los cambios?',
    discardHint: 'Se perderán los cambios sin guardar.',
    failed: 'No se ha podido completar la solicitud. Inténtalo de nuevo.',
    invalidRequest:
      'Algunos valores no son válidos. Revisa lo introducido o los filtros e inténtalo de nuevo.',
    retry: 'Reintentar',
    loading: 'Cargando',
    denied: 'No tienes acceso. Ponte en contacto con un administrador.',
    missing: 'Este registro no existe o se ha eliminado.',
    conflict:
      'La solicitud entra en conflicto con los datos actuales. Revisa la versión más reciente antes de volver a intentarlo.',
    sessionEnded: 'Tu sesión ha finalizado. Vuelve a iniciar sesión.',
    access: 'Acceso',
    open: 'Abrir la configuración del sistema',
    leave: 'Salir de la configuración del sistema',
    search: 'Buscar en la configuración',
    clearSearch: 'Borrar búsqueda',
    noMatches: 'No hay ajustes coincidentes',
  },
  'auth.passwordResetSuccess':
    'Se ha restablecido tu contraseña. Inicia sesión con la nueva contraseña.',
  'auth.requestNewResetLink': 'Solicitar un nuevo enlace de restablecimiento',
  formFeedback: {
    required: 'Rellena este campo.',
    invalidValue: 'Revisa este valor.',
    field: 'Este valor no se ha aceptado. Revísalo e inténtalo de nuevo.',
    invalid: 'Revisa los campos marcados e inténtalo de nuevo.',
    failed:
      'No se ha podido guardar. Se ha conservado lo que has escrito. Inténtalo de nuevo.',
    network:
      'No se puede conectar. Comprueba tu conexión e inténtalo de nuevo. Se ha conservado lo que has escrito.',
    denied:
      'Con tu acceso actual no puedes enviar este formulario. Se ha conservado lo que has escrito.',
  },
  'deviceApproval.title': 'Autorizar un dispositivo',
  'deviceApproval.description':
    'Una línea de comandos u otro dispositivo ha solicitado iniciar sesión en tu nombre. Apruébalo solo si has iniciado tú mismo el inicio de sesión.',
  'deviceApproval.enterCode': 'Introduce el código que muestra tu dispositivo.',
  'deviceApproval.codeLabel': 'Código',
  'deviceApproval.continue': 'Continuar',
  'deviceApproval.checking': 'Comprobando el código…',
  'deviceApproval.confirm':
    'Comprueba que este código coincide con el que muestra tu dispositivo.',
  'deviceApproval.client': 'Solicitado por {{client}}',
  'deviceApproval.approve': 'Aprobar',
  'deviceApproval.approving': 'Aprobando…',
  'deviceApproval.deny': 'Denegar',
  'deviceApproval.denying': 'Denegando…',
  'deviceApproval.approved':
    'Dispositivo aprobado. Vuelve al terminal para continuar; puedes cerrar esta página.',
  'deviceApproval.denied':
    'Solicitud denegada. El dispositivo no ha iniciado sesión; puedes cerrar esta página.',
  'deviceApproval.expired':
    'Este código ha caducado. Vuelve a iniciar sesión desde tu dispositivo.',
  'deviceApproval.invalid':
    'Este código no es válido. Compáralo con el de tu dispositivo y vuelve a intentarlo.',
  'deviceApproval.notYours': 'Otra cuenta ya está aprobando este código.',
  'deviceApproval.error': 'Se ha producido un error. Vuelve a intentarlo.',
  'deviceApproval.retry': 'Volver a intentarlo',
  'deviceApproval.otherCode': 'Introducir otro código',
  'auth.welcome': 'Te damos la bienvenida',
  'auth.loginDescription':
    'Inicia sesión con tu nombre de usuario o correo electrónico y tu contraseña.',
  'auth.registerTitle': 'Crear una cuenta',
  'auth.registerDescription': 'Crea una cuenta para empezar.',
  'auth.registrationAccepted': 'Solicitud de registro enviada',
  'auth.registrationGuidance':
    'Intenta iniciar sesión con el nombre de usuario y la contraseña que enviaste. Si este correo ya tiene una cuenta, los nuevos datos no se aplicarán. Inicia sesión con tu cuenta original o recupera tu contraseña. Sigue las instrucciones de verificación de la aplicación antes de iniciar sesión.',
  'auth.forgotTitle': 'He olvidado la contraseña',
  'auth.forgotDescription':
    'Introduce tu correo electrónico y, si la cuenta existe, te enviaremos un enlace de restablecimiento.',
  'auth.passwordResetUnavailable':
    'El restablecimiento de contraseña por autoservicio no está activado. Ponte en contacto con un administrador para restablecer tu contraseña.',
  'auth.capabilityLoadFailed':
    'No se ha podido comprobar si el restablecimiento de contraseña está disponible.',
  'auth.retry': 'Reintentar',
  'auth.loading': 'Cargando',
  'auth.resetDescription': 'Elige una nueva contraseña para tu cuenta.',
  'auth.resetTitle': 'Restablecer contraseña',
  'auth.identifier': 'Nombre de usuario o correo electrónico',
  'auth.password': 'Contraseña',
  'auth.signIn': 'Iniciar sesión',
  'auth.signingIn': 'Iniciando sesión…',
  'auth.hidePassword': 'Ocultar contraseña',
  'auth.showPassword': 'Mostrar contraseña',
  'auth.forgotLink': '¿Has olvidado la contraseña?',
  'auth.noAccount': '¿No tienes una cuenta?',
  'auth.signUp': 'Registrarse',
  'auth.createAccount': 'Crear cuenta',
  'auth.creatingAccount': 'Creando cuenta…',
  'auth.name': 'Nombre',
  'auth.username': 'Nombre de usuario',
  'auth.email': 'Correo electrónico',
  'auth.confirmPassword': 'Confirmar contraseña',
  'auth.existingAccount': '¿Ya tienes una cuenta?',
  'auth.passwordMismatch': 'Las contraseñas no coinciden.',
  'auth.resetting': 'Restableciendo…',
  'auth.newPassword': 'Nueva contraseña',
  'auth.confirmNewPassword': 'Confirmar nueva contraseña',
  'auth.invalidResetLink':
    'Este enlace de restablecimiento de contraseña no es válido o ha caducado.',
  'auth.backToSignIn': 'Volver a iniciar sesión',
  'auth.sendResetLink': 'Enviar enlace de restablecimiento',
  'auth.sending': 'Enviando…',
  'auth.resetSent':
    'Si la cuenta existe, se ha enviado un enlace de restablecimiento.',
  'auth.rememberPassword': '¿Recuerdas tu contraseña?',
  'auth.methods': 'Métodos de inicio de sesión',
  'auth.or': 'O continúa con',
  'auth.continueWith': 'Continuar con {provider}',
  'auth.about': 'Acerca de esta aplicación',
  'auth.platform': 'Plataforma de aplicaciones nativa de IA',
  'auth.marketingTitleFirst': 'AI + NocoBase',
  'auth.marketingTitleSecond': 'Construye sistemas de negocio fiables',
  'auth.marketingDescription':
    'Dale a la IA un framework frontend flexible para dar forma a cada experiencia, mientras NocoBase protege los datos, los permisos y la gobernanza que hay debajo.',
  'auth.frontend': 'Frontend nativo de IA',
  'auth.frontendDescription':
    'Crea interfaces con libertad sobre un framework flexible.',
  'auth.foundation': 'Base de NocoBase',
  'auth.foundationDescription':
    'Datos, control de acceso y gobernanza fiables.',
  'auth.extensible': 'Extensible',
  'auth.extensibleDescription':
    'Personalice mediante configuración, puntos de extensión, plugins o tomando el control de archivos de código concretos.',
  'auth.marketingFooter': 'Libertad arriba. Confianza abajo.',
  'status.loading': 'Cargando',
  'status.refreshing': 'Actualizando',
  'status.loadingPage': 'Cargando la página',
  'status.denied': 'Acceso denegado',
  'status.pageFailed': 'No se puede cargar la página',
  'status.retry': 'Reintentar',
  'status.reloadPage': 'Recargar página',
  'status.retryFailedDescription':
    'Sigue sin poder cargarse. Recargar toda la página puede ayudar; los cambios no guardados de esta página podrían perderse.',
  'navigation.brandHome': 'Inicio de {{title}}',
  'routeOverlay.close': 'Cerrar',
  'routeOverlay.discardTitle': '¿Descartar los cambios?',
  'routeOverlay.discardDescription':
    'Tus cambios no se han guardado y se perderán.',
  'routeOverlay.keepEditing': 'Seguir editando',
  'routeOverlay.discard': 'Descartar',
  'status.deniedDescription': 'No tienes permiso para acceder a {{label}}.',
  'status.deniedPage': 'No tienes permiso para abrir esta página.',
  'status.routeFailedDescription':
    'No se ha podido cargar la ruta {{label}} de {{packageName}}.',
  shell: {
    basedOnTemplate: 'Basado en la plantilla {{name}} v{{version}}',
    brandPartnership: 'AI + <brand>NocoBase</brand>',
    buildReliableSystems: 'Cree con IA. Cree sobre NocoBase.',
  },
  home: {
    platform: 'Construye sistemas de negocio fiables con AI + NocoBase',
    title: 'Descríbelo y tu Agent lo construye',
    description:
      'Esta aplicación se desarrolla conversando con tu Coding Agent. Cuéntale con palabras sencillas lo que necesita el negocio y escribirá las páginas, los modelos de datos, las API y los procesos de negocio en este proyecto.',
    steps: {
      describe: {
        title: 'Describe la necesidad',
        description:
          'Indica quién la usa, qué datos guarda y qué debe ocurrir.',
      },
      build: {
        title: 'Deja que el Agent construya',
        description:
          'Lee este proyecto y sus capacidades integradas y, después, escribe el código.',
      },
      review: {
        title: 'Revisa y ajusta',
        description:
          'Actualiza la página para probarlo y pide cambios de la misma forma.',
      },
    },
    example: {
      title: 'Prueba con una petición como esta',
      text: 'Crea una aplicación de pedidos de compra.\n\nUn pedido tiene un número, un artículo, un solicitante, un importe y un estado de aprobación. Los solicitantes crean pedidos y solo ven los suyos; los revisores ven todos los pedidos pendientes y los aprueban o rechazan.\nTras una decisión, notifica al solicitante en la bandeja de entrada con un enlace al pedido.',
      hint: 'Pégala en Claude Code, Codex, Cursor o cualquier Coding Agent abierto en este proyecto.',
    },
    capabilitiesTitle: 'Capacidades integradas',
    capabilitiesDescription:
      'Estas funciones ya están listas para usar, y tu Agent las reutiliza cuando construye el negocio.',
    prompt: {
      copy: 'Copiar',
      copiedShort: 'Copiado',
      copied: 'Prompt copiado',
      copyFailed:
        'No se puede copiar. Selecciona el texto y cópialo manualmente.',
    },
    capabilitiesDescriptionWithNotEnabled:
      'Estas funciones vienen con la aplicación y su agente las reutiliza al desarrollar. Las marcadas como «No activada» están preinstaladas: abra una para ver cómo activarla.',
    notEnabled: 'No activada',
    notEnabledLabel: '{{title}}, no activada. Ver cómo activarla',
    capabilities: {
      approvals: {
        title: 'Aprobaciones',
        description:
          'Envíe y tramite aprobaciones, consulte sus registros y gestione flujos de aprobación con versiones.',
      },
      auth: {
        title: 'Autenticación',
        description:
          'Inicio de sesión, registro, restablecimiento de contraseña, verificación en dos pasos e inicio de sesión único corporativo.',
      },
      authorization: {
        title: 'Permisos',
        description:
          'Controla quién abre qué páginas, realiza qué acciones y ve qué datos.',
      },
      workflow: {
        title: 'Flujos de trabajo',
        description:
          'Haz avanzar los registros de negocio por etapas, con esperas, tiempos de espera y reintentos.',
      },
      scheduler: {
        title: 'Trabajos programados',
        description:
          'Ejecuta tareas de negocio según un calendario y consulta cuándo se ejecuta cada trabajo y cómo ha ido.',
      },
      notification: {
        title: 'Notificaciones',
        description:
          'Envía mensajes por la bandeja de entrada, el correo o bots de chat cuando ocurran eventos de negocio.',
      },
      mail: {
        title: 'Correo electrónico',
        description:
          'Conecta buzones de Gmail, Microsoft 365 o IMAP para leer, responder y enviar correo de negocio.',
      },
      file: {
        title: 'Almacenamiento de archivos',
        description:
          'Elige dónde se guardan los adjuntos y los archivos subidos.',
      },
      agents: {
        title: 'Agent de IA',
        description:
          'El asistente integrado para conversar, con skills, elección de modelo y seguimiento del uso.',
      },
      knowledge: {
        title: 'Base de conocimiento',
        description:
          'Organiza documentos y pautas del equipo, búscalos por significado y ofrécelos como contexto al Agent de IA.',
      },
      users: {
        title: 'Usuarios',
        description: 'Invita a miembros y gestiona cuentas y departamentos.',
      },
      apiKeys: {
        title: 'Claves de API',
        description:
          'Emite claves para integraciones y scripts, y consúltalas o revócalas en cualquier momento.',
      },
      databaseExplorer: {
        title: 'Explorador de base de datos',
        description:
          'Consulta en modo de solo lectura las tablas, los campos, los índices y las restricciones de las bases de datos de la aplicación.',
      },
      appearance: {
        title: 'Apariencia e idioma',
        description:
          'Cambia el tema, el modo claro u oscuro y el idioma de la interfaz.',
      },
    },
  },
  appearance: {
    title: 'Apariencia',
    mode: 'Esquema de color',
    preset: 'Tema',
    light: 'Claro',
    dark: 'Oscuro',
    system: 'Sistema',
    themes: {
      default: 'Amplio',
      compact: 'Compacto',
    },
    saveFailed: 'No se pudo guardar tu preferencia. Inténtalo de nuevo.',
  },
  app: {
    title: 'NocoSupport',
  },
  actions: {
    done: 'Listo',
    close: 'Cerrar',
    save: 'Guardar',
    cancel: 'Cancelar',
    confirm: 'Confirmar',
    language: 'Idioma',
  },
  notices: {
    serverLocaleFallback:
      'El servidor no admite este idioma, así que los mensajes del servidor aparecerán en inglés.',
    languageChangeFailed:
      'No se ha podido cambiar el idioma. Vuelve a intentarlo.',
  },
  account: {
    signOutFailed: 'No se ha podido cerrar la sesión. Vuelve a intentarlo.',
    openMenu: 'Abrir el menú de la cuenta',
    fallback: 'Cuenta',
    signOut: 'Cerrar sesión',
    signingOut: 'Cerrando sesión…',
  },
  navigation: {
    resources: 'Recursos',
    home: 'Inicio',
    open: 'Abrir la navegación',
    close: 'Cerrar la navegación',
    expand: 'Expandir la navegación',
    collapse: 'Contraer la navegación',
    toggle: 'Expandir o contraer la navegación',
    label: 'Navegación de la aplicación',
    description: 'Ve a una página de esta aplicación.',
    breadcrumb: 'Ruta de navegación',
    breadcrumbMore: 'Mostrar los niveles intermedios',
    moreActions: 'Más acciones',
    back: 'Atrás',
    backTo: 'Volver a {{label}}',
  },
  dataTable: {
    noResults: 'No hay resultados.',
    sortAscending: 'Ascendente',
    sortDescending: 'Descendente',
    sort: 'Ordenar',
    sortBy: 'Ordenar por',
    filters: 'Filtros',
    filtersApplied: 'Filtros ({{count}})',
    selectPage: 'Seleccionar todo en esta página',
    hideColumn: 'Ocultar',
    view: 'Vista',
    toggleColumns: 'Mostrar u ocultar columnas',
    selectedCount: '{{selected}} de {{total}} fila(s) seleccionada(s).',
    rowsPerPage: 'Filas por página',
    pageOf: 'Página {{page}} de {{pageCount}}',
    firstPage: 'Ir a la primera página',
    previousPage: 'Ir a la página anterior',
    nextPage: 'Ir a la página siguiente',
    lastPage: 'Ir a la última página',
    filter: 'Filtrar',
    conditionField: 'Campo',
    conditionOp: 'Condición',
    conditionValue: 'Valor',
    addCondition: 'Añadir filtro',
    removeCondition: 'Quitar {{condition}}',
    ops: {
      eq: 'es',
      ne: 'no es',
      contains: 'contiene',
      gte: 'es al menos',
      lte: 'es como máximo',
      empty: 'está vacío',
      notEmpty: 'no está vacío',
    },
    resizeColumn:
      'Arrastra para cambiar el ancho; doble clic para ajustarlo al contenido',
  },
  datePicker: {
    placeholder: 'Elige una fecha',
    rangePlaceholder: 'Elige un intervalo de fechas',
    clear: 'Borrar',
  },
  'network.offline': 'No tienes conexión. Comprueba tu conexión de red.',
  'network.unstable':
    'La conexión de red es inestable, por lo que las páginas no pueden actualizarse automáticamente por ahora. Reconectando…',
  'network.retry': 'Reintentar ahora',
  'network.showMore': 'Mostrar el aviso completo',
  'network.showLess': 'Mostrar menos',
  'navigation.contentFailed': 'No se pudo cargar esta navegación.',
};

export default system;
