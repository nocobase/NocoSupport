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
    api: 'No console de administração do WeCom, abra Gerenciamento de aplicativos → Atendimento ao cliente do WeChat, escolha API, selecione um aplicativo próprio para chamá-la e vincule as contas a conectar.',
    console: 'console de administração do WeCom',
    corpId: 'Copie o Corp ID no fim de Minha empresa → Informações da empresa.',
    secret:
      'Abra o aplicativo em Gerenciamento de aplicativos → Próprios e copie o Secret. A visibilidade deve incluir os colegas que atendem os clientes.',
    callback:
      'Em Receber mensagens → Configurações de recebimento por API do aplicativo, gere um Token e uma EncodingAESKey, informe-os aqui e configure a URL abaixo.',
    ip: 'Inclua o IP público deste servidor nos IPs confiáveis do aplicativo, ou as chamadas falham com 60020.',
  },
  form: {
    corpId: 'Corp ID',
    appSecret: 'Secret do aplicativo',
    secretHint: 'Guardado criptografado; não é exibido novamente.',
    callbackToken: 'Token de callback',
    encodingAesKey: 'EncodingAESKey',
    callbackHint:
      'Como nas configurações de recebimento por API do aplicativo; guardado criptografado.',
    callbackUrl: 'URL de callback',
    callbackUrlHint:
      'Depois de salvar, o WeCom envia por POST para /api/connections/{ID da conexão}/webhook. O WeCom também verifica o endereço com uma requisição GET, que este endereço não responde: o aplicativo que conecta o WeCom informa um endereço próprio que a responde.',
  },
};

export default ptBR;
