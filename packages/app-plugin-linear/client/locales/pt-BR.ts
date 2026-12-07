import type { LinearResource } from './en-US.js';

const ptBR: LinearResource = {
  connection: {
    title: 'Linear',
    description:
      'Issues do Linear que os registros podem acompanhar: o título, a descrição e o estado de cada uma são lidos do Linear.',
  },
  capabilities: {
    issues: 'Acompanhar issues e abrir novas em um time.',
  },
  setup: {
    token:
      'Crie uma chave de API pessoal no Linear em Settings › Account › Security & access:',
    settingsPage: 'Configurações de segurança do Linear',
    webhook:
      'No Linear, em Settings › API › Webhooks, adicione um webhook para o endereço desta aplicação seguido de {{endpoint}}, para eventos de Issue.',
    secret:
      'Copie o segredo de assinatura que o Linear mostra para o webhook. O webhook é opcional: sem ele, as issues são lidas novamente a cada poucos minutos.',
    endpointLater: 'o endereço exibido após salvar',
    save: 'Informe aqui a chave e o segredo de assinatura e salve; Testar verifica a chave com o Linear.',
  },
  form: {
    webhook:
      'Com ele, as mudanças nas issues chegam em segundos; sem ele, as vinculadas são lidas de novo a cada poucos minutos.',
    token: 'Chave de API',
    tokenHint: 'Guardada criptografada; nunca é exibida novamente.',
    webhookSecret: 'Segredo de assinatura do webhook',
    webhookSecretHint:
      'O segredo que o Linear gerou para o webhook e com que assina cada entrega.',
  },
};

export default ptBR;
