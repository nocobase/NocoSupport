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
    ids: 'En su página Configuración, copia el Microsoft App ID y el App Tenant ID.',
    secret:
      'En Administrar contraseña, añade un secreto de cliente y copia su valor.',
    channel: 'En la página Canales, añade Microsoft Teams.',
    endpoint:
      'Una vez guardado, define el punto de conexión de mensajería como la dirección de esta aplicación seguida de {{endpoint}}.',
    endpointLater: 'la dirección que se muestra al guardar',
    save: 'Introdúcelos aquí y guarda; Probar inicia sesión del bot con Microsoft.',
  },
  form: {
    appId: 'Microsoft App ID',
    appIdHint: 'El registro de aplicación del Azure Bot.',
    tenantId: 'ID de inquilino',
    tenantIdHint:
      'Tu inquilino de Microsoft Entra: donde inicia sesión el bot, y cuyos miembros que no son invitados cuentan como tu propia gente.',
    guidInvalid: 'Es un GUID, como 00000000-0000-0000-0000-000000000000',
    appSecret: 'Secreto de cliente',
    appSecretHint: 'Se guarda cifrado y no se vuelve a mostrar.',
    multiTenant: 'Este bot se creó como multiinquilino',
    multiTenantHint:
      'Azure ya no lo ofrece para bots nuevos. Actívalo solo para uno creado antes de agosto de 2025.',
  },
};

export default esES;
