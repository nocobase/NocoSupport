import { CommandError } from '@nocobase/app-cli';

export interface EvalLanguages {
  workingLanguage: string;
  customerLanguage: string | null;
}

/** Evaluation language is frozen with the cases, never taken from an installation's Agent settings. */
export function evalLanguagesOf(set: {
  languages: EvalLanguages;
}): EvalLanguages {
  const languages = set.languages;
  const valid = (value: unknown) =>
    typeof value === 'string' &&
    /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/u.test(value);
  if (
    !languages ||
    !valid(languages.workingLanguage) ||
    !(languages.customerLanguage === null || valid(languages.customerLanguage))
  )
    throw new CommandError(
      'The eval set must declare fixed working and customer languages.',
      { code: 'INVALID_EVAL_SET' },
    );
  return languages;
}

/** An installation failure is not a model-quality result. Never expose the provider's raw message. */
export function throwIfEvalModelUnavailable(error: unknown): void {
  const code = (error as { code?: unknown } | null)?.code;
  if (code === 'config' || code === 'auth' || code === 'quota')
    throw new CommandError(
      'Evaluation stopped: model configuration, credentials or quota are unavailable.',
      {
        code: 'EVAL_MODEL_UNAVAILABLE',
        details: { status: 'unverified', failureCode: code },
      },
    );
}

export function assertEvalModelArgument(model: string | undefined): void {
  if (model !== undefined && !/^[^/\s]+\/[^\s]+$/u.test(model))
    throw new CommandError('Use --model service/model.', {
      code: 'INVALID_MODEL',
      exit: 2,
    });
}
