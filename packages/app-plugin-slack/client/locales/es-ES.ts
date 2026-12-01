import type { SlackResource } from './en-US.js';

const esES: SlackResource = {
  connection: {
    title: 'Slack',
    description:
      'Una app de Slack en Socket Mode: los clientes mencionan al bot en un canal y conversan en el hilo de su mensaje.',
  },
  setup: {
    create: 'Crea una app desde un manifiesto, pegando este:',
    apps: 'apps de Slack',
    appToken:
      'En Basic Information, genera un token de nivel de app con el ámbito connections:write (empieza por xapp-).',
    install:
      'Instala la app en tu espacio de trabajo y copia el Bot User OAuth Token (empieza por xoxb-).',
    save: 'Introduce ambos tokens aquí y guarda; Probar los comprueba con Slack.',
    invite: 'Invita al bot a cada canal donde los clientes deban encontrarte.',
  },
  form: {
    botToken: 'Token del bot',
    botTokenHint:
      'El Bot User OAuth Token, xoxb-. Se guarda cifrado y no vuelve a mostrarse.',
    appToken: 'Token de nivel de app',
    appTokenHint:
      'Con connections:write, xapp-. Se guarda cifrado y no vuelve a mostrarse.',
    workspace: 'Espacio de trabajo: {{name}}',
  },
};

export default esES;
