<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="images/nocosupport-logo-dark.svg">
    <img src="images/nocosupport-logo.svg" width="240" alt="NocoSupport">
  </picture>
</h1>

<p align="center"><strong>Das Support-Ticketsystem für Menschen und Agenten.</strong></p>

<p align="center">Open-Source-Kundensupport für B2B · Gebaut auf NocoBase</p>

<p align="center">
  <a href="../LICENSE.txt"><img src="https://img.shields.io/badge/license-NocoBase-blue" alt="NocoBase License"></a>
  <a href="https://www.nocobase.com"><img src="https://img.shields.io/badge/built%20on-NocoBase-1f6feb" alt="Built on NocoBase"></a>
</p>

<p align="center">
  <a href="../README.MD">English</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ja-JP.md">日本語</a> · <a href="README.ko-KR.md">한국어</a> · <strong>Deutsch</strong> · <a href="README.fr-FR.md">Français</a> · <a href="README.es-ES.md">Español</a> · <a href="README.pt-BR.md">Português</a> · <a href="README.ru-RU.md">Русский</a> · <a href="README.id-ID.md">Bahasa Indonesia</a> · <a href="README.vi-VN.md">Tiếng Việt</a>
</p>

NocoSupport ist ein Open-Source-Kundensupportsystem für Unternehmen, deren Kunden Unternehmen sind, gebaut auf [NocoBase](https://www.nocobase.com). Tickets kommen per E-Mail, über das Ticketportal für Kunden, das Webformular, die eigenen Systeme Ihrer Kunden und die Chat-Apps, die sie ohnehin nutzen. Agenten sortieren sie, gehen jedem einzelnen nach und entwerfen die Antworten. Ihr Team entscheidet, was hinausgeht, und die Leistungsbedingungen jedes Kunden bestimmen die Fristen.

https://github.com/user-attachments/assets/197b5c5b-7809-4066-afc0-4ac3d91df31f

## Funktionen

- **Alle Kanäle auf einer Zeitleiste.** Support-Postfächer (Gmail, Microsoft 365 oder jeder IMAP/SMTP-Server), ein eingebautes Ticketportal für Kunden, ein Webformular, eine API für die eigenen Systeme Ihrer Kunden sowie Gruppen und Chats in Slack, Discord, Microsoft Teams, WhatsApp, Feishu / Lark und WeChat Customer Service. Jede Gruppe und jeder Chat ist einem Unternehmen zugeordnet; jede Nachricht landet auf der Zeitleiste des Tickets, und Antworten gehen den Weg zurück, auf dem sie kamen.
- **Triage beim Eingang.** Ein neues Ticket wird verschlagwortet und priorisiert, sein SLA wird gesetzt, und es geht nach Ihren Zuweisungsregeln an die richtige Person. Tickets zum selben Problem werden gruppiert, sodass eine Antwort sie alle erreicht.
- **Recherchiert, bevor jemand es öffnet.** Ein Agent liest das Ticket, Ihre Wissensdatenbank, ähnliche Tickets und, wo Sie es erlauben, Ihre GitHub-Repositorys, und hinterlässt eine Notiz mit seinen Ergebnissen und Quellen.
- **Zusammenfassung und nächster Schritt.** Jedes Ticket öffnet mit dem bisherigen Stand und dem einen, was als Nächstes zu tun ist, und bleibt aktuell, während das Gespräch weitergeht.
- **Antworten aus Ihrem Wissen.** Ein Entwurf nennt die Artikel, die er verwendet hat, und nichts geht hinaus, bevor jemand es sendet. Für Fragen, die Ihre Wissensdatenbank schon beantwortet, lassen sich automatische Antworten einschalten. Nachrichten und Antworten werden in beide Richtungen übersetzt, sodass jeder Kunde in seiner Sprache Antwort bekommt.
- **Leistungsbedingungen bestimmen die Fristen.** Ein Leistungskatalog enthält jede Leistung mit ihren Servicezeiten und ihren Zielen für Erstreaktion, Folgereaktion und Lösung je Priorität. Die Leistungen eines Unternehmens folgen ihren Laufzeiten, die Fälligkeiten jedes Tickets ergeben sich daraus, und vor einer Verletzung kommt eine Warnung.
- **Arbeit über das Ticket hinaus.** Aufgaben für Kollegen, Genehmigungen und Verknüpfungen, die Issues auf GitHub, Linear, Jira und NocoBase Studio folgen: Ein Ticket wartet auf das, was es braucht, und geht weiter, sobald es erledigt ist. Neue, überfällige und nicht zugewiesene Tickets werden in die Chat-Kanäle Ihres Teams gemeldet.
- **Wissen, das wächst.** Schreiben Sie Artikel, lesen Sie Ihre Produktdokumentation ein und veröffentlichen Sie ein Hilfecenter für Kunden. Wöchentliche Auswertungen fassen zusammen, wonach Kunden gefragt haben, und Wissenslücken zeigen, was die Agenten nicht beantworten konnten.
- **Anpassbar.** Wie ein Agent vorgeht, ist ein Skill, den Sie lesen und bearbeiten können, mit Evaluierungen, die zeigen, wie er sich an echten Fällen schlägt. Workflows, Rollen und Berechtigungen konfigurieren Sie selbst, und der Quellcode ist offen, den Rest ändert ein Coding-Agent.
- **Selbst gehostet.** Ihre Daten bleiben auf Ihren Servern, mit den Modellen Ihrer Wahl: DeepSeek, OpenAI, Claude, Gemini, Qwen und weitere. 12 Oberflächensprachen.

## Schnellstart

### 1. Installieren

**Mit Docker.** Ein Befehl, unter Linux, macOS oder Windows (in WSL) mit installiertem Docker. Er startet NocoSupport mit PostgreSQL und legt alles in `~/.nocosupport` ab:

```bash
curl -fsSL https://raw.githubusercontent.com/nocobase/NocoSupport/main/scripts/get-nocosupport/install.sh | sh
```

Zum Ausprobieren mit den Beispieldaten:

```bash
curl -fsSL https://raw.githubusercontent.com/nocobase/NocoSupport/main/scripts/get-nocosupport/install.sh | sh -s -- --sample-data
```

Weitere Optionen kommen ebenfalls hinter `sh -s --`. Den Befehl erneut auszuführen aktualisiert auf die neueste Version und sichert vorher die Daten; `--help` zeigt die übrigen Optionen. Das Installationsprogramm spricht Englisch (oder mit `--lang zh-CN` vereinfachtes Chinesisch), und NocoSupport startet in dieser Sprache; jede Person kann im Kontomenü auf Deutsch umstellen.

**Mit einem Coding-Agenten.** Der einfachste Weg zum Quellcode. Öffnen Sie Claude Code, Codex oder Cursor im Ordner, in den NocoSupport soll, und geben Sie ihm eine dieser Anweisungen.

Zum Ausprobieren mit den Beispieldaten:

```text
Installiere NocoSupport von https://github.com/nocobase/NocoSupport und starte es mit den Beispieldaten. Die Beispieldaten gibt es nicht auf Deutsch, lass daher Englisch als Standardsprache. Folge dabei seiner AGENTS.md und README.
```

Für den echten Einsatz, auf einer neuen Datenbank ohne Beispieldaten:

```text
Installiere NocoSupport von https://github.com/nocobase/NocoSupport, stelle Deutsch als Standardsprache ein und starte es ohne die Beispieldaten. Folge dabei seiner AGENTS.md und README.
```

**Von Hand.** Sie brauchen Node.js 24 oder neuer und pnpm 11 (`corepack enable`). Die Daten liegen standardmäßig in einer SQLite-Datei; PostgreSQL und MySQL funktionieren ebenfalls.

```bash
git clone https://github.com/nocobase/NocoSupport.git
cd NocoSupport
pnpm install
pnpm nocobase config init --dialect sqlite
APP_SAMPLE_DATA=true pnpm dev
```

Die Standardsprache ist Englisch. Um Deutsch einzustellen, führen Sie vor dem ersten `pnpm dev` den Befehl `pnpm nocobase config set i18n.defaultLocale=de-DE` aus. Jede Person kann ihre eigene Sprache außerdem im Kontomenü wechseln.

`APP_SAMPLE_DATA=true` fügt beim ersten Start die Beispieldaten hinzu: das Support-Team eines Softwareherstellers mit seinen Kundenunternehmen und Kontakten, Services, Tickets aus allen Kanälen, Aufgaben, Genehmigungen und Wissensartikeln sowie Demo-Verbindungen zu den Chat-Apps, die die echten Plattformen nie erreichen. Ist die Standardsprache Chinesisch, sind sie in vereinfachtem Chinesisch, sonst auf Englisch. Sie werden einmal hinzugefügt, spätere Starts lassen sie unverändert; für den echten Betrieb starten Sie ohne die Variable mit einer neuen Datenbank.

### 2. Anmelden

Mit Docker öffnen Sie die Adresse, die das Installationsprogramm am Ende ausgibt, und melden sich mit dem angezeigten Konto und Passwort an. Sonst öffnen Sie die `Local:`-Adresse, die `pnpm dev` ausgibt, normalerweise `http://127.0.0.1:13000/main/`, und melden Sie sich als `nocobase` mit dem Passwort `admin123` an. Ändern Sie das Passwort, bevor andere die Anwendung erreichen können.

### 3. Ein KI-Modell einrichten

Fügen Sie unter **Systemeinstellungen → AI → Modelle** einen Modelldienst mit seinem Schlüssel hinzu, etwa DeepSeek, OpenAI, Claude, Gemini oder Qwen. Die Agenten brauchen ihn; alles andere funktioniert ohne.

Die [NocoSupport-Dokumentation](https://docs.nocobase.com/apps/support/) (Englisch) beschreibt Tickets, Kunden und ihre Leistungen, die Kanäle, die Wissensdatenbank, die Agenten und die Einstellungen. Für den echten Betrieb siehe [Deploy with Docker](https://docs.nocobase.com/apps/support/docker) (Optionen des Installationsprogramms, Zugriff von anderen Computern, Aktualisieren und Entfernen) oder [Deploy from the source code](https://docs.nocobase.com/apps/support/deploy-from-source); um den Code zu ändern, siehe [Developing NocoSupport](development.md) (Englisch).

## Lizenz

NocoSupport ist auf NocoBase gebaut und unter der [NocoBase-Lizenz](../LICENSE.txt) veröffentlicht.
