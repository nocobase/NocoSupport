import type { StudioResource } from './en-US.js';

const ptBR: StudioResource = {
  connection: {
    title: 'NocoBase Studio',
    description:
      'Issues do NocoBase Studio que os registros podem acompanhar: o título, a descrição e o estado de cada uma são lidos do Studio a cada poucos minutos, já que o Studio não envia webhooks.',
  },
  capabilities: {
    issues: 'Acompanhar issues e abrir novas em um projeto.',
  },
  setup: {
    key: 'No Studio, crie uma chave de API em Settings › API keys. A chave de uma pessoa abre issues em nome dessa pessoa; uma chave de organização precisa de um responsável padrão abaixo.',
    server:
      'Informe o endereço do servidor do Studio com o caminho da aplicação, como studio.example.com/main.',
    owner:
      'Opcionalmente, indique o usuário do Studio responsável por uma nova issue quando a pessoa a quem ela se destina não tiver uma conta no Studio com o mesmo e-mail.',
    save: 'Salve; Testar pergunta ao servidor de quem é a chave.',
  },
  form: {
    server: 'Endereço do servidor',
    serverHint:
      'A origem e o caminho da aplicação, sob o qual ficam as páginas e a API do Studio.',
    serverInvalid:
      'Informe o endereço do servidor, como studio.example.com/main.',
    token: 'Chave de API',
    tokenHint: 'Guardada criptografada; nunca é exibida novamente.',
    defaultOwner: 'Responsável padrão',
    defaultOwnerHint:
      'Um ID de usuário do Studio. Se ficar vazio, uma nova issue pertence à pessoa cujo e-mail corresponde ou, caso contrário, à pessoa da própria chave.',
  },
};

export default ptBR;
