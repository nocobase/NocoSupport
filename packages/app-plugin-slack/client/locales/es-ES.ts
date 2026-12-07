import type { SlackResource } from './en-US.js';

const esES: SlackResource = {
  messaging: {
    thread: 'Hilos',
  },
  connection: {
    title: 'Slack',
    account: 'Bot',
    description:
      'Una app de Slack en Socket Mode: los usuarios mencionan al bot en un canal y conversan en el hilo de su mensaje.',
  },
  capabilities: {
    messaging:
      'Recibir los mensajes que mencionan al bot y responder en su hilo.',
  },
  setup: {
    create: 'Crea una app desde un manifiesto, pegando este:',
    apps: 'apps de Slack',
    appToken:
      'En Basic Information, genera un token de nivel de app con el ámbito connections:write (empieza por xapp-).',
    install:
      'Instala la app en tu espacio de trabajo y copia el Bot User OAuth Token (empieza por xoxb-).',
    save: 'Introduce ambos tokens aquí y guarda; al guardar se comprueban con Slack.',
    invite: 'Invita al bot a cada canal donde deba trabajar.',
  },
  form: {
    botToken: 'Token del bot',
    botTokenHint:
      'El Bot User OAuth Token, xoxb-. Se guarda cifrado y no vuelve a mostrarse.',
    appToken: 'Token de nivel de app',
    appTokenHint:
      'Con connections:write, xapp-. Se guarda cifrado y no vuelve a mostrarse.',
    channels: 'Canales',
    channelsNone:
      'Todavía no está en ningún canal. Invita al bot escribiendo /invite y su nombre en un canal, y guarda o prueba la conexión.',
    channelsHint:
      'Se actualiza al guardar o probar la conexión. Invita al bot a un canal escribiendo /invite y su nombre.',
  },
};

export default esES;
