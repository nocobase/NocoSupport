# Languages

The pages come in twelve languages, the same twelve as NocoCRM and the plugins: English (`en-US`), Simplified Chinese (`zh-CN`), Traditional Chinese for Taiwan (`zh-TW`), Japanese (`ja-JP`), Korean (`ko-KR`), Spanish for Spain (`es-ES`), Brazilian Portuguese (`pt-BR`), French (`fr-FR`), German (`de-DE`), Vietnamese (`vi-VN`), Indonesian (`id-ID`) and Russian (`ru-RU`). `client/locales/index.ts` and `server/locales/index.ts` list them.

## Where each language's words live

- `client/locales/<tag>.ts`: the application's own copy, the same keys as `en-US.ts`, typed `AppResource`. It spreads the template's copy, as `en-US.ts` does.
- `client/locales/template/<tag>.ts`: the template's copy (`client/locales/system/en-US.ts`: the shell, sign-in, Settings and the Database Explorer). The template ships only English, Chinese and, since 3.0.0-beta.13, Japanese. These files are the application's own, taken from NocoCRM's translation of the same copy, and a template upgrade leaves them alone; the Japanese one stays in place of the template's `client/locales/system/ja-JP.ts`, so leave that file and the other `ja-JP.ts` files the template adds out when upgrading. An upgrade that adds template keys fails the type check here until they are translated.
- `server/locales/<tag>.ts`: the server's words (in-app notification titles and the channel notifications' test message), typed `AppServerResource`.
- `client/extensions/nocobase-file-component-ui/locales/<tag>.ts`: the file components' words.
- The inbox's and User management's words are their plugins', which ship all twelve languages; reword one with an `overrides` block for the plugin.
- Dates and calendars follow the viewer's language through `dateLocaleOf` (`client/hooks/use-date-locale.ts`); never pick a date-fns locale by `locale.startsWith('zh')`.
- The language menu names Chinese by script and Indonesian as Bahasa Indonesia (`client/layouts/components/locale-label.ts`); every other language keeps the framework's name.

## Adding or changing words

A key added to `en-US.ts` is added to every language in the same change: the type check fails for each language that lacks it. Write it in English and Chinese as before, then in the other ten, keeping each language's terms (read the neighbouring keys of the same file for the term a concept already has). Changing an English or Chinese string's meaning changes the other ten too.

`tests/client/app-locales.test.ts` checks that each language has English's keys and `{{placeholders}}`, no empty words, and that every Russian plural has its `_few` and `_many` forms, equal to its `_other`: Russian counts in four forms, the copy in two, and i18next shows English for a form it does not find.

Customer-facing words — acknowledgements, automatic replies, the help center's mail — follow the team's working language and the customer's, not the interface's, and are not part of these files.
