<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="images/nocosupport-logo-dark.svg">
    <img src="images/nocosupport-logo.svg" width="240" alt="NocoSupport">
  </picture>
</h1>

<p align="center"><strong>人和 Agent 协作的客户支持工单系统。</strong></p>

<p align="center">开源 B2B 客户支持系统 · 基于 NocoBase 构建</p>

<p align="center">
  <a href="../LICENSE.txt"><img src="https://img.shields.io/badge/license-NocoBase-blue" alt="NocoBase License"></a>
  <a href="https://www.nocobase.com"><img src="https://img.shields.io/badge/built%20on-NocoBase-1f6feb" alt="Built on NocoBase"></a>
</p>

<p align="center">
  <a href="../README.MD">English</a> · <strong>简体中文</strong> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ja-JP.md">日本語</a> · <a href="README.ko-KR.md">한국어</a> · <a href="README.de-DE.md">Deutsch</a> · <a href="README.fr-FR.md">Français</a> · <a href="README.es-ES.md">Español</a> · <a href="README.pt-BR.md">Português</a> · <a href="README.ru-RU.md">Русский</a> · <a href="README.id-ID.md">Bahasa Indonesia</a> · <a href="README.vi-VN.md">Tiếng Việt</a>
</p>

NocoSupport 是基于 [NocoBase](https://www.nocobase.com) 构建的开源客户支持系统，面向客户是企业的公司。工单来自邮件、客户工单门户、网页表单、客户自己的系统，以及客户本来就在用的聊天软件。Agent 负责分诊、调查、起草回复；发什么由你的团队决定，时限按每个客户买的服务来算。

https://github.com/user-attachments/assets/cd4bab34-f39b-4d00-85de-5d72132408ea

## 功能

- **所有渠道，一条时间线。** 支持邮箱（Gmail、Microsoft 365 或任意 IMAP/SMTP 服务器）、自带的客户工单门户、网页表单、供客户系统对接的 API，以及 Slack、Discord、Microsoft Teams、WhatsApp、飞书和微信客服的群与会话。每个群或会话绑定到一家公司，每条消息都落在工单时间线上，回复从哪来就回哪去。
- **进来就分诊。** 新工单自动打标签、定优先级、算 SLA，并按分配规则交给对的人。同一问题的工单会归到一起，一次解答就能覆盖所有相关客户。
- **还没人打开，调查已经做完。** Agent 阅读工单、知识库、相似工单，以及你授权的 GitHub 仓库，留下一条注明来源的调查笔记。
- **摘要和下一步。** 每张工单打开就能看到目前的情况和接下来该做的一件事，并随对话更新。
- **从知识库起草回复。** 草稿注明引用的文章，有人点发送才会发出。知识库已经能回答的问题，可以开启自动回复。客户消息和回复双向翻译，每个客户都用他的语言收到回复。
- **服务条款决定时限。** 服务目录里记录每项服务的工作时间，以及各优先级的首次响应、再次响应和解决时限。公司买的服务按生效期计算，每张工单的到期时间由此而来，临近超时会提前提醒。
- **工单之外的协作。** 给同事的任务、审批，以及跟踪 GitHub、Linear、Jira、NocoBase Studio 上 issue 的关联：工单等待所需的事，完成后继续。新工单、超时工单和未分配工单会推送到团队的聊天频道。
- **越用越全的知识。** 编写文章、导入产品文档，并为客户发布帮助中心。每周洞察汇总客户问了什么，知识缺口显示 Agent 答不上来的问题。
- **可定制。** 每个 Agent 的方法都是一项可阅读、可修改的技能，并有评测展示它在真实案例上的表现。工作流、角色和权限都由你配置；源码开放，其余部分交给编程 Agent 修改即可。
- **私有部署。** 数据留在你自己的服务器上，模型自选：DeepSeek、OpenAI、Claude、Gemini、通义千问等。界面支持 12 种语言。

## 快速开始

### 1. 安装

**用 Docker 安装。** 在装好 Docker 的 Linux、macOS 或 Windows（WSL 中）上，一条命令就能连同 PostgreSQL 一起运行 NocoSupport，所有文件都放在 `~/.nocosupport`：

```bash
curl -fsSL https://raw.githubusercontent.com/nocobase/NocoSupport/main/scripts/get-nocosupport/install.sh | sh -s -- --lang zh-CN
```

想先试用，带上示例数据：

```bash
curl -fsSL https://raw.githubusercontent.com/nocobase/NocoSupport/main/scripts/get-nocosupport/install.sh | sh -s -- --lang zh-CN --sample-data
```

`--lang zh-CN` 让安装提示和默认语言都用简体中文。其他选项也写在 `sh -s --` 后面：在中国大陆，加上 `--mirror registry.cn-shanghai.aliyuncs.com`，从国内的镜像仓库拉取镜像。再运行一次同一条命令就会升级到最新版本，升级前会先备份数据；全部选项见 `--help`。

**用编程 Agent 安装。** 获取源代码最省事的方式。在要放 NocoSupport 的目录打开 Claude Code、Codex 或 Cursor，告诉它下面其中一句。

想先试用，带上示例数据：

```text
从 https://github.com/nocobase/NocoSupport 安装 NocoSupport，把默认语言设为简体中文，带上示例数据启动，按照它的 AGENTS.md 和 README 操作。
```

正式使用，在新数据库上启动，不带任何示例数据：

```text
从 https://github.com/nocobase/NocoSupport 安装 NocoSupport，把默认语言设为简体中文，不带示例数据启动，按照它的 AGENTS.md 和 README 操作。
```

**手动安装。** 需要 Node.js 24 或更高版本，以及 pnpm 11（`corepack enable`）。数据默认存在一个 SQLite 文件里，也支持 PostgreSQL 和 MySQL。

```bash
git clone https://github.com/nocobase/NocoSupport.git
cd NocoSupport
pnpm install
pnpm nocobase config init --dialect sqlite
APP_SAMPLE_DATA=true pnpm dev
```

默认语言是英文。要使用简体中文，在第一次 `pnpm dev` 之前运行 `pnpm nocobase config set i18n.defaultLocale=zh-CN`。每个人也可以在账户菜单里切换自己的语言。

`APP_SAMPLE_DATA=true` 会在第一次启动时加入示例数据：一家软件公司的支持团队，包括客户公司和联系人、服务、来自各渠道的工单、任务、审批和知识库文章，以及连接各聊天软件的演示连接（不会真正连到这些平台）。默认语言是中文时，示例数据是简体中文，否则是英文。示例数据只加入一次，之后启动不会再改动它；正式使用时，请在新的数据库上不带这个变量启动。

### 2. 登录

用 Docker 安装的，打开安装结束时显示的地址，用它显示的账号和密码登录。其他方式安装的，打开 `pnpm dev` 输出的 `Local:` 地址，通常是 `http://127.0.0.1:13000/main/`，用户名 `nocobase`，密码 `admin123`。在其他人能访问之前，请先修改密码。

### 3. 配置 AI 模型

在**系统设置 → AI → 模型**里添加模型服务及其密钥，例如 DeepSeek、OpenAI、Claude、Gemini 或通义千问。Agent 需要它，其他功能不需要。

[NocoSupport 文档](https://docs.nocobase.com/zh-CN/apps/support/)介绍工单、客户及其服务、渠道、知识库、Agent 和设置。正式部署见[用 Docker 部署](https://docs.nocobase.com/zh-CN/apps/support/docker)（安装选项、让其他电脑访问、升级和卸载）或[从源码部署](https://docs.nocobase.com/zh-CN/apps/support/deploy-from-source)；修改代码见 [Developing NocoSupport](development.md)（英文）。

## 许可证

NocoSupport 基于 NocoBase 构建，以 [NocoBase License](../LICENSE.txt) 发布。
