import type { DiscordResource } from './en-US.js';

const esES: DiscordResource = {
  connection: {
    title: 'Discord',
    description:
      'Un bot de Discord: los clientes lo mencionan en un canal y conversan en el hilo que abre.',
  },
  setup: {
    create: 'Crea una aplicación en el portal para desarrolladores de Discord:',
    portal: 'portal para desarrolladores de Discord',
    token: 'En su página Bot, elige Reset Token y copia el token del bot.',
    intent:
      'En la misma página, activa Message Content Intent en Privileged Gateway Intents; si no, el bot no lee el texto de los mensajes.',
    save: 'Introduce aquí el token y guarda; Probar lo comprueba con Discord.',
    invite:
      'Una vez guardado y probado, abre el enlace de invitación de abajo para añadir el bot a un servidor.',
  },
  form: {
    botToken: 'Token del bot',
    botTokenHint: 'Se guarda cifrado y no vuelve a mostrarse.',
    staffRoles: 'Roles de tus compañeros',
    staffRolesHint:
      'ID de roles separados por comas. Quien tenga uno de estos roles cuenta como alguien de tu equipo; si se deja vacío, todos cuentan como cliente. Para copiar un ID, activa el modo desarrollador en Discord y haz clic derecho en el rol.',
    staffRolesInvalid: 'Un ID de rol tiene de 17 a 20 dígitos',
    invite: 'Enlace de invitación',
    inviteHint:
      'Añade el bot a un servidor con los permisos que necesita. El bot puede estar en cualquier número de servidores.',
  },
};

export default esES;
