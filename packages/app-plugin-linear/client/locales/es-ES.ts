import type { LinearResource } from './en-US.js';

const esES: LinearResource = {
  connection: {
    title: 'Linear',
    description:
      'Issues de Linear que los registros pueden seguir: el título, la descripción y el estado de cada una se leen de Linear.',
  },
  capabilities: {
    issues: 'Seguir issues y abrir otras nuevas en un equipo.',
  },
  setup: {
    token:
      'Crea una clave de API personal en Linear, en Settings › Account › Security & access:',
    settingsPage: 'Configuración de seguridad de Linear',
    webhook:
      'En Linear, en Settings › API › Webhooks, añade un webhook a la dirección de esta aplicación seguida de {{endpoint}}, para los eventos de Issue.',
    secret:
      'Copia el secreto de firma que Linear muestra para el webhook. El webhook es opcional: sin él, las issues se vuelven a leer cada pocos minutos.',
    endpointLater: 'la dirección que se muestra tras guardar',
    save: 'Introduce aquí la clave y el secreto de firma y guarda; Probar comprueba la clave con Linear.',
  },
  form: {
    webhook:
      'Con él, los cambios de las issues llegan en segundos; sin él, las vinculadas se vuelven a leer cada pocos minutos.',
    token: 'Clave de API',
    tokenHint: 'Se guarda cifrada; nunca se vuelve a mostrar.',
    webhookSecret: 'Secreto de firma del webhook',
    webhookSecretHint:
      'El secreto que Linear generó para el webhook y con el que firma cada entrega.',
  },
};

export default esES;
