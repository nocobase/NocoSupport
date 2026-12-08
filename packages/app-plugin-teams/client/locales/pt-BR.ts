import type { TeamsResource } from './en-US.js';

const ptBR: TeamsResource = {
  connection: {
    title: 'Microsoft Teams',
    description:
      'Um Azure Bot no Microsoft Teams: os usuários o mencionam em um canal e conversam na thread da mensagem.',
    account: 'Bot',
    tenant: 'locatário {{id}}',
  },
  capabilities: {
    messaging:
      'Receber as mensagens de canal que mencionam o bot e responder na thread delas.',
  },
  setup: {
    create: 'Crie um Azure Bot de locatário único no portal do Azure.',
    portal: 'Portal do Azure',
    ids: 'Na página Configuração, copie o Microsoft App ID e o App Tenant ID; os membros desse locatário que não são convidados contam como seu próprio pessoal.',
    secret:
      'Em Gerenciar senha, adicione um segredo do cliente e copie o valor.',
    channel: 'Na página Canais, adicione o Microsoft Teams.',
    endpoint:
      'Depois de salvar, defina o ponto de extremidade de mensagens como o endereço deste aplicativo seguido de {{endpoint}}.',
    endpointLater: 'o endereço mostrado após salvar',
    save: 'Informe-os aqui e salve; Testar faz o login do bot na Microsoft. Marque multilocatário apenas para um bot criado assim antes de agosto de 2025.',
  },
  form: {
    appId: 'Microsoft App ID',
    tenantId: 'ID do locatário',
    guidInvalid: 'Isto é um GUID, como 00000000-0000-0000-0000-000000000000',
    appSecret: 'Segredo do cliente',
    multiTenant: 'Este bot foi criado como multilocatário',
  },
};

export default ptBR;
