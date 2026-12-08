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
      'En Recibir mensajes → Configuración de recepción por API de la aplicación, genera un Token y una EncodingAESKey e introdúcelos aquí.',
    url: 'Como URL, da a WeCom la dirección que tu aplicación ofrece para ello: WeCom comprueba la URL con una petición GET, que la dirección del webhook de abajo no responde.',
    ip: 'Añade la IP pública de este servidor a las IP de confianza de la aplicación, o las llamadas fallarán con 60020.',
  },
  form: {
    corpId: 'Corp ID',
    appSecret: 'Secret de la aplicación',
    callbackToken: 'Token de devolución de llamada',
    encodingAesKey: 'EncodingAESKey',
  },
};

export default esES;
