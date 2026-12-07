import type { DiscordResource } from './en-US.js';

const esES: DiscordResource = {
  messaging: {
    thread: 'Hilos',
  },
  connection: {
    title: 'Bot de Discord',
    account: 'Bot',
    description:
      'Un bot de Discord: los usuarios lo mencionan en un canal y conversan en el hilo que abre.',
    servers_one: '{{count}} servidor',
    servers_many: '{{count}} de servidores',
    servers_other: '{{count}} servidores',
  },
  capabilities: {
    messaging:
      'Recibir los mensajes que mencionan al bot y responder en su hilo.',
    notifications: 'Publicar notificaciones en los canales del servidor.',
  },
  webhook: {
    title: 'Discord Webhook',
    account: 'Webhook',
    description:
      'El webhook de un canal de Discord: las notificaciones se publican en ese canal.',
    url: 'URL del webhook',
    setup: {
      open: 'En Discord, abre Editar canal › Integraciones › Webhooks del canal.',
      create: 'Elige Nuevo webhook y después Copiar URL del webhook.',
      save: 'Pégala aquí y guarda; al guardar se comprueba con Discord.',
    },
  },
  setup: {
    create: "Crea una aplicación en el portal para desarrolladores de Discord; en su página Bot, elige Reset Token y copia el token.",
    portal: "portal para desarrolladores de Discord",
    intent: "En la misma página, activa Message Content Intent; si no, el bot no puede leer los mensajes.",
    save: "Introduce el token abajo y guarda; al guardar se comprueba con Discord.",
    invite: "Añade el bot a un servidor con el enlace de invitación de abajo.",
    notifications: "Si el bot ya está en el servidor, permítele Enviar mensajes e Insertar enlaces en los canales donde publica las notificaciones.",
  },
  form: {
    botToken: 'Token del bot',
    botTokenHint: 'Se guarda cifrado y no vuelve a mostrarse.',
    staffRoles: 'Roles de miembros internos',
    staffRolesHint: "ID de roles separados por comas. Quien tenga uno de estos roles cuenta como miembro interno; si se deja vacío, todos cuentan como externos. Para copiar el ID de un rol, activa el modo desarrollador en los ajustes de Discord y haz clic derecho en el rol.",
    staffRolesInvalid: 'Un ID de rol tiene de 17 a 20 dígitos',
    servers: 'Servidores',
    serversNone:
      'Aún no está en ningún servidor. Añade el bot con el enlace de invitación de abajo.',
    serversHint:
      'Se actualiza al guardar o probar la conexión. Añade el bot a un servidor con el enlace de invitación; los permisos que necesita vienen ya marcados.',
    invite: 'Enlace de invitación',
    inviteHint:
      'Añade el bot a un servidor con este enlace; los permisos que necesita vienen ya marcados. El bot puede estar en varios servidores.',
  },
};

export default esES;
