// The server's alphabet (server/support/portal.ts): no 0/O, 1/l/I, since the password is read out or typed by hand.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
const LENGTH = 16;

/**
 * A portal password to prefill the new-contact form with, as the server would generate one: 16 characters from the
 * browser's random source. Bytes past the alphabet's last whole multiple are drawn again, so every character is
 * equally likely.
 */
export function generatePortalPassword(): string {
  const limit = 256 - (256 % ALPHABET.length);
  let password = '';
  while (password.length < LENGTH) {
    for (const byte of crypto.getRandomValues(new Uint8Array(LENGTH))) {
      if (byte < limit && password.length < LENGTH)
        password += ALPHABET[byte % ALPHABET.length];
    }
  }
  return password;
}
