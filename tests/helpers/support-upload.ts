import type { signIn } from '@nocobase/app-plugin-authentication/testing';
import { expect } from 'vitest';

export async function uploadSupportFile(
  session: Awaited<ReturnType<typeof signIn>>,
  name: string,
  bytes: Uint8Array,
  type: string,
): Promise<string> {
  const form = new FormData();
  form.append('file', new File([new Uint8Array(bytes)], name, { type }));
  const response = await session.fetch('/supportFiles/uploadOne', {
    method: 'POST',
    headers: { origin: 'http://localhost' },
    body: form,
  });
  expect(response.status).toBe(201);
  const body = (await response.json()) as { data: { record: { id: string } } };
  return body.data.record.id;
}
