import type { GithubResource } from './en-US.js';

const esES: GithubResource = {
  connection: {
    title: 'GitHub',
    description:
      'Una cuenta de GitHub conectada mediante un token y los repositorios a los que llega.',
    repositories_one: '{{count}} repositorio',
    repositories_many: '{{count}} de repositorios',
    repositories_other: '{{count}} repositorios',
  },
  capabilities: {
    issues:
      'Seguir issues y sus comentarios, y abrir otras nuevas en un repositorio.',
    pullRequests: 'Seguir pull requests y sus comentarios.',
    code: 'Leer el código, los archivos, los commits y las versiones de los repositorios, por ejemplo para agentes.',
  },
  setup: {
    token:
      'En la {{page}}, crea para los repositorios necesarios un token de acceso personal de grano fino con {{permissions}} e introdúcelo abajo en Token.',
    tokensPage: 'Configuración de tokens de GitHub',
    webhook:
      'Opcional: en Settings › Webhooks de cada repositorio, añade un webhook a la dirección de esta aplicación seguida de {{endpoint}}, con tipo de contenido application/json y el secreto generado abajo en Secreto del webhook; elige “Let me select individual events” y marca {{events}}.',
    endpointLater: 'la dirección que se muestra tras guardar',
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
      'Con él, los cambios y comentarios de issues y pull requests llegan en segundos; sin él, las vinculadas se vuelven a leer cada pocos minutos.',
    token: 'Token',
    webhookSecret: 'Secreto del webhook',
    repositories: 'Repositorios',
    repositoriesNone:
      'El token aún no llega a ningún repositorio. Elige repositorios en la configuración del token y guarda o prueba la conexión.',
    repositoriesHint:
      'Los repositorios a los que llega el token, 100 como máximo; se actualizan al guardar o probar la conexión.',
  },
};

export default esES;
