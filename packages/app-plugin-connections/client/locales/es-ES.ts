import type { ConnectionsResource } from './en-US.js';

const esES: ConnectionsResource = {
  navigation: {
    integrations: 'Integraciones',
    connections: 'Conexiones',
    connectionsDescription:
      'Credenciales, estado y ejecuciones de cada conexión con una plataforma externa',
  },
  page: {
    title: 'Conexiones',
    description:
      'Cada conexión con una plataforma externa: si funciona, el último error y lo que ha ejecutado.',
    add: 'Añadir conexión',
    loading: 'Cargando conexiones…',
    loadFailed: 'No se han podido cargar las conexiones.',
    empty: 'Todavía no hay conexiones.',
    platformMissing: 'Plugin de la plataforma no registrado',
  },
  actions: {
    retry: 'Reintentar',
    test: 'Probar',
    runs: 'Ejecuciones',
    edit: 'Editar',
    delete: 'Eliminar',
    cancel: 'Cancelar',
    save: 'Guardar',
    close: 'Cerrar',
  },
  columns: {
    name: 'Nombre',
    platform: 'Plataforma',
    state: 'Estado',
    lastError: 'Último error',
    checkedAt: 'Comprobado',
    actions: 'Acciones',
  },
  state: {
    disabled: 'Desactivada',
    ok: 'Funciona',
    error: 'Error',
    off: 'Sin comprobar',
    pausedUntil: 'En pausa hasta {{time}}',
  },
  test: {
    succeeded: 'La conexión funciona.',
    failed: 'La prueba de conexión ha fallado.',
    skipped: 'Hay otra ejecución en curso; inténtalo de nuevo en un momento.',
  },
  form: {
    createTitle: 'Añadir conexión',
    editTitle: 'Editar conexión',
    platform: 'Plataforma',
    choosePlatform: 'Elige una plataforma',
    platformRequired: 'Elige una plataforma.',
    name: 'Nombre',
    nameRequired: 'Introduce un nombre.',
    enabled: 'Activada',
    noForm:
      'El plugin de esta plataforma no añade aquí un formulario de ajustes, así que solo se pueden cambiar el nombre y si está activada.',
    saved: 'Conexión guardada.',
    saveFailed: 'No se ha podido guardar la conexión.',
    forbidden: 'No tienes permiso para cambiar conexiones.',
    invalidSettings: 'Algunos ajustes no son válidos.',
    secretsNotConfigured:
      'El servidor no tiene claves secretas configuradas (SECRETS_KEYS), así que no se pueden guardar credenciales.',
    secretUnavailable:
      'Las credenciales guardadas no se pueden abrir con las claves configuradas. Vuelve a introducirlas.',
  },
  secret: {
    set: 'Configurado',
    notSet: 'Sin configurar',
    cleared: 'Se borrará',
    keepPlaceholder: 'Guardado. Déjalo vacío para conservarlo.',
    clear: 'Borrar',
    undoClear: 'Conservar',
  },
  runs: {
    title: 'Ejecuciones de {{name}}',
    description:
      'Las pruebas, sincronizaciones y descargas más recientes, conservadas 30 días.',
    loadFailed: 'No se han podido cargar las ejecuciones.',
    empty: 'Todavía no se ha ejecutado nada.',
    kind: 'Tipo',
    state: 'Estado',
    startedAt: 'Inicio',
    detail: 'Resultado',
    states: {
      running: 'En curso',
      succeeded: 'Correcta',
      failed: 'Fallida',
      skipped: 'Omitida',
    },
  },
  delete: {
    title: '¿Eliminar {{name}}?',
    description:
      'Se eliminan la conexión, sus credenciales guardadas, sus ejecuciones y su bandeja de webhooks. No se puede deshacer.',
    done: 'Conexión eliminada.',
    failed: 'No se ha podido eliminar la conexión.',
  },
};

export default esES;
