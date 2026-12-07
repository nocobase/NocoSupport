import type { GithubResource } from './en-US.js';

const esES: GithubResource = {
  connection: {
    title: 'GitHub',
    description:
      'El acceso de una cuenta de GitHub mediante un token: los registros pueden seguir sus issues y pull requests, y la aplicación puede leer el código, las versiones y los archivos de sus repositorios.',
  },
  capabilities: {
    issues:
      'Seguir issues y sus comentarios, y abrir otras nuevas en un repositorio.',
    pullRequests: 'Seguir pull requests y sus comentarios.',
    code: 'Leer el código, los archivos, los commits y las versiones de los repositorios, por ejemplo para agentes.',
  },
  setup: {
    token:
      'Crea para los repositorios necesarios un token de acceso personal de grano fino con {{permissions}}:',
    tokensPage: 'Configuración de tokens de GitHub',
    webhook:
      'En Settings › Webhooks de cada repositorio, añade un webhook a la dirección de esta aplicación seguida de {{endpoint}}, con tipo de contenido application/json y el secreto generado abajo en Secreto del webhook.',
    events:
      'Elige “Let me select individual events” y marca {{events}}. El webhook es opcional: sin él, los vinculados se vuelven a leer cada pocos minutos.',
    endpointLater: 'la dirección que se muestra tras guardar',
    save: 'Introduce aquí el token y el mismo secreto y guarda; al guardar se comprueba el token con GitHub.',
    saveToken:
      'Introduce aquí el token y guarda; al guardar se comprueba con GitHub el token y lo que necesita cada función.',
    permissions: {
      issues: 'Issues de lectura y escritura',
      pullRequests: 'Pull requests de solo lectura',
      code: 'Contents de solo lectura',
      metadata: 'Metadata de solo lectura',
    },
    permissionsSeparator: ', ',
  },
  form: {
    webhook:
      'Con él, los cambios de issues y pull requests llegan en segundos; sin él, las vinculadas se vuelven a leer cada pocos minutos.',
    token: 'Token',
    tokenHint: 'Se guarda cifrado; nunca se vuelve a mostrar.',
    webhookSecret: 'Secreto del webhook',
    webhookSecretHint:
      'El secreto con el que GitHub firma cada entrega, igual en ambos lugares: genéralo aquí y cópialo en GitHub.',
    repositories: 'Repositorios',
    repositoriesNone:
      'El token aún no llega a ningún repositorio. Elige repositorios en la configuración del token y guarda o prueba la conexión.',
    repositoriesHint:
      'Los repositorios a los que llega el token, 100 como máximo; se actualizan al guardar o probar la conexión.',
  },
};

export default esES;
