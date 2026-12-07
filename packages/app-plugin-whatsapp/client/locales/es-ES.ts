import type { WhatsappResource } from './en-US.js';

const esES: WhatsappResource = {
  connection: {
    title: 'WhatsApp',
    description:
      'Un número de WhatsApp Business en la Cloud API de Meta: los usuarios le escriben y reciben respuesta en el mismo número.',
    account: 'Número',
  },
  capabilities: {
    messaging: 'Recibir los mensajes enviados al número y responder desde él.',
  },
  setup: {
    create:
      'Crea una app de tipo Business en el panel de desarrolladores de Meta y añádele WhatsApp:',
    portal: 'Panel de desarrolladores de Meta',
    number:
      'En WhatsApp › API Setup, copia el ID del número de teléfono y el ID de la cuenta de WhatsApp Business.',
    token:
      'Crea un usuario del sistema con un token de acceso permanente que pueda gestionar la cuenta y enviar mensajes.',
    secret:
      'En Configuración de la app › Básica, copia la clave secreta de la app: demuestra que cada envío del webhook es de Meta.',
    webhook:
      'Inventa un token de verificación y suscribe el webhook a messages en la dirección de retorno que indique tu aplicación, con ese token.',
  },
  form: {
    phoneNumberId: 'ID del número de teléfono',
    phoneNumberIdHint: 'El ID del número en Meta, no el número en sí.',
    wabaId: 'ID de la cuenta de WhatsApp Business',
    wabaIdHint:
      'La cuenta de la que se leen las plantillas; sin él no se copian plantillas.',
    accessToken: 'Token de acceso',
    accessTokenHint:
      'El token permanente de un usuario del sistema. Se guarda cifrado y no se vuelve a mostrar.',
    appSecret: 'Clave secreta de la app',
    appSecretHint:
      'Comprueba la firma de cada envío del webhook. Se guarda cifrada y no se vuelve a mostrar.',
    verifyToken: 'Token de verificación',
    verifyTokenHint:
      'Lo que Meta debe presentar al comprobar la dirección del webhook. Se guarda cifrado.',
    number: 'Número',
    numberHint: 'Tal como Meta lo nombró en la última prueba.',
  },
};

export default esES;
