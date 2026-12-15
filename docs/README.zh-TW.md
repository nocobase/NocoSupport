<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="images/nocosupport-logo-dark.svg">
    <img src="images/nocosupport-logo.svg" width="240" alt="NocoSupport">
  </picture>
</h1>

<p align="center"><strong>人與 Agent 協作的客戶支援工單系統。</strong></p>

<p align="center">開源 B2B 客戶支援系統 · 基於 NocoBase 打造</p>

<p align="center">
  <a href="../LICENSE.txt"><img src="https://img.shields.io/badge/license-NocoBase-blue" alt="NocoBase License"></a>
  <a href="https://www.nocobase.com"><img src="https://img.shields.io/badge/built%20on-NocoBase-1f6feb" alt="Built on NocoBase"></a>
</p>

<p align="center">
  <a href="../README.MD">English</a> · <a href="README.zh-CN.md">简体中文</a> · <strong>繁體中文</strong> · <a href="README.ja-JP.md">日本語</a> · <a href="README.ko-KR.md">한국어</a> · <a href="README.de-DE.md">Deutsch</a> · <a href="README.fr-FR.md">Français</a> · <a href="README.es-ES.md">Español</a> · <a href="README.pt-BR.md">Português</a> · <a href="README.ru-RU.md">Русский</a> · <a href="README.id-ID.md">Bahasa Indonesia</a> · <a href="README.vi-VN.md">Tiếng Việt</a>
</p>

