/**
 * The team languages written in the Latin script, as the language detector names them (ISO 639-3): a script alone
 * cannot tell these apart, so their words are weighed by `franc-min`, in the browser, with no model to wait for.
 */
export const LATIN_LANGUAGES: Readonly<Record<string, string>> = {
  eng: 'en',
  spa: 'es',
  por: 'pt',
  fra: 'fr',
  deu: 'de',
  vie: 'vi',
  ind: 'id',
};
