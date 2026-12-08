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
      'En WhatsApp › API Setup, copia el ID del número de teléfono (no el número en sí) y el ID de la cuenta de WhatsApp Business; sin el ID de la cuenta no se copian plantillas de mensaje.',
    token:
      'Crea un usuario del sistema con un token de acceso permanente que pueda gestionar la cuenta y enviar mensajes.',
    secret:
      'En Configuración de la app › Básica, copia la clave secreta de la app: demuestra que cada envío del webhook es de Meta.',
    webhook:
      'Inventa un token de verificación y suscribe el webhook a messages en la dirección de retorno que indique tu aplicación, con ese token.',
  },
  form: {
    phoneNumberId: 'ID del número de teléfono',
    wabaId: 'ID de la cuenta de WhatsApp Business',
    accessToken: 'Token de acceso',
    appSecret: 'Clave secreta de la app',
    verifyToken: 'Token de verificación',
    number: 'Número',
  },
};

export default esES;
