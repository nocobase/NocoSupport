import type { WhatsappResource } from './en-US.js';

const ptBR: WhatsappResource = {
  connection: {
    title: 'WhatsApp',
    description:
      'Um número do WhatsApp Business na Cloud API da Meta: os usuários enviam mensagens e recebem respostas no mesmo número.',
    account: 'Número',
  },
  capabilities: {
    messaging:
      'Receber as mensagens enviadas ao número e responder a partir dele.',
  },
  setup: {
    create:
      'Crie um app do tipo Business no painel de desenvolvedores da Meta e adicione o WhatsApp:',
    portal: 'Painel de desenvolvedores da Meta',
    number:
      'Em WhatsApp › API Setup, copie o ID do número de telefone e o ID da conta do WhatsApp Business.',
    token:
      'Crie um usuário do sistema com um token de acesso permanente que possa gerenciar a conta e enviar mensagens.',
    secret:
      'Em Configurações do app › Básico, copie a chave secreta do app: ela comprova que cada entrega do webhook é da Meta.',
    webhook:
      'Invente um token de verificação e assine o webhook para messages no endereço de retorno que seu aplicativo informar, com esse token.',
  },
  form: {
    phoneNumberId: 'ID do número de telefone',
    phoneNumberIdHint: 'O ID do número na Meta, não o número em si.',
    wabaId: 'ID da conta do WhatsApp Business',
    wabaIdHint:
      'A conta de onde os modelos de mensagem são lidos; sem ele nenhum modelo é copiado.',
    accessToken: 'Token de acesso',
    accessTokenHint:
      'O token permanente de um usuário do sistema. Guardado criptografado; não é mostrado novamente.',
    appSecret: 'Chave secreta do app',
    appSecretHint:
      'Confere a assinatura de cada entrega do webhook. Guardada criptografada; não é mostrada novamente.',
    verifyToken: 'Token de verificação',
    verifyTokenHint:
      'O que a Meta deve apresentar ao verificar o endereço do webhook. Guardado criptografado.',
    number: 'Número',
    numberHint: 'Como a Meta o nomeou no último teste.',
  },
};

export default ptBR;
