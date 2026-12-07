import type { DiscordResource } from './en-US.js';

const esES: DiscordResource = {
  messaging: {
    thread: 'Hilos',
  },
  connection: {
    title: 'Discord',
    account: 'Bot',
    description:
      'Un bot de Discord: los usuarios lo mencionan en un canal y conversan en el hilo que abre.',
  },
  setup: {
    create: 'Crea una aplicación en el portal para desarrolladores de Discord:',
    portal: 'portal para desarrolladores de Discord',
    token: 'En su página Bot, elige Reset Token y copia el token del bot.',
    intent:
      'En la misma página, activa Message Content Intent en Privileged Gateway Intents; si no, el bot no lee el texto de los mensajes.',
    save: 'Introduce aquí el token y guarda; al guardar se comprueba con Discord.',
    invite:
      'Cuando la comprobación sea correcta, usa el enlace de invitación de abajo para añadir el bot a un servidor.',
    roleId:
      'Para los roles de miembros internos, activa el modo desarrollador en los ajustes de Discord y haz clic derecho en un rol para copiar su ID.',
  },
  form: {
    botToken: 'Token del bot',
    botTokenHint: 'Se guarda cifrado y no vuelve a mostrarse.',
    staffRoles: 'Roles de miembros internos',
    staffRolesHint:
      'ID de roles separados por comas. Quien tenga uno de estos roles cuenta como miembro interno; si se deja vacío, todos cuentan como externos.',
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
