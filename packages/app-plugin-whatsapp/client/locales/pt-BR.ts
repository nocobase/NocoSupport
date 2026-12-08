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
      'Crie um app do tipo Business no painel de desenvolvedores da Meta e adicione o WhatsApp.',
    portal: 'Painel de desenvolvedores da Meta',
    number:
      'Em WhatsApp › API Setup, copie o ID do número de telefone (não o número em si) e o ID da conta do WhatsApp Business; sem o ID da conta, nenhum modelo de mensagem é copiado.',
    token:
      'Crie um usuário do sistema com um token de acesso permanente que possa gerenciar a conta e enviar mensagens.',
    secret:
      'Em Configurações do app › Básico, copie a chave secreta do app: ela comprova que cada entrega do webhook é da Meta.',
    webhook:
      'Invente um token de verificação e assine o webhook para messages no endereço de retorno que seu aplicativo informar, com esse token.',
  },
  form: {
    phoneNumberId: 'ID do número de telefone',
    wabaId: 'ID da conta do WhatsApp Business',
    accessToken: 'Token de acesso',
    appSecret: 'Chave secreta do app',
    verifyToken: 'Token de verificação',
    number: 'Número',
  },
};

export default ptBR;
