<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="images/nocosupport-logo-dark.svg">
    <img src="images/nocosupport-logo.svg" width="240" alt="NocoSupport">
  </picture>
</h1>

<p align="center"><strong>人とエージェントが協働するサポートチケットシステム。</strong></p>

<p align="center">オープンソースの B2B カスタマーサポート · NocoBase で構築</p>

<p align="center">
  <a href="../LICENSE.txt"><img src="https://img.shields.io/badge/license-NocoBase-blue" alt="NocoBase License"></a>
  <a href="https://www.nocobase.com"><img src="https://img.shields.io/badge/built%20on-NocoBase-1f6feb" alt="Built on NocoBase"></a>
</p>

<p align="center">
  <a href="../README.MD">English</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · <strong>日本語</strong> · <a href="README.ko-KR.md">한국어</a> · <a href="README.de-DE.md">Deutsch</a> · <a href="README.fr-FR.md">Français</a> · <a href="README.es-ES.md">Español</a> · <a href="README.pt-BR.md">Português</a> · <a href="README.ru-RU.md">Русский</a> · <a href="README.id-ID.md">Bahasa Indonesia</a> · <a href="README.vi-VN.md">Tiếng Việt</a>
</p>

NocoSupport は [NocoBase](https://www.nocobase.com) で構築された、顧客が企業である会社のためのオープンソースのカスタマーサポートシステムです。チケットは、メール、顧客向けチケットポータル、Web フォーム、顧客自身のシステム、そして顧客が普段から使っているチャットアプリから届きます。エージェントがチケットを振り分け、一件ずつ調査し、返信を下書きします。何を送るかはチームが決め、期限は顧客ごとのサービス条件で決まります。

https://github.com/user-attachments/assets/8a005aa9-041b-43a2-a7bf-9aa7088be871

## 機能

- **すべてのチャネルを 1 本のタイムラインに。** サポート用メールボックス（Gmail、Microsoft 365、任意の IMAP/SMTP サーバー）、組み込みの顧客向けチケットポータル、Web フォーム、顧客のシステムからつなぐ API、そして Slack、Discord、Microsoft Teams、WhatsApp、Feishu / Lark、WeChat Customer Service のグループとチャット。グループやチャットはそれぞれ会社にひも付き、メッセージはすべてチケットのタイムラインに載り、返信は届いた経路で返されます。
- **届いたらすぐトリアージ。** 新しいチケットにはタグと優先度が付き、SLA が設定され、割り当てルールに従って適切な担当者に渡ります。同じ問題のチケットはまとめられ、1 つの回答ですべてに届きます。
- **誰かが開く前に調査済み。** エージェントがチケット、ナレッジベース、類似チケット、そして許可した範囲で GitHub リポジトリを読み、わかったことを出典付きのノートに残します。
- **要約と次の一手。** どのチケットも、ここまでの経緯と次にやるべきことを 1 つ示して開き、会話が進むにつれて更新されます。
- **ナレッジから返信を下書き。** 下書きは使った記事を引用し、誰かが送信するまで何も送られません。ナレッジベースですでに答えられる質問には自動返信をオンにできます。メッセージと返信は双方向に翻訳され、どの顧客にもその人の言語で答えます。
- **サービス条件が期限を決める。** サービスカタログには、各サービスの営業時間と、優先度ごとの初回応答・次回応答・解決の目標が入っています。会社のサービスはその契約期間に従い、各チケットの期限はそこから計算され、違反の前に警告が出ます。
- **チケットの外の仕事も。** 同僚へのタスク、承認、そして GitHub、Linear、Jira、NocoBase Studio の issue を追うリンク。チケットは必要なものを待ち、それが終われば再開します。新規、期限超過、未割り当てのチケットはチームのチャットチャネルに通知されます。
- **育っていくナレッジ。** 記事を書き、製品ドキュメントを取り込み、顧客向けのヘルプセンターを公開できます。週次インサイトは顧客が何を尋ねたかをまとめ、ナレッジギャップはエージェントが答えられなかったことを示します。
- **カスタマイズ可能。** 各エージェントの進め方は読んで編集できるスキルで、実際のケースでの出来を示す評価が付いています。ワークフロー、ロール、権限は自由に設定でき、ソースコードは公開されているので、それ以外はコーディングエージェントに変更させられます。
- **セルフホスト。** データは自社のサーバーに置いたまま、モデルも自由に選べます：DeepSeek、OpenAI、Claude、Gemini、Qwen など。インターフェースは 12 言語に対応しています。

## クイックスタート

### 1. インストール

**Docker でインストール。** Docker が入った Linux、macOS、Windows（WSL 内）なら、コマンド 1 つで NocoSupport を PostgreSQL と一緒に起動できます。ファイルはすべて `~/.nocosupport` に置かれます。

```bash
curl -fsSL https://raw.githubusercontent.com/nocobase/NocoSupport/main/scripts/get-nocosupport/install.sh | sh
```

サンプルデータ付きで試すには：

```bash
curl -fsSL https://raw.githubusercontent.com/nocobase/NocoSupport/main/scripts/get-nocosupport/install.sh | sh -s -- --sample-data
```

ほかのオプションも `sh -s --` の後ろに付けます。同じコマンドをもう一度実行すると、データをバックアップしてから最新リリースに更新します。その他のオプションは `--help` で確認できます。インストーラーは英語（`--lang zh-CN` なら簡体字中国語）で表示され、NocoSupport もその言語で起動します。各ユーザーはアカウントメニューで日本語に切り替えられます。

**コーディングエージェントでインストール。** ソースコードを入手するいちばん簡単な方法です。NocoSupport を置くフォルダで Claude Code、Codex または Cursor を開き、次のどちらかを伝えます。

サンプルデータ付きで試すには：

```text
https://github.com/nocobase/NocoSupport から NocoSupport をインストールし、サンプルデータ付きで起動してください。サンプルデータには日本語版がないため、既定の言語は英語のままにしてください。AGENTS.md と README に従ってください。
```

本番で使うには、サンプルデータを入れずに新しいデータベースで：

```text
https://github.com/nocobase/NocoSupport から NocoSupport をインストールし、既定の言語を日本語にして、サンプルデータなしで起動してください。AGENTS.md と README に従ってください。
```

**手動でインストール。** Node.js 24 以降と pnpm 11（`corepack enable`）が必要です。データは既定で SQLite ファイルに保存されます。PostgreSQL と MySQL も使えます。

```bash
git clone https://github.com/nocobase/NocoSupport.git
cd NocoSupport
pnpm install
pnpm nocobase config init --dialect sqlite
APP_SAMPLE_DATA=true pnpm dev
```

既定の言語は英語です。日本語にするには、最初の `pnpm dev` の前に `pnpm nocobase config set i18n.defaultLocale=ja-JP` を実行します。各ユーザーはアカウントメニューで自分の言語を切り替えることもできます。

`APP_SAMPLE_DATA=true` を付けると、最初の起動時にサンプルデータが追加されます。ソフトウェアベンダーのサポートチームと、その顧客企業と連絡先、サービス、各チャネルからのチケット、タスク、承認、ナレッジ記事、そして実際のプラットフォームには接続しないチャットアプリのデモ接続です。既定の言語が中国語なら簡体字中国語、それ以外なら英語で入ります。追加は一度だけで、以降の起動ではそのまま残ります。本番で使い始めるときは、新しいデータベースでこの変数を付けずに起動してください。

### 2. サインイン

Docker でインストールした場合は、インストーラーが最後に表示するアドレスを開き、表示されたアカウントとパスワードでサインインします。それ以外の場合は、`pnpm dev` が表示する `Local:` のアドレス（通常は `http://127.0.0.1:13000/main/`）を開き、ユーザー名 `nocobase`、パスワード `admin123` でサインインします。ほかの人がアプリケーションにアクセスできるようになる前に、パスワードを変更してください。

### 3. AI モデルを設定

**システム設定 → AI → モデル** で、DeepSeek、OpenAI、Claude、Gemini、Qwen などのモデルサービスをキーとともに追加します。エージェントに必要です。それ以外の機能はなくても動きます。

[NocoSupport のドキュメント](https://docs.nocobase.com/ja-JP/apps/support/)では、チケット、顧客とそのサービス、チャネル、ナレッジベース、Agent、設定を説明しています。本番で動かすには [Docker でデプロイする](https://docs.nocobase.com/ja-JP/apps/support/docker)（インストーラーのオプション、ほかのコンピューターからのアクセス、アップグレードと削除）または [ソースコードからデプロイする](https://docs.nocobase.com/ja-JP/apps/support/deploy-from-source) を、コードを変更するには [Developing NocoSupport](development.md)（英語）を参照してください。

## ライセンス

NocoSupport は NocoBase で構築され、[NocoBase ライセンス](../LICENSE.txt)で公開されています。
