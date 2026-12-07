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
      'Opcionalmente, indique el usuario de Studio responsable de una nueva incidencia cuando la persona a la que corresponde no tenga una cuenta de Studio con el mismo correo electrónico.',
    save: 'Guarde; Probar pregunta al servidor a quién pertenece la clave.',
  },
  form: {
    server: 'Dirección del servidor',
    serverHint:
      'El origen y la ruta de la aplicación, bajo la cual están las páginas y la API de Studio.',
    serverInvalid:
      'Escriba la dirección del servidor, por ejemplo studio.example.com/main.',
    token: 'Clave de API',
    tokenHint: 'Se guarda cifrada; nunca se vuelve a mostrar.',
    defaultOwner: 'Responsable predeterminado',
    defaultOwnerHint:
      'Un ID de usuario de Studio. Si se deja vacío, una nueva incidencia pertenece a la persona cuyo correo coincide o, si no, a la persona de la propia clave.',
  },
};

export default esES;
