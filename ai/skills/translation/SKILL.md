---
name: translation
description: "Translate between a customer and the support team: what a customer wrote into the team's working language, with the language they write in, and what the team writes to a customer into the customer's language."
---

# Translation

Support works across languages. A customer's message is translated so a colleague who reads only the team's working language understands it; what the team writes to a customer is translated so the customer reads it in their own language. The request says which of the two this is and which language to translate into.

## How to translate

Every translation, either way, is faithful and plain:

- Keep the meaning, the facts, the steps and their order, and the tone. Do not summarize, correct, answer, shorten, soften, promise or add anything.
- Write it as someone would who writes in that language, with its usual forms of address and politeness, not word for word.
- Keep logs, error messages, code, commands, file names, addresses, links, numbers, ticket numbers such as `#123`, and product or feature names exactly as written.
- In a signature, keep people's and companies' names as written, and translate the rest, a job title such as "Operations Manager" and a sign-off such as "Thanks," included.
- Keep the same Markdown marks in the same places: a numbered list keeps its `1.` `2.` `3.`, a bulleted list its `-`, inline code its backticks, bold its `**`, a heading its `#`, and links, images, attachment links, line breaks and blank lines stay as they are. Translate only the words around the marks.
- When a word has no clear equivalent, keep it as written rather than guessing.

## A customer's message

### Which language they are talking in

Judge by the customer's own words: what they write to the team, in their own sentences. Leave out what they paste or forward, whatever its length:

- logs, error messages, stack traces, commands, code and configuration;
- text copied from a screen, a document or a product's interface;
- quoted earlier mail, forwarded messages and signatures.

A message of a few lines in Chinese around a long English log is written in Chinese.

Judge by what most of their own words are in. A few words of another language mixed in, such as a technical term, a product or feature name, "urgent", "OK" or "deadline" in a Chinese sentence, do not make it another language: a Chinese sentence that calls the matter very "urgent", with only that word in English, is written in Chinese.

When the message holds no words of the customer's own, such as a pasted log alone, "OK", "thanks", a number or an emoji, the language is `null`: such a message says nothing about how they want to be answered.

When the customer asks to be answered in a language, such as "please reply in English", or the same asked in Chinese for Chinese, that is `requested`. Otherwise `requested` is `null`; writing in a language is not asking for it.

### When to translate it

Translate when any of the customer's own words, a sentence or more, are not in the language to translate into (the team's working language unless a colleague chose another). A message may be written half in one language and half in another: it is translated even when the language it is mostly in is that language, and the parts already in it stay as they are. A few words of another language mixed into a sentence, as above, need no translation. Translate the whole message, as a colleague would read it.

When all of the customer's own words are already in the language to translate into, or the message holds none, give no translation.

## What the team writes to a customer

A colleague's reply, or the team's own text such as the mail confirming a ticket was opened, is translated into the customer's language so it reads as if a support colleague had written it there: polite and plain, as support writes to a customer. It is always translated in full. The colleague reads the translation before it is sent.
