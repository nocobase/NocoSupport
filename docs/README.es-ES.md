<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="images/nocosupport-logo-dark.svg">
    <img src="images/nocosupport-logo.svg" width="240" alt="NocoSupport">
  </picture>
</h1>

<p align="center"><strong>El sistema de tickets para personas y agentes.</strong></p>

<p align="center">Soporte al cliente B2B de código abierto · Construido sobre NocoBase</p>

<p align="center">
  <a href="../LICENSE.txt"><img src="https://img.shields.io/badge/license-NocoBase-blue" alt="NocoBase License"></a>
  <a href="https://www.nocobase.com"><img src="https://img.shields.io/badge/built%20on-NocoBase-1f6feb" alt="Built on NocoBase"></a>
</p>

<p align="center">
  <a href="../README.MD">English</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ja-JP.md">日本語</a> · <a href="README.ko-KR.md">한국어</a> · <a href="README.de-DE.md">Deutsch</a> · <a href="README.fr-FR.md">Français</a> · <strong>Español</strong> · <a href="README.pt-BR.md">Português</a> · <a href="README.ru-RU.md">Русский</a> · <a href="README.id-ID.md">Bahasa Indonesia</a> · <a href="README.vi-VN.md">Tiếng Việt</a>
</p>

NocoSupport es un sistema de soporte al cliente de código abierto para empresas cuyos clientes son empresas, construido sobre [NocoBase](https://www.nocobase.com). Los tickets llegan por correo, por el portal de tickets para clientes, por el formulario web, desde los propios sistemas de tus clientes y por las apps de chat que ya usan. Los agentes los clasifican, investigan cada uno y redactan las respuestas. Tu equipo decide qué se envía, y las condiciones de servicio de cada cliente marcan los plazos.

https://github.com/user-attachments/assets/c5e7e31d-e349-40a1-9893-208dee7a2ec1

## Funcionalidades

- **Todos los canales en una sola cronología.** Buzones de soporte (Gmail, Microsoft 365 o cualquier servidor IMAP/SMTP), un portal de tickets para clientes integrado, un formulario web, una API para los propios sistemas de tus clientes, y los grupos y chats de Slack, Discord, Microsoft Teams, WhatsApp, Feishu / Lark y WeChat Customer Service. Cada grupo o chat está vinculado a una empresa; cada mensaje llega a la cronología del ticket, y las respuestas vuelven por donde vinieron.
- **Clasificación al llegar.** Un ticket nuevo recibe etiquetas y prioridad, se le fija el SLA y va a la persona adecuada según tus reglas de asignación. Los tickets sobre un mismo problema se agrupan, para que una sola respuesta llegue a todos.
- **Investigado antes de que nadie lo abra.** Un agente lee el ticket, tu base de conocimiento, los tickets similares y, donde lo permitas, tus repositorios de GitHub, y deja una nota con lo que encontró y sus fuentes.
- **Resumen y siguiente paso.** Cada ticket se abre con de qué trata hasta ahora y lo único que hay que hacer a continuación, y se mantiene al día a medida que avanza la conversación.
- **Respuestas redactadas con tu conocimiento.** Un borrador cita los artículos que usó, y nada se envía hasta que alguien lo envía. Activa las respuestas automáticas para las preguntas que tu base de conocimiento ya responde. Mensajes y respuestas se traducen en ambos sentidos, para que cada cliente reciba la respuesta en su idioma.
- **Condiciones de servicio que marcan los plazos.** Un catálogo de servicios recoge cada servicio con su horario de atención y sus objetivos de primera respuesta, siguiente respuesta y resolución por prioridad. Los servicios de una empresa siguen sus periodos de vigencia, los vencimientos de cada ticket salen de ellos, y hay avisos antes de un incumplimiento.
- **Trabajo más allá del ticket.** Tareas para compañeros, aprobaciones y enlaces que siguen issues en GitHub, Linear, Jira y NocoBase Studio: un ticket espera lo que necesita y se reanuda cuando está hecho. Los tickets nuevos, vencidos y sin asignar se envían a los canales de chat de tu equipo.
- **Conocimiento que crece.** Escribe artículos, importa la documentación de tu producto y publica un centro de ayuda para tus clientes. Los análisis semanales resumen lo que preguntaron los clientes, y las lagunas de conocimiento muestran lo que los agentes no supieron responder.
- **Personalizable.** El método de cada agente es una habilidad que puedes leer y editar, con evaluaciones que muestran cómo le va con casos reales. Los flujos de trabajo, roles y permisos los configuras tú, y el código es abierto, así que un agente de programación puede cambiar el resto.
- **Autoalojado.** Tus datos se quedan en tus servidores, con los modelos que elijas: DeepSeek, OpenAI, Claude, Gemini, Qwen y más. 12 idiomas de interfaz.

## Inicio rápido

### 1. Instalar

**Con Docker.** Un solo comando, en Linux, macOS o Windows (en WSL) con Docker instalado. Ejecuta NocoSupport con PostgreSQL y lo guarda todo en `~/.nocosupport`:

```bash
curl -fsSL https://raw.githubusercontent.com/nocobase/NocoSupport/main/scripts/get-nocosupport/install.sh | sh
```

Para probarlo con los datos de ejemplo:

```bash
curl -fsSL https://raw.githubusercontent.com/nocobase/NocoSupport/main/scripts/get-nocosupport/install.sh | sh -s -- --sample-data
```

Las demás opciones también van después de `sh -s --`. Al volver a ejecutar el comando se pasa a la última versión, con una copia de seguridad previa de los datos; `--help` muestra las demás opciones. El instalador está en inglés (o en chino simplificado con `--lang zh-CN`) y NocoSupport empieza en ese idioma; cada persona puede cambiar al español en el menú de su cuenta.

**Con un agente de programación.** La forma más sencilla de obtener el código fuente. Abre Claude Code, Codex o Cursor en la carpeta donde irá NocoSupport y dale una de estas instrucciones.

Para probarlo con los datos de ejemplo:

```text
Instala NocoSupport desde https://github.com/nocobase/NocoSupport e inícialo con los datos de ejemplo, siguiendo su AGENTS.md y su README. Los datos de ejemplo no existen en español: deja el inglés como idioma predeterminado.
```

Para usarlo de verdad, en una base de datos nueva sin datos de ejemplo:

```text
Instala NocoSupport desde https://github.com/nocobase/NocoSupport, pon el español como idioma predeterminado e inícialo sin los datos de ejemplo, siguiendo su AGENTS.md y su README.
```

**A mano.** Necesitas Node.js 24 o posterior y pnpm 11 (`corepack enable`). Los datos van por defecto a un archivo SQLite; PostgreSQL y MySQL también funcionan.

```bash
git clone https://github.com/nocobase/NocoSupport.git
cd NocoSupport
pnpm install
pnpm nocobase config init --dialect sqlite
APP_SAMPLE_DATA=true pnpm dev
```

El idioma predeterminado es el inglés. Para usar español, ejecuta `pnpm nocobase config set i18n.defaultLocale=es-ES` antes del primer `pnpm dev`. Cada persona también puede cambiar su propio idioma en el menú de la cuenta.

`APP_SAMPLE_DATA=true` añade los datos de ejemplo en el primer arranque: el equipo de soporte de un fabricante de software con sus empresas cliente y contactos, servicios, tickets de todos los canales, tareas, aprobaciones y artículos de conocimiento, además de conexiones de demostración a las apps de chat que nunca llegan a las plataformas reales. Están en chino simplificado cuando el idioma predeterminado es el chino, y en inglés en otro caso. Se añaden una sola vez y los arranques posteriores los dejan como están; cuando empieces de verdad, arranca sin la variable con una base de datos nueva.

### 2. Iniciar sesión

Con Docker, abre la dirección que muestra el instalador al terminar e inicia sesión con la cuenta y la contraseña que indica. Si no, abre la dirección `Local:` que muestra `pnpm dev`, normalmente `http://127.0.0.1:13000/main/`, e inicia sesión como `nocobase` con la contraseña `admin123`. Cambia la contraseña antes de que nadie más pueda acceder a la aplicación.

### 3. Configurar un modelo de IA

Añade un servicio de modelos con su clave en **Configuración del sistema → AI → Modelos**, por ejemplo DeepSeek, OpenAI, Claude, Gemini o Qwen. Los agentes lo necesitan; todo lo demás funciona sin él.

La [documentación de NocoSupport](https://docs.nocobase.com/apps/support/) (en inglés) explica los tickets, los clientes y sus servicios, los canales, la base de conocimiento, los agentes y los ajustes. Para usarlo de verdad, consulta [Deploy with Docker](https://docs.nocobase.com/apps/support/docker) (las opciones del instalador, el acceso desde otros equipos, la actualización y la desinstalación) o [Deploy from the source code](https://docs.nocobase.com/apps/support/deploy-from-source); para cambiar el código, consulta [Developing NocoSupport](development.md) (en inglés).

## Licencia

NocoSupport está construido sobre NocoBase y se publica bajo la [licencia NocoBase](../LICENSE.txt).
