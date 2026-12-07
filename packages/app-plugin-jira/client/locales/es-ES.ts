import type { JiraResource } from './en-US.js';

const esES: JiraResource = {
  connection: {
    title: 'Jira',
    description:
      'Elementos de trabajo de Jira Cloud que los registros pueden seguir: el resumen, la descripción y el estado de cada uno se leen de Jira.',
  },
  capabilities: {
    issues: 'Seguir elementos de trabajo y abrir otros nuevos en un proyecto.',
  },
  setup: {
    token:
      'Inicia sesión en Atlassian con la cuenta en cuyo nombre actúa la conexión y crea un token de API:',
    tokensPage: 'Tokens de API de Atlassian',
    webhook:
      'En Jira, en Settings › System › WebHooks, crea un webhook a la dirección de esta aplicación seguida de {{endpoint}}, con el secreto generado abajo en Secreto del webhook.',
    events:
      'Marca los eventos de Issue created, updated y deleted. El webhook es opcional: sin él, los elementos de trabajo se vuelven a leer cada pocos minutos.',
    endpointLater: 'la dirección que se muestra tras guardar',
    save: 'Introduce aquí el sitio, el correo de la cuenta, el token y el mismo secreto y guarda; Probar inicia sesión en Jira.',
  },
  form: {
    webhook:
      'Con él, los cambios de los elementos de trabajo llegan en segundos; sin él, los vinculados se vuelven a leer cada pocos minutos.',
    site: 'Sitio',
    siteHint: 'Tu sitio de Jira Cloud, por ejemplo acme.atlassian.net.',
    email: 'Correo de la cuenta',
    emailHint: 'El correo de la cuenta a la que pertenece el token de API.',
    token: 'Token de API',
    tokenHint: 'Se guarda cifrado; nunca se vuelve a mostrar.',
    webhookSecret: 'Secreto del webhook',
    webhookSecretHint:
      'El secreto con el que Jira firma cada entrega, igual en ambos lugares: genéralo aquí y cópialo en Jira.',
  },
};

export default esES;
