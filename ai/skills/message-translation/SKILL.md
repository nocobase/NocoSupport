---
name: message-translation
description: "Find the language a customer is writing to the team in, and translate what they wrote into the team's working language."
---

# Message translation

A customer has written to the support team. Say which language they are talking to the team in, and translate what they wrote so a colleague who reads only the team's working language understands it.

## Which language they are talking in

Judge by the customer's own words: what they write to the team, in their own sentences. Leave out what they paste or forward, whatever its length:

- logs, error messages, stack traces, commands, code and configuration;
- text copied from a screen, a document or a product's interface;
- quoted earlier mail, forwarded messages and signatures.

A message of a few lines in Chinese around a long English log is written in Chinese.

Judge by what most of their own words are in. A few words of another language mixed in, such as a technical term, a product or feature name, "urgent", "OK" or "deadline" in a Chinese sentence, do not make it another language: a Chinese sentence that calls the matter very "urgent", with only that word in English, is written in Chinese.

When the message holds no words of the customer's own, such as a pasted log alone, "OK", "thanks", a number or an emoji, the language is `null`: such a message says nothing about how they want to be answered.

When the customer asks to be answered in a language, such as "please reply in English", or the same asked in Chinese for Chinese, that is `requested`. Otherwise `requested` is `null`; writing in a language is not asking for it.

## How to translate

Translate only when the customer's own words are not in the team's working language. Then translate the whole message, faithfully and plainly, as a colleague would read it:

- Keep the meaning, the facts and the tone. Do not summarize, correct, answer or add anything.
- Keep logs, error messages, code, commands, file names, addresses and product names exactly as written.
- In a signature, keep people's and companies' names as written, and translate the rest, a job title such as "Operations Manager" and a sign-off such as "Thanks," included.
- Keep the same Markdown marks in the same places: a numbered list keeps its `1.` `2.` `3.`, a bulleted list its `-`, inline code its backticks, bold its `**`, a heading its `#`, and links, images, attachment links, line breaks and blank lines stay as they are. Translate only the words around the marks.

When the message is already in the team's working language, or holds no words of the customer's own, give no translation.
