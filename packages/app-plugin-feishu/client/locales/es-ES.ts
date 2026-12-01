import type { FeishuResource } from './en-US.js';

const esES: FeishuResource = {
  connection: {
    title: 'Lark / Feishu',
    description:
      'El bot de una app de Feishu o Lark: los clientes lo mencionan en un grupo, o abren un tema en un grupo de temas, y conversan en el hilo.',
  },
  setup: {
    create:
      'Crea una app personalizada en la consola de desarrolladores y añade la capacidad de bot:',
    console: 'consola de desarrolladores',
    permissions:
      'En Permisos, añade im:message.group_at_msg:readonly, im:message:send_as_bot, im:chat:readonly, im:message.group_msg, im:resource e im:message:readonly.',
    credentials:
      'En Credenciales e información básica, copia el App ID y el App Secret.',
    events:
      'En Eventos y callbacks, recibe los eventos por conexión persistente y añade im.message.receive_v1, im.chat.member.bot.added_v1, im.chat.member.bot.deleted_v1, im.chat.disbanded_v1 e im.chat.updated_v1; después publica una versión.',
    save: 'Introduce aquí el App ID y el App Secret y guarda; Probar los comprueba con Feishu.',
  },
  form: {
    domain: 'Edición',
    domains: {
      feishu: 'Feishu',
      lark: 'Lark (internacional)',
    },
    appId: 'App ID',
    appSecret: 'App Secret',
    appSecretHint: 'Se guarda cifrado y no se vuelve a mostrar.',
    longConnectionHint:
      'Los eventos llegan por una conexión persistente que abre este servidor, así que no hace falta una dirección pública.',
  },
};

export default esES;
