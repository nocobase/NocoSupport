<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="images/nocosupport-logo-dark.svg">
    <img src="images/nocosupport-logo.svg" width="240" alt="NocoSupport">
  </picture>
</h1>

<p align="center"><strong>Le ticketing support conçu pour humains et agents.</strong></p>

<p align="center">Support client B2B open source · Construit sur NocoBase</p>

<p align="center">
  <a href="../LICENSE.txt"><img src="https://img.shields.io/badge/license-NocoBase-blue" alt="NocoBase License"></a>
  <a href="https://www.nocobase.com"><img src="https://img.shields.io/badge/built%20on-NocoBase-1f6feb" alt="Built on NocoBase"></a>
</p>

<p align="center">
  <a href="../README.MD">English</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ja-JP.md">日本語</a> · <a href="README.ko-KR.md">한국어</a> · <a href="README.de-DE.md">Deutsch</a> · <strong>Français</strong> · <a href="README.es-ES.md">Español</a> · <a href="README.pt-BR.md">Português</a> · <a href="README.ru-RU.md">Русский</a> · <a href="README.id-ID.md">Bahasa Indonesia</a> · <a href="README.vi-VN.md">Tiếng Việt</a>
</p>

NocoSupport est un système de support client open source pour les entreprises dont les clients sont des entreprises, construit sur [NocoBase](https://www.nocobase.com). Les tickets arrivent par e-mail, par le portail de tickets client, par le formulaire web, depuis les propres systèmes de vos clients et par les messageries qu’ils utilisent déjà. Des agents les trient, examinent chacun d’eux et rédigent les réponses. Votre équipe décide de ce qui part, et les conditions de service de chaque client fixent les délais.

https://github.com/user-attachments/assets/f51985af-6222-426f-8ad6-2926b6d5c5cb

## Fonctionnalités

- **Tous les canaux sur une seule chronologie.** Des boîtes de support (Gmail, Microsoft 365 ou tout serveur IMAP/SMTP), un portail de tickets client intégré, un formulaire web, une API pour les propres systèmes de vos clients, et les groupes et discussions de Slack, Discord, Microsoft Teams, WhatsApp, Feishu / Lark et WeChat Customer Service. Chaque groupe ou discussion est rattaché à une entreprise ; chaque message arrive sur la chronologie du ticket, et les réponses repartent par où elles sont venues.
- **Trié dès l’arrivée.** Un nouveau ticket reçoit ses étiquettes et sa priorité, son SLA est fixé, et il va à la bonne personne selon vos règles d’assignation. Les tickets sur un même problème sont regroupés, pour qu’une seule réponse les atteigne tous.
- **Analysé avant que quiconque l’ouvre.** Un agent lit le ticket, votre base de connaissances, les tickets similaires et, si vous l’autorisez, vos dépôts GitHub, puis laisse une note avec ce qu’il a trouvé et ses sources.
- **Résumé et prochaine étape.** Chaque ticket s’ouvre sur ce dont il est question jusqu’ici et la seule chose à faire ensuite, tenus à jour au fil de la conversation.
- **Des réponses tirées de vos connaissances.** Un brouillon cite les articles qu’il a utilisés, et rien ne part tant que quelqu’un ne l’envoie pas. Activez les réponses automatiques pour les questions auxquelles votre base de connaissances répond déjà. Messages et réponses sont traduits dans les deux sens, pour que chaque client reçoive une réponse dans sa langue.
- **Des conditions de service qui fixent les délais.** Un catalogue de services décrit chaque service avec ses heures ouvrées et ses objectifs de première réponse, de réponse suivante et de résolution par priorité. Les services d’une entreprise suivent leurs périodes de validité, les échéances de chaque ticket en découlent, avec des alertes avant un dépassement.
- **Le travail au-delà du ticket.** Des tâches pour vos collègues, des approbations, et des liens qui suivent les issues sur GitHub, Linear, Jira et NocoBase Studio : un ticket attend ce dont il a besoin et reprend quand c’est fait. Les tickets nouveaux, en retard et non assignés sont poussés dans les canaux de discussion de votre équipe.
- **Des connaissances qui s’enrichissent.** Rédigez des articles, importez la documentation de votre produit et publiez un centre d’aide pour vos clients. Les analyses hebdomadaires résument ce que les clients ont demandé, et les lacunes de connaissances montrent ce à quoi les agents n’ont pas su répondre.
- **Personnalisable.** La méthode de chaque agent est une compétence que vous pouvez lire et modifier, avec des évaluations qui montrent ses résultats sur des cas réels. Workflows, rôles et permissions se configurent à votre guise, et le code est ouvert : un agent de programmation peut changer le reste.
- **Auto-hébergé.** Vos données restent sur vos serveurs, avec les modèles de votre choix : DeepSeek, OpenAI, Claude, Gemini, Qwen et d’autres. 12 langues d’interface.

## Démarrage rapide

### 1. Installer

**Avec Docker.** Une seule commande, sous Linux, macOS ou Windows (dans WSL) avec Docker installé. Elle lance NocoSupport avec PostgreSQL et range tout dans `~/.nocosupport` :

```bash
curl -fsSL https://raw.githubusercontent.com/nocobase/NocoSupport/main/scripts/get-nocosupport/install.sh | sh
```

Pour l’essayer avec les données d’exemple :

```bash
curl -fsSL https://raw.githubusercontent.com/nocobase/NocoSupport/main/scripts/get-nocosupport/install.sh | sh -s -- --sample-data
```

Les autres options se placent aussi après `sh -s --`. Relancer la commande passe à la dernière version, après une sauvegarde des données ; `--help` liste les autres options. L’installateur parle anglais (ou chinois simplifié avec `--lang zh-CN`) et NocoSupport démarre dans cette langue ; chacun peut passer au français dans le menu de son compte.

**Avec un agent de programmation.** Le plus simple pour obtenir le code source. Ouvrez Claude Code, Codex ou Cursor dans le dossier où doit aller NocoSupport, et donnez-lui l’une de ces consignes.

Pour l’essayer avec les données d’exemple :

```text
Installe NocoSupport depuis https://github.com/nocobase/NocoSupport et démarre-le avec les données d’exemple, en suivant son AGENTS.md et son README. Les données d’exemple n’existent pas en français : garde l’anglais comme langue par défaut.
```

Pour l’utiliser pour de vrai, sur une nouvelle base de données sans données d’exemple :

```text
Installe NocoSupport depuis https://github.com/nocobase/NocoSupport, mets le français comme langue par défaut et démarre-le sans les données d’exemple, en suivant son AGENTS.md et son README.
```

**À la main.** Il vous faut Node.js 24 ou plus récent et pnpm 11 (`corepack enable`). Les données vont par défaut dans un fichier SQLite ; PostgreSQL et MySQL fonctionnent aussi.

```bash
git clone https://github.com/nocobase/NocoSupport.git
cd NocoSupport
pnpm install
pnpm nocobase config init --dialect sqlite
APP_SAMPLE_DATA=true pnpm dev
```

La langue par défaut est l’anglais. Pour passer en français, exécutez `pnpm nocobase config set i18n.defaultLocale=fr-FR` avant le premier `pnpm dev`. Chacun peut aussi changer sa propre langue dans le menu du compte.

`APP_SAMPLE_DATA=true` ajoute les données d’exemple au premier démarrage : l’équipe de support d’un éditeur de logiciels avec ses entreprises clientes et leurs contacts, ses services, des tickets de tous les canaux, des tâches, des approbations et des articles de connaissance, ainsi que des connexions de démonstration aux applications de messagerie qui n’atteignent jamais les vraies plateformes. Elles sont en chinois simplifié quand la langue par défaut est le chinois, en anglais sinon. Elles sont ajoutées une seule fois et les démarrages suivants les laissent telles quelles ; pour commencer pour de bon, démarrez sans la variable sur une nouvelle base de données.

### 2. Se connecter

Avec Docker, ouvrez l’adresse qu’affiche l’installateur à la fin et connectez-vous avec le compte et le mot de passe indiqués. Sinon, ouvrez l’adresse `Local:` qu’affiche `pnpm dev`, normalement `http://127.0.0.1:13000/main/`, et connectez-vous en tant que `nocobase` avec le mot de passe `admin123`. Changez le mot de passe avant que quiconque d’autre puisse accéder à l’application.

### 3. Configurer un modèle d’IA

Ajoutez un service de modèles avec sa clé dans **Paramètres système → AI → Modèles**, par exemple DeepSeek, OpenAI, Claude, Gemini ou Qwen. Les agents en ont besoin ; tout le reste fonctionne sans.

La [documentation de NocoSupport](https://docs.nocobase.com/apps/support/) (en anglais) décrit les tickets, les clients et leurs services, les canaux, la base de connaissances, les agents et les réglages. Pour une utilisation réelle, voir [Deploy with Docker](https://docs.nocobase.com/apps/support/docker) (options de l’installateur, accès depuis d’autres ordinateurs, mise à jour et suppression) ou [Deploy from the source code](https://docs.nocobase.com/apps/support/deploy-from-source) ; pour modifier le code, voir [Developing NocoSupport](development.md) (en anglais).

## Licence

NocoSupport est construit sur NocoBase et publié sous la [licence NocoBase](../LICENSE.txt).
