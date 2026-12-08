<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/nocosupport-logo-dark.svg">
    <img src="docs/images/nocosupport-logo.svg" width="240" alt="NocoSupport">
  </picture>
</h1>

<p align="center"><strong>The support ticketing system built for humans and agents.</strong></p>

<p align="center">Open-source B2B customer support · Built on NocoBase</p>

<p align="center">
  <a href="LICENSE.txt"><img src="https://img.shields.io/badge/license-NocoBase-blue" alt="NocoBase License"></a>
  <a href="https://www.nocobase.com"><img src="https://img.shields.io/badge/built%20on-NocoBase-1f6feb" alt="Built on NocoBase"></a>
</p>

<p align="center">
  <strong>English</strong> · <a href="docs/README.zh-CN.md">简体中文</a>
</p>

NocoSupport is an open-source customer support system for companies whose customers are businesses, built on [NocoBase](https://www.nocobase.com). Tickets come in from email, the customer portal, the web form, your customers' own systems and the chat apps they already use. Agents sort them, look into each one, and draft the replies. Your team decides what goes out, and each customer's service terms set the clock.

## Features

- **Every channel on one timeline.** Support mailboxes (Gmail, Microsoft 365 or any IMAP/SMTP server), a customer portal, a web form, an API for your customers' own systems, and the groups and chats of Feishu / Lark, Slack, Discord, Microsoft Teams, WeChat and WhatsApp. Each group or chat is bound to a company; each message lands on the ticket's timeline, and replies go back the way they came.
- **Triage on arrival.** A new ticket is tagged and prioritized, its SLA is set, and it goes to the right person by your assignment rules. Tickets about the same problem are grouped, so one answer reaches all of them.
- **An investigation before anyone opens it.** An agent reads the ticket, your knowledge base, similar tickets and, where you allow it, your GitHub repositories, and leaves a note with what it found and its sources.
- **Summary and next step.** Every ticket opens with what it is about so far and the one thing to do next, kept up to date as the conversation goes on.
- **Replies drafted from your knowledge.** A draft cites the articles it used, and nothing goes out until someone sends it. Turn on automatic replies for the questions your knowledge base already answers. Messages and replies are translated both ways, so each customer is answered in their language.
- **Service terms that set the clock.** A service catalog holds each service with its working hours and its first response, next response and resolution targets by priority. A company's services follow their terms, and each ticket's due times come from them, with warnings before a breach.
- **Work beyond the ticket.** Tasks for colleagues, approvals, and links that follow issues on GitHub, Linear, Jira and NocoBase Studio: a ticket waits for what it needs and resumes when it is done. New, overdue and unassigned tickets are pushed to your team's chat channels.
- **Knowledge that grows.** Write articles, read in your product documentation, and publish a help center for customers. Weekly insights sum up what customers asked about, and knowledge gaps show what the agents could not answer.
- **Customizable.** Each agent's method is a skill you can read and edit, with evaluations that show how it does on real cases. Workflows, roles and permissions are yours to configure, and the source is open, so a coding agent can change the rest.
- **Self-hosted.** Your data stays on your servers, with the models of your choice: DeepSeek, OpenAI, Claude, Gemini, Qwen and more. 12 interface languages.

## Quick start

### 1. Install

**With a coding agent.** The easiest way. Open Claude Code, Codex or Cursor where NocoSupport should go, and give it this:

```text
Install NocoSupport from https://github.com/nocobase/NocoSupport and start it, following its AGENTS.md and README.
```

**By hand.** You need Node.js 24 or later and pnpm 11 (`corepack enable`). The data goes into a SQLite file by default; PostgreSQL and MySQL work too.

```bash
git clone https://github.com/nocobase/NocoSupport.git
cd NocoSupport
pnpm install
pnpm nocobase config init --dialect sqlite
pnpm dev
```

The default language is English. To make it Simplified Chinese, run `pnpm nocobase config set i18n.defaultLocale=zh-CN` before the first `pnpm dev`. Each person can also switch their own language in the account menu.

### 2. Sign in

Open the `Local:` address `pnpm dev` prints, normally `http://127.0.0.1:13000/main/`, and sign in as `nocobase` with the password `admin123`. Change the password before anyone else can reach the application.

### 3. Import the demo data

Open **System settings → Demo data**. It brings a software vendor's support team with its customer companies and contacts, services, tickets from every channel, tasks, approvals and knowledge articles, plus demo connections to the chat apps that never reach the real platforms. The story is written in Chinese for now. Remove it there when you start for real.

### 4. Set up an AI model

Add a model service with its key in **System settings → AI → Models**, such as DeepSeek, OpenAI, Claude, Gemini or Qwen. The agents need it; everything else works without it.

How each channel connects: [mail](docs/support-mail.md), [web form](docs/support-web-form.md), [API](docs/support-api.md), [Feishu / Lark](docs/support-feishu.md), [Slack](docs/support-slack.md), [Discord](docs/support-discord.md), [Microsoft Teams](docs/support-teams.md), [WeChat](docs/support-wechat.md) and [WhatsApp](docs/support-whatsapp.md), with [what each chat channel keeps in step](docs/support-chat-capabilities.md).

For configuration, deployment and development, see [Developing NocoSupport](docs/development.md).

## License

NocoSupport is built on NocoBase and released under the [NocoBase License](LICENSE.txt).
