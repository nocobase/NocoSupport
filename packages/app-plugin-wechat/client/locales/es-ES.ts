import type { WechatResource } from './en-US.js';

const esES: WechatResource = {
  connection: {
    title: 'WeCom',
    description:
      'Atención al cliente de WeChat mediante una aplicación propia de WeCom: los clientes escriben a tus cuentas en WeChat.',
    account: 'Organización',
    accounts_one: '{{count}} cuenta de atención al cliente',
    accounts_many: '{{count}} de cuentas de atención al cliente',
    accounts_other: '{{count}} cuentas de atención al cliente',
  },
  capabilities: {
    messaging:
      'Recibir lo que los clientes escriben a tus cuentas en WeChat y responder.',
  },
  setup: {
    api: 'En la consola de administración de WeCom, abre Gestión de aplicaciones → Atención al cliente de WeChat, elige API, selecciona una aplicación propia para llamarla y vincula las cuentas que quieras conectar.',
    console: 'consola de administración de WeCom',
    corpId:
      'Copia el Corp ID al final de Mi empresa → Información de la empresa.',
    secret:
      'Abre la aplicación en Gestión de aplicaciones → Propias y copia su Secret. Su visibilidad debe incluir a los compañeros que atienden a los clientes.',
    callback:
      'En Recibir mensajes → Configuración de recepción por API de la aplicación, genera un Token y una EncodingAESKey, introdúcelos aquí y configura la URL de abajo.',
    ip: 'Añade la IP pública de este servidor a las IP de confianza de la aplicación, o las llamadas fallarán con 60020.',
  },
  form: {
    corpId: 'Corp ID',
    appSecret: 'Secret de la aplicación',
    secretHint: 'Se guarda cifrado; no se vuelve a mostrar.',
    callbackToken: 'Token de devolución de llamada',
    encodingAesKey: 'EncodingAESKey',
    callbackHint:
      'Como en la configuración de recepción por API de la aplicación; se guarda cifrado.',
    callbackUrl: 'URL de devolución de llamada',
    callbackUrlHint:
      'Una vez guardada, WeCom envía por POST a /api/connections/{ID de la conexión}/webhook. WeCom también comprueba la dirección con una petición GET, que esta dirección no responde: la aplicación que conecta WeCom le da una dirección propia que la responde.',
  },
};

export default esES;
