import { describe, expect, it } from 'vitest';

import { wordsLanguage } from '../../server/support/im-auto-replies.js';

describe('the language some words are in, told with no model', () => {
  it.each([
    ['I have a new question', 'en-US'],
    ['I have a new question about export', 'en-US'],
    ['Hello, I cannot log in to the admin panel today', 'en-US'],
    ['The workflow does not trigger', 'en-US'],
    ['The page keeps spinning.', 'en-US'],
    ['Export fails with error 500', 'en-US'],
    ['Le tableau ne se charge pas', 'fr-FR'],
    ['Hola, no puedo iniciar sesión desde ayer', 'es-ES'],
    ['El informe no funciona', 'es-ES'],
    ['O relatório não funciona', 'pt-BR'],
    ['Der Export funktioniert nicht', 'de-DE'],
    ['Halo, saya tidak bisa login sejak kemarin', 'id-ID'],
    ['Xin chào, tôi không thể đăng nhập', 'vi-VN'],
    ['ログインできません。', 'ja-JP'],
    ['导出一直超时', 'zh-CN'],
  ])('tells %j as %s', (words, language) => {
    expect(wordsLanguage(words)).toBe(language);
  });

  // A wrong language is worse than none: too little to tell is left to what is known or asked.
  it.each(['Help!', 'Fails.', 'question about pricing', 'Export erro 500'])(
    'does not guess %j',
    (words) => {
      expect(wordsLanguage(words)).toBeNull();
    },
  );
});
