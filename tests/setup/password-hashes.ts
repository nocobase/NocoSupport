import crypto from 'node:crypto';
import { syncBuiltinESMExports } from 'node:module';
import { afterAll } from 'vitest';

// scrypt is slow by design, and signing in recomputes the hash of the password under the account's own salt: 75 of the
// 176 hashes of a file whose 25 tests each create and sign in their people. scrypt answers the same input the same way,
// so a test file computes each distinct input once and reuses that answer. The parameters are the real ones, and another
// password, salt, length or cost is another input: a new account's two hashes are still computed.

type Callback = (error: Error | null, derivedKey: Buffer) => void;
type Scrypt = (...input: unknown[]) => void;

const scrypt = crypto.scrypt;
const compute = scrypt as unknown as Scrypt;
const answers = new Map<string, Promise<Buffer>>();

/** The input as text, bytes and text told apart; undefined for a form only Node.js should answer. */
function keyOf(input: readonly unknown[]): string | undefined {
  const [password, salt, length, options = {}] = input;
  const values = [password, salt].map((value) =>
    typeof value === 'string'
      ? ['text', value]
      : value instanceof Uint8Array
        ? ['bytes', Buffer.from(value).toString('base64')]
        : undefined,
  );
  if (values.includes(undefined) || typeof length !== 'number')
    return undefined;
  return JSON.stringify([values, length, options]);
}

const remembered: Scrypt = (...args) => {
  const input = args.slice(0, -1);
  const callback = args.at(-1);
  const key = typeof callback === 'function' ? keyOf(input) : undefined;
  if (!key) {
    compute(...args);
    return;
  }
  let answer = answers.get(key);
  if (!answer) {
    answer = new Promise((resolve, reject) => {
      compute(...input, ((error, derivedKey) => {
        if (error) reject(error);
        else resolve(derivedKey);
      }) satisfies Callback);
    });
    answers.set(key, answer);
  }
  answer.then(
    // Each caller owns its bytes, and an exception in its callback stays its own.
    (derivedKey) =>
      process.nextTick(callback as Callback, null, Buffer.from(derivedKey)),
    (error: Error) => process.nextTick(callback as Callback, error),
  );
};

crypto.scrypt = remembered as unknown as typeof crypto.scrypt;
syncBuiltinESMExports();
afterAll(() => {
  crypto.scrypt = scrypt;
  syncBuiltinESMExports();
});
