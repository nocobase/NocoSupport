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
    create: 'Crie um Azure Bot de locatário único no portal do Azure:',
    portal: 'Portal do Azure',
    ids: 'Na página Configuração, copie o Microsoft App ID e o App Tenant ID.',
    secret:
      'Em Gerenciar senha, adicione um segredo do cliente e copie o valor.',
    channel: 'Na página Canais, adicione o Microsoft Teams.',
    endpoint:
      'Depois de salvar, defina o ponto de extremidade de mensagens como o endereço deste aplicativo seguido de {{endpoint}}.',
    endpointLater: 'o endereço mostrado após salvar',
    save: 'Informe-os aqui e salve; Testar faz o login do bot na Microsoft.',
  },
  form: {
    appId: 'Microsoft App ID',
    appIdHint: 'O registro de aplicativo do Azure Bot.',
    tenantId: 'ID do locatário',
    tenantIdHint:
      'Seu locatário do Microsoft Entra: onde o bot faz login, e cujos membros que não são convidados contam como seu próprio pessoal.',
    guidInvalid: 'Isto é um GUID, como 00000000-0000-0000-0000-000000000000',
    appSecret: 'Segredo do cliente',
    appSecretHint: 'Guardado com criptografia; não é mostrado de novo.',
    multiTenant: 'Este bot foi criado como multilocatário',
    multiTenantHint:
      'O Azure não oferece mais isso para bots novos. Ative apenas para um criado antes de agosto de 2025.',
  },
};

export default ptBR;
