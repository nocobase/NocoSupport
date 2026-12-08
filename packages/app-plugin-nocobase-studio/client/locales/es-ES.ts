import type { StudioResource } from './en-US.js';

const esES: StudioResource = {
  connection: {
    title: 'NocoBase Studio',
    description:
      'Incidencias de NocoBase Studio que los registros pueden seguir: el título, la descripción y el estado de cada una se leen de Studio cada pocos minutos, ya que Studio no envía webhooks.',
  },
  capabilities: {
    issues: 'Seguir incidencias y abrir otras nuevas en un proyecto.',
  },
  setup: {
    key: 'En Studio, cree una clave de API en Settings › API keys. La clave de una persona abre incidencias en nombre de esa persona; una clave de organización necesita un responsable predeterminado abajo.',
    server:
      'Introduzca la dirección del servidor de Studio con la ruta de su aplicación, por ejemplo studio.example.com/main.',
    owner:
      'Opcionalmente, introduzca el ID del usuario de Studio responsable de una nueva incidencia cuando la persona a la que corresponde no tenga una cuenta de Studio con el mismo correo electrónico; si se deja vacío, la persona de la propia clave es la responsable.',
    save: 'Guarde; Probar pregunta al servidor a quién pertenece la clave.',
  },
  form: {
    server: 'Dirección del servidor',
    serverInvalid:
      'Escriba la dirección del servidor, por ejemplo studio.example.com/main.',
    token: 'Clave de API',
    defaultOwner: 'Responsable predeterminado',
  },
};

export default esES;
