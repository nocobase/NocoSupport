import type { TeamsResource } from './en-US.js';

const esES: TeamsResource = {
  connection: {
    title: 'Microsoft Teams',
    description:
      'Un Azure Bot en Microsoft Teams: los usuarios lo mencionan en un canal y conversan en el hilo del mensaje.',
    account: 'Bot',
    tenant: 'inquilino {{id}}',
  },
  capabilities: {
    messaging:
      'Recibir los mensajes de canal que mencionan al bot y responder en su hilo.',
  },
  setup: {
    create: 'Crea un Azure Bot de un solo inquilino en Azure Portal:',
    portal: 'Azure Portal',
    ids: 'En su página Configuración, copia el Microsoft App ID y el App Tenant ID; los miembros de ese inquilino que no son invitados cuentan como tu propia gente.',
    secret:
      'En Administrar contraseña, añade un secreto de cliente y copia su valor.',
    channel: 'En la página Canales, añade Microsoft Teams.',
    endpoint:
      'Una vez guardado, define el punto de conexión de mensajería como la dirección de esta aplicación seguida de {{endpoint}}.',
    endpointLater: 'la dirección que se muestra al guardar',
    save: 'Introdúcelos aquí y guarda; Probar inicia sesión del bot con Microsoft. Marca multiinquilino solo para un bot creado así antes de agosto de 2025.',
  },
  form: {
    appId: 'Microsoft App ID',
    tenantId: 'ID de inquilino',
    guidInvalid: 'Es un GUID, como 00000000-0000-0000-0000-000000000000',
    appSecret: 'Secreto de cliente',
    multiTenant: 'Este bot se creó como multiinquilino',
  },
};

export default esES;
