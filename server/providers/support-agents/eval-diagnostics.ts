import { open, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

export interface ParseDiagnostic {
  stage:
    'generation' | 'json' | 'schema' | 'required-text' | 'parser' | 'judgment';
  errors: { path: (string | number)[]; code: string }[];
}
export interface EvalDiagnostic {
  schemaVersion: 1;
  file: string;
  caseId: string;
  attempt: number;
  metadata: unknown;
  input: unknown;
  inputHash: string;
  request: unknown;
  requestHash: string;
  response: string | null;
  outputCharacters: number;
  parse: ParseDiagnostic;
  problems: string[];
  finishReason: unknown;
  usage: unknown;
}

/** Explicit synthetic-fixture export only. Never use for live ticket runs or ordinary application logging.
 * Exclusive creation preserves earlier evidence; each completed line survives an interrupted run.
 */
export async function openEvalDiagnostics(file: string) {
  await mkdir(dirname(file), { recursive: true });
  const handle = await open(file, 'wx', 0o600);
  return {
    async write(this: void, value: EvalDiagnostic) {
      // Fixed fixtures contain no personal data. Redact common accidental secrets/addresses in model echoes too.
      const json = JSON.stringify(value)
        .replace(/\bBearer\s+[A-Za-z0-9._~+/-]+/giu, 'Bearer [REDACTED]')
        .replace(/\bsk-[A-Za-z0-9_-]+/gu, '[REDACTED]')
        .replace(
          /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/giu,
          '[REDACTED_EMAIL]',
        );
      await handle.write(`${json}\n`);
    },
    close: () => handle.close(),
  };
}
