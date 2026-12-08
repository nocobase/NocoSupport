import type { WechatResource } from './en-US.js';

const ptBR: WechatResource = {
  connection: {
    title: 'WeCom',
    description:
      'Atendimento ao cliente do WeChat por um aplicativo próprio do WeCom: os clientes escrevem para suas contas no WeChat.',
    account: 'Organização',
    accounts_one: '{{count}} conta de atendimento ao cliente',
    accounts_many: '{{count}} de contas de atendimento ao cliente',
    accounts_other: '{{count}} contas de atendimento ao cliente',
  },
  capabilities: {
    messaging:
      'Receber o que os clientes escrevem para suas contas no WeChat e responder.',
  },
  setup: {
    api: 'No console de administração do WeCom, abra Gerenciamento de aplicativos → Atendimento ao cliente do WeChat → API, escolha o aplicativo próprio que pode chamá-la e entregue a ele as contas de atendimento a conectar.',
    console: 'console de administração do WeCom',
    corpId: 'Copie o Corp ID no fim de Minha empresa → Informações da empresa.',
    secret:
      'Abra o aplicativo em Gerenciamento de aplicativos → Próprios e copie o Secret. A visibilidade deve incluir os colegas que atendem os clientes.',
    callback:
      'Opcional: em Receber mensagens → Configurações de recebimento por API do aplicativo, gere um Token e uma EncodingAESKey e informe-os aqui.',
    url: 'Como URL, informe ao WeCom o endereço que seu aplicativo oferece para ele: o WeCom verifica a URL com uma requisição GET, que o endereço do webhook abaixo não responde.',
    ip: 'Inclua o IP público deste servidor nos IPs confiáveis do aplicativo, ou as chamadas falham com 60020.',
  },
  form: {
    webhook:
      'Com ele, as novas mensagens dos clientes chegam em segundos; sem ele, são buscadas a cada 10 minutos.',
    corpId: 'Corp ID',
    appSecret: 'Secret do aplicativo',
    callbackToken: 'Token de callback',
    encodingAesKey: 'EncodingAESKey',
  },
};

export default ptBR;
