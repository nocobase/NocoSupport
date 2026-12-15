<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="images/nocosupport-logo-dark.svg">
    <img src="images/nocosupport-logo.svg" width="240" alt="NocoSupport">
  </picture>
</h1>

<p align="center"><strong>O sistema de tickets para pessoas e agentes.</strong></p>

<p align="center">Suporte ao cliente B2B de código aberto · Construído sobre o NocoBase</p>

<p align="center">
  <a href="../LICENSE.txt"><img src="https://img.shields.io/badge/license-NocoBase-blue" alt="NocoBase License"></a>
  <a href="https://www.nocobase.com"><img src="https://img.shields.io/badge/built%20on-NocoBase-1f6feb" alt="Built on NocoBase"></a>
</p>

<p align="center">
  <a href="../README.MD">English</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ja-JP.md">日本語</a> · <a href="README.ko-KR.md">한국어</a> · <a href="README.de-DE.md">Deutsch</a> · <a href="README.fr-FR.md">Français</a> · <a href="README.es-ES.md">Español</a> · <strong>Português</strong> · <a href="README.ru-RU.md">Русский</a> · <a href="README.id-ID.md">Bahasa Indonesia</a> · <a href="README.vi-VN.md">Tiếng Việt</a>
</p>

O NocoSupport é um sistema de suporte ao cliente de código aberto para empresas cujos clientes são empresas, construído sobre o [NocoBase](https://www.nocobase.com). Os tickets chegam por e-mail, pelo portal de tickets do cliente, pelo formulário web, pelos próprios sistemas dos seus clientes e pelos apps de chat que eles já usam. Os agentes fazem a triagem, investigam cada um e redigem as respostas. Sua equipe decide o que é enviado, e os termos de serviço de cada cliente definem os prazos.

https://github.com/user-attachments/assets/81524fe5-c5ae-480c-ace7-43072c6dbcab

## Recursos

- **Todos os canais em uma só linha do tempo.** Caixas de suporte (Gmail, Microsoft 365 ou qualquer servidor IMAP/SMTP), um portal de tickets do cliente integrado, um formulário web, uma API para os próprios sistemas dos seus clientes, e os grupos e chats do Slack, Discord, Microsoft Teams, WhatsApp, Feishu / Lark e WeChat Customer Service. Cada grupo ou chat é vinculado a uma empresa; cada mensagem cai na linha do tempo do ticket, e as respostas voltam pelo mesmo caminho por onde vieram.
- **Triagem na chegada.** Um ticket novo recebe etiquetas e prioridade, tem seu SLA definido e vai para a pessoa certa pelas suas regras de atribuição. Tickets sobre o mesmo problema são agrupados, para que uma única resposta chegue a todos.
- **Investigado antes que alguém o abra.** Um agente lê o ticket, sua base de conhecimento, tickets semelhantes e, onde você permitir, seus repositórios do GitHub, e deixa uma nota com o que encontrou e suas fontes.
- **Resumo e próximo passo.** Todo ticket abre com o assunto até agora e a única coisa a fazer em seguida, mantidos em dia à medida que a conversa avança.
- **Respostas redigidas a partir do seu conhecimento.** Um rascunho cita os artigos que usou, e nada é enviado até que alguém envie. Ative respostas automáticas para as perguntas que sua base de conhecimento já responde. Mensagens e respostas são traduzidas nos dois sentidos, para que cada cliente seja atendido no próprio idioma.
- **Termos de serviço que definem os prazos.** Um catálogo de serviços guarda cada serviço com seu horário de atendimento e suas metas de primeira resposta, próxima resposta e resolução por prioridade. Os serviços de uma empresa seguem seus períodos de vigência, os prazos de cada ticket vêm deles, e há avisos antes de um descumprimento.
- **Trabalho além do ticket.** Tarefas para colegas, aprovações e vínculos que acompanham issues no GitHub, Linear, Jira e NocoBase Studio: um ticket espera pelo que precisa e retoma quando isso termina. Tickets novos, atrasados e não atribuídos são enviados aos canais de chat da sua equipe.
- **Conhecimento que cresce.** Escreva artigos, importe a documentação do seu produto e publique uma central de ajuda para os clientes. As análises semanais resumem o que os clientes perguntaram, e as lacunas de conhecimento mostram o que os agentes não souberam responder.
- **Personalizável.** O método de cada agente é uma habilidade que você pode ler e editar, com avaliações que mostram como ele se sai em casos reais. Fluxos de trabalho, papéis e permissões são seus para configurar, e o código é aberto, então um agente de programação pode mudar o resto.
- **Auto-hospedado.** Seus dados ficam nos seus servidores, com os modelos que você escolher: DeepSeek, OpenAI, Claude, Gemini, Qwen e outros. 12 idiomas de interface.

## Início rápido

### 1. Instalar

**Com Docker.** Um só comando, no Linux, macOS ou Windows (no WSL) com o Docker instalado. Ele roda o NocoSupport com PostgreSQL e guarda tudo em `~/.nocosupport`:

```bash
curl -fsSL https://raw.githubusercontent.com/nocobase/NocoSupport/main/scripts/get-nocosupport/install.sh | sh
```

Para experimentar com os dados de exemplo:

```bash
curl -fsSL https://raw.githubusercontent.com/nocobase/NocoSupport/main/scripts/get-nocosupport/install.sh | sh -s -- --sample-data
```

As outras opções também vão depois de `sh -s --`. Rodar o comando de novo atualiza para a versão mais recente, fazendo antes um backup dos dados; `--help` lista as outras opções. O instalador fala inglês (ou chinês simplificado com `--lang zh-CN`) e o NocoSupport começa nesse idioma; cada pessoa pode mudar para o português no menu da conta.

**Com um agente de programação.** O jeito mais fácil de obter o código-fonte. Abra o Claude Code, o Codex ou o Cursor na pasta onde o NocoSupport deve ficar e passe a ele uma destas instruções.

Para experimentar com os dados de exemplo:

```text
Instale o NocoSupport a partir de https://github.com/nocobase/NocoSupport e inicie-o com os dados de exemplo, seguindo o AGENTS.md e o README dele. Os dados de exemplo não existem em português: mantenha o inglês como idioma padrão.
```

Para usar de verdade, em um banco de dados novo sem dados de exemplo:

```text
Instale o NocoSupport a partir de https://github.com/nocobase/NocoSupport, defina o português como idioma padrão e inicie-o sem os dados de exemplo, seguindo o AGENTS.md e o README dele.
```

**Manualmente.** Você precisa do Node.js 24 ou mais recente e do pnpm 11 (`corepack enable`). Os dados vão por padrão para um arquivo SQLite; PostgreSQL e MySQL também funcionam.

```bash
git clone https://github.com/nocobase/NocoSupport.git
cd NocoSupport
pnpm install
pnpm nocobase config init --dialect sqlite
APP_SAMPLE_DATA=true pnpm dev
```

O idioma padrão é o inglês. Para usar português, execute `pnpm nocobase config set i18n.defaultLocale=pt-BR` antes do primeiro `pnpm dev`. Cada pessoa também pode trocar o próprio idioma no menu da conta.

`APP_SAMPLE_DATA=true` adiciona os dados de exemplo na primeira inicialização: a equipe de suporte de um fornecedor de software com suas empresas clientes e contatos, serviços, tickets de todos os canais, tarefas, aprovações e artigos de conhecimento, além de conexões de demonstração aos apps de chat que nunca chegam às plataformas reais. Eles ficam em chinês simplificado quando o idioma padrão é chinês, e em inglês caso contrário. São adicionados uma única vez, e as inicializações seguintes os deixam como estão; quando for usar de verdade, inicie sem a variável em um banco de dados novo.

### 2. Entrar

Com Docker, abra o endereço que o instalador exibe ao terminar e entre com a conta e a senha que ele mostra. Caso contrário, abra o endereço `Local:` que o `pnpm dev` exibe, normalmente `http://127.0.0.1:13000/main/`, e entre como `nocobase` com a senha `admin123`. Troque a senha antes que qualquer outra pessoa possa acessar a aplicação.

### 3. Configurar um modelo de IA

Adicione um serviço de modelos com sua chave em **Configurações do sistema → AI → Modelos**, como DeepSeek, OpenAI, Claude, Gemini ou Qwen. Os agentes precisam dele; todo o resto funciona sem ele.

A [documentação do NocoSupport](https://docs.nocobase.com/apps/support/) (em inglês) explica os tickets, os clientes e seus serviços, os canais, a base de conhecimento, os agentes e as configurações. Para usar de verdade, veja [Deploy with Docker](https://docs.nocobase.com/apps/support/docker) (opções do instalador, acesso de outros computadores, atualização e remoção) ou [Deploy from the source code](https://docs.nocobase.com/apps/support/deploy-from-source); para mudar o código, veja [Developing NocoSupport](development.md) (em inglês).

## Licença

O NocoSupport é construído sobre o NocoBase e distribuído sob a [Licença NocoBase](../LICENSE.txt).
