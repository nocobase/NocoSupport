<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="images/nocosupport-logo-dark.svg">
    <img src="images/nocosupport-logo.svg" width="240" alt="NocoSupport">
  </picture>
</h1>

<p align="center"><strong>사람과 에이전트가 함께 일하는 고객 지원 티켓 시스템.</strong></p>

<p align="center">오픈소스 B2B 고객 지원 · NocoBase 기반</p>

<p align="center">
  <a href="../LICENSE.txt"><img src="https://img.shields.io/badge/license-NocoBase-blue" alt="NocoBase License"></a>
  <a href="https://www.nocobase.com"><img src="https://img.shields.io/badge/built%20on-NocoBase-1f6feb" alt="Built on NocoBase"></a>
</p>

<p align="center">
  <a href="../README.MD">English</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ja-JP.md">日本語</a> · <strong>한국어</strong> · <a href="README.de-DE.md">Deutsch</a> · <a href="README.fr-FR.md">Français</a> · <a href="README.es-ES.md">Español</a> · <a href="README.pt-BR.md">Português</a> · <a href="README.ru-RU.md">Русский</a> · <a href="README.id-ID.md">Bahasa Indonesia</a> · <a href="README.vi-VN.md">Tiếng Việt</a>
</p>

NocoSupport는 고객이 기업인 회사를 위한 오픈소스 고객 지원 시스템으로, [NocoBase](https://www.nocobase.com) 위에 만들어졌습니다. 티켓은 이메일, 고객 티켓 포털, 웹 양식, 고객사의 자체 시스템, 그리고 고객이 이미 쓰고 있는 메신저에서 들어옵니다. 에이전트가 티켓을 분류하고, 하나하나 조사하고, 답변 초안을 씁니다. 무엇을 보낼지는 팀이 정하고, 기한은 고객마다의 서비스 조건으로 정해집니다.

https://github.com/user-attachments/assets/d9880a17-de8c-4967-837c-c038c59d2717

## 기능

- **모든 채널을 하나의 타임라인에.** 지원 메일함(Gmail, Microsoft 365 또는 모든 IMAP/SMTP 서버), 내장 고객 티켓 포털, 웹 양식, 고객사 시스템을 위한 API, 그리고 Slack, Discord, Microsoft Teams, WhatsApp, Feishu / Lark, WeChat Customer Service의 그룹과 채팅. 각 그룹이나 채팅은 한 회사에 연결되고, 모든 메시지는 티켓 타임라인에 쌓이며, 답변은 들어온 길로 돌아갑니다.
- **들어오자마자 분류.** 새 티켓에는 태그와 우선순위가 붙고 SLA가 설정되며, 배정 규칙에 따라 알맞은 담당자에게 갑니다. 같은 문제의 티켓은 묶여서 한 번의 답변이 모두에게 닿습니다.
- **누가 열기 전에 조사 완료.** 에이전트가 티켓, 지식 베이스, 비슷한 티켓, 그리고 허용한 경우 GitHub 저장소를 읽고, 찾은 내용과 출처를 노트로 남깁니다.
- **요약과 다음 단계.** 모든 티켓은 지금까지의 상황과 다음에 할 일 하나를 보여 주며 열리고, 대화가 이어질수록 계속 갱신됩니다.
- **지식에서 답변 초안을.** 초안은 사용한 문서를 인용하며, 누군가 보내기 전에는 아무것도 나가지 않습니다. 지식 베이스가 이미 답할 수 있는 질문에는 자동 답변을 켤 수 있습니다. 메시지와 답변은 양방향으로 번역되어 고객마다 자신의 언어로 답을 받습니다.
- **서비스 조건이 기한을 정합니다.** 서비스 카탈로그에는 각 서비스의 근무 시간과 우선순위별 첫 응답, 다음 응답, 해결 목표가 들어 있습니다. 회사의 서비스는 계약 조건을 따르고, 각 티켓의 마감 시각은 여기서 계산되며, 위반 전에 경고가 나옵니다.
- **티켓 너머의 일.** 동료에게 맡기는 작업, 승인, 그리고 GitHub, Linear, Jira, NocoBase Studio의 이슈를 따라가는 링크. 티켓은 필요한 일을 기다렸다가 끝나면 다시 이어집니다. 새 티켓, 기한이 지난 티켓, 미배정 티켓은 팀의 채팅 채널로 푸시됩니다.
- **자라나는 지식.** 문서를 쓰고, 제품 문서를 가져오고, 고객을 위한 도움말 센터를 게시하세요. 주간 인사이트는 고객이 무엇을 물었는지 정리하고, 지식 공백은 에이전트가 답하지 못한 것을 보여 줍니다.
- **맞춤 설정.** 각 에이전트의 방법은 읽고 고칠 수 있는 스킬이며, 실제 사례에서 어떻게 하는지 보여 주는 평가가 함께 있습니다. 워크플로, 역할, 권한은 직접 구성하며, 소스가 공개되어 있어 나머지는 코딩 에이전트가 바꿀 수 있습니다.
- **셀프 호스팅.** 데이터는 자체 서버에 두고, 모델은 DeepSeek, OpenAI, Claude, Gemini, Qwen 등에서 고릅니다. 화면은 12개 언어를 지원합니다.

## 빠른 시작

### 1. 설치

**Docker로 설치.** Docker가 설치된 Linux, macOS, Windows(WSL)에서 명령 하나로 NocoSupport를 PostgreSQL과 함께 실행합니다. 모든 파일은 `~/.nocosupport`에 저장됩니다.

```bash
curl -fsSL https://raw.githubusercontent.com/nocobase/NocoSupport/main/scripts/get-nocosupport/install.sh | sh
```

샘플 데이터와 함께 체험하려면:

```bash
curl -fsSL https://raw.githubusercontent.com/nocobase/NocoSupport/main/scripts/get-nocosupport/install.sh | sh -s -- --sample-data
```

다른 옵션도 `sh -s --` 뒤에 붙입니다. 같은 명령을 다시 실행하면 데이터를 백업한 뒤 최신 릴리스로 업데이트합니다. 다른 옵션은 `--help`에서 볼 수 있습니다. 설치 프로그램은 영어(`--lang zh-CN`이면 중국어 간체)로 표시되고 NocoSupport도 그 언어로 시작합니다. 각 사용자는 계정 메뉴에서 한국어로 바꿀 수 있습니다.

**코딩 에이전트로 설치.** 소스 코드를 받는 가장 쉬운 방법입니다. NocoSupport를 둘 폴더에서 Claude Code, Codex 또는 Cursor를 열고 다음 중 하나를 말하세요.

샘플 데이터와 함께 사용해 보려면:

```text
https://github.com/nocobase/NocoSupport 에서 NocoSupport를 설치하고 샘플 데이터와 함께 시작해 줘. 샘플 데이터에는 한국어 버전이 없으니 기본 언어는 영어로 둬. AGENTS.md와 README를 따라 줘.
```

실제로 사용하려면, 샘플 데이터 없이 새 데이터베이스에서:

```text
https://github.com/nocobase/NocoSupport 에서 NocoSupport를 설치하고, 기본 언어를 한국어로 설정한 뒤 샘플 데이터 없이 시작해 줘. AGENTS.md와 README를 따라 줘.
```

**직접 설치.** Node.js 24 이상과 pnpm 11(`corepack enable`)이 필요합니다. 데이터는 기본적으로 SQLite 파일에 저장되며, PostgreSQL과 MySQL도 사용할 수 있습니다.

```bash
git clone https://github.com/nocobase/NocoSupport.git
cd NocoSupport
pnpm install
pnpm nocobase config init --dialect sqlite
APP_SAMPLE_DATA=true pnpm dev
```

기본 언어는 영어입니다. 한국어로 바꾸려면 처음 `pnpm dev`를 실행하기 전에 `pnpm nocobase config set i18n.defaultLocale=ko-KR`을 실행하세요. 각 사용자는 계정 메뉴에서 자신의 언어를 바꿀 수도 있습니다.

`APP_SAMPLE_DATA=true`를 붙이면 첫 시작 때 샘플 데이터가 추가됩니다. 소프트웨어 회사의 지원팀과 고객사 및 연락처, 서비스, 모든 채널의 티켓, 작업, 승인, 지식 문서, 그리고 실제 플랫폼에는 연결되지 않는 채팅 앱 데모 연결입니다. 기본 언어가 중국어이면 간체 중국어로, 그렇지 않으면 영어로 들어갑니다. 한 번만 추가되며 이후 시작할 때는 그대로 둡니다. 실제로 사용을 시작할 때는 새 데이터베이스에서 이 변수 없이 시작하세요.

### 2. 로그인

Docker로 설치했다면 설치 프로그램이 마지막에 출력하는 주소를 열고, 표시된 계정과 비밀번호로 로그인합니다. 그 밖의 경우에는 `pnpm dev`가 출력하는 `Local:` 주소(보통 `http://127.0.0.1:13000/main/`)를 열고 사용자 이름 `nocobase`, 비밀번호 `admin123`으로 로그인합니다. 다른 사람이 애플리케이션에 접근할 수 있기 전에 비밀번호를 바꾸세요.

### 3. AI 모델 설정

**시스템 설정 → AI → 모델**에서 DeepSeek, OpenAI, Claude, Gemini, Qwen 같은 모델 서비스를 키와 함께 추가하세요. 에이전트에 필요하며, 나머지 기능은 없어도 동작합니다.

[NocoSupport 문서](https://docs.nocobase.com/apps/support/)(영어)에서 티켓, 고객과 서비스, 채널, 지식 베이스, 에이전트, 설정을 설명합니다. 실제로 운영하려면 [Deploy with Docker](https://docs.nocobase.com/apps/support/docker)(설치 옵션, 다른 컴퓨터에서 접속, 업그레이드와 제거) 또는 [Deploy from the source code](https://docs.nocobase.com/apps/support/deploy-from-source)를, 코드를 바꾸려면 [Developing NocoSupport](development.md)(영어)를 참고하세요.

## 라이선스

NocoSupport는 NocoBase 기반으로 만들어졌으며 [NocoBase 라이선스](../LICENSE.txt)로 배포됩니다.