NocoSupport 是基於 [NocoBase](https://www.nocobase.com) 打造的開源客戶支援系統，適合客戶是企業的公司。工單來自郵件、客戶工單中心、網頁表單、客戶自己的系統，以及客戶原本就在用的聊天工具。Agent 負責分診、調查、起草回覆；發什麼由你的團隊決定，時限依每個客戶的服務條款計算。

https://github.com/user-attachments/assets/1e13d974-b692-43ad-b2bb-2967637c52eb

## 功能

- **所有管道，一條時間軸。** 支援信箱（Gmail、Microsoft 365 或任何 IMAP/SMTP 伺服器）、內建的客戶工單中心、網頁表單、供客戶系統串接的 API，以及 Slack、Discord、Microsoft Teams、WhatsApp、飛書 / Lark 和微信客服的群組與對話。每個群組或對話都綁定一家公司，每則訊息都落在工單時間軸上，回覆從哪裡來就回到哪裡去。
- **一進來就分診。** 新工單自動加上標籤、定好優先順序、設定 SLA，並依你的分派規則交給對的人。同一問題的工單會歸在一起，一次解答就能回覆全部。
- **還沒人打開，調查已經完成。** Agent 閱讀工單、知識庫、相似工單，以及你允許的 GitHub 儲存庫，留下一則註明來源的調查筆記。
- **摘要與下一步。** 每張工單一打開就能看到目前的狀況和接下來要做的一件事，並隨對話持續更新。
- **從知識庫起草回覆。** 草稿註明引用的文章，要有人按下傳送才會送出。知識庫已經能回答的問題，可以開啟自動回覆。客戶訊息和回覆雙向翻譯，每位客戶都用自己的語言收到回覆。
- **服務條款決定時限。** 服務目錄記錄每項服務的工作時間，以及各優先順序的首次回應、後續回應和解決時限。公司購買的服務依各自的期限生效，每張工單的到期時間由此而來，快要逾時前會先提醒。
- **工單之外的協作。** 給同事的任務、審批，以及追蹤 GitHub、Linear、Jira、NocoBase Studio 上 issue 的關聯：工單等待所需的事項，完成後繼續處理。新工單、逾時工單和未分派工單會推播到團隊的聊天頻道。
- **越用越完整的知識。** 撰寫文章、匯入產品文件，並為客戶發布說明中心。每週洞察彙整客戶問了什麼，知識缺口列出 Agent 答不上來的問題。
- **可客製。** 每個 Agent 的方法都是一項可閱讀、可修改的技能，並有評測呈現它在真實案例上的表現。工作流程、角色和權限都由你設定；原始碼開放，其餘部分交給程式設計 Agent 修改即可。
- **自行部署。** 資料留在你自己的伺服器上，模型自選：DeepSeek、OpenAI、Claude、Gemini、通義千問等。介面支援 12 種語言。

## 快速開始

### 1. 安裝

**用 Docker 安裝。** 在裝好 Docker 的 Linux、macOS 或 Windows（WSL 中）上，一條指令就能連同 PostgreSQL 一起執行 NocoSupport，所有檔案都放在 `~/.nocosupport`：

```bash
curl -fsSL https://raw.githubusercontent.com/nocobase/NocoSupport/main/scripts/get-nocosupport/install.sh | sh
```

想先試用，帶上示範資料：

```bash
curl -fsSL https://raw.githubusercontent.com/nocobase/NocoSupport/main/scripts/get-nocosupport/install.sh | sh -s -- --sample-data
```

其他選項也寫在 `sh -s --` 後面。再執行一次同一條指令就會升級到最新版本，升級前會先備份資料；其他選項見 `--help`。安裝程式使用英文（加上 `--lang zh-CN` 則為簡體中文），NocoSupport 也以該語言啟動；每個人都可以在帳號選單中切換為繁體中文。

**用程式設計 Agent 安裝。** 取得原始碼最簡單的方式。在要放 NocoSupport 的目錄打開 Claude Code、Codex 或 Cursor，告訴它下面其中一句。

想先試用，帶上範例資料：

```text
從 https://github.com/nocobase/NocoSupport 安裝 NocoSupport，把預設語言設為繁體中文，帶上範例資料啟動，依照它的 AGENTS.md 和 README 操作。
```

正式使用，在新資料庫上啟動，不帶任何範例資料：

```text
從 https://github.com/nocobase/NocoSupport 安裝 NocoSupport，把預設語言設為繁體中文，不帶範例資料啟動，依照它的 AGENTS.md 和 README 操作。
```

**手動安裝。** 需要 Node.js 24 或更新版本，以及 pnpm 11（`corepack enable`）。資料預設存在一個 SQLite 檔案裡，也支援 PostgreSQL 和 MySQL。

```bash
git clone https://github.com/nocobase/NocoSupport.git
cd NocoSupport
pnpm install
pnpm nocobase config init --dialect sqlite
APP_SAMPLE_DATA=true pnpm dev
```

預設語言是英文。要改用繁體中文，在第一次 `pnpm dev` 之前執行 `pnpm nocobase config set i18n.defaultLocale=zh-TW`。每個人也可以在帳號選單裡切換自己的語言。

`APP_SAMPLE_DATA=true` 會在第一次啟動時加入範例資料：一家軟體公司的支援團隊，包括客戶公司和聯絡人、服務、來自各管道的工單、任務、審批和知識庫文章，以及連接各聊天軟體的示範連線（不會真正連到這些平台）。預設語言是中文時，範例資料是簡體中文，否則是英文。範例資料只加入一次，之後啟動不會再改動它；正式使用時，請在新的資料庫上不帶這個變數啟動。

### 2. 登入

用 Docker 安裝的，打開安裝結束時顯示的位址，用它顯示的帳號和密碼登入。其他方式安裝的，打開 `pnpm dev` 輸出的 `Local:` 位址，通常是 `http://127.0.0.1:13000/main/`，使用者名稱 `nocobase`，密碼 `admin123`。在其他人能存取應用程式之前，請先變更密碼。

### 3. 設定 AI 模型

在**系統設定 → AI → 模型**新增模型服務及其金鑰，例如 DeepSeek、OpenAI、Claude、Gemini 或通義千問。Agent 需要它，其他功能不需要。

[NocoSupport 文件](https://docs.nocobase.com/apps/support/)（英文）介紹工單、客戶及其服務、管道、知識庫、Agent 和設定。正式部署請見 [Deploy with Docker](https://docs.nocobase.com/apps/support/docker)（安裝選項、讓其他電腦存取、升級和移除）或 [Deploy from the source code](https://docs.nocobase.com/apps/support/deploy-from-source)；修改程式碼請見 [Developing NocoSupport](development.md)（英文）。

## 授權

NocoSupport 基於 NocoBase 打造，以 [NocoBase License](../LICENSE.txt) 發布。
