import type { TeamsResource } from './en-US.js';

const frFR: TeamsResource = {
  connection: {
    title: 'Microsoft Teams',
    description:
      'Un Azure Bot dans Microsoft Teams : les utilisateurs le mentionnent dans un canal et échangent dans le fil du message.',
    account: 'Bot',
    tenant: 'locataire {{id}}',
  },
  capabilities: {
    messaging:
      'Recevoir les messages de canal qui mentionnent le bot et répondre dans leur fil.',
  },
  setup: {
    create: 'Créez un Azure Bot à locataire unique dans le portail Azure :',
    portal: 'Portail Azure',
    ids: 'Sur sa page Configuration, copiez le Microsoft App ID et l’App Tenant ID.',
    secret:
      'Sous Gérer le mot de passe, ajoutez un secret client et copiez sa valeur.',
    channel: 'Sur la page Canaux, ajoutez Microsoft Teams.',
    endpoint:
      'Une fois enregistré, définissez le point de terminaison de messagerie sur l’adresse de cette application suivie de {{endpoint}}.',
    endpointLater: 'l’adresse affichée après l’enregistrement',
    save: 'Saisissez-les ici et enregistrez ; Tester connecte le bot à Microsoft.',
  },
  form: {
    appId: 'Microsoft App ID',
    appIdHint: 'L’inscription d’application de l’Azure Bot.',
    tenantId: 'ID de locataire',
    tenantIdHint:
      'Votre locataire Microsoft Entra : là où le bot se connecte, et dont les membres non invités comptent comme vos propres collaborateurs.',
    guidInvalid:
      'Il s’agit d’un GUID, comme 00000000-0000-0000-0000-000000000000',
    appSecret: 'Secret client',
    appSecretHint: 'Conservé chiffré ; il n’est plus jamais affiché.',
    multiTenant: 'Ce bot a été créé en multilocataire',
    multiTenantHint:
      'Azure ne le propose plus pour les nouveaux bots. Activez-le uniquement pour un bot créé avant août 2025.',
  },
};

export default frFR;
