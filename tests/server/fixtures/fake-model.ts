import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

/** What the model does with the next requests. */
export type FakeModelAnswer =
  { readonly text: string } | { readonly status: number };

interface ChatRequest {
  readonly model: string;
  readonly messages: readonly {
    readonly role: string;
    readonly content: unknown;
  }[];
}

/**
 * A chat model on this machine that speaks OpenAI's API, so a test goes through the real model gateway, usage recording
 * and error mapping without a key or a charge. It says what it is told to, and keeps what it was asked.
 */
export class FakeModel {
  private server?: Server;
  answer: FakeModelAnswer = { text: '' };
  /** Answers for the next requests in turn, ahead of `answer`, for work that asks more than once. */
  script: FakeModelAnswer[] = [];
  readonly requests: ChatRequest[] = [];

  async start(): Promise<void> {
    this.server = createServer((request, response) => {
      let raw = '';
      request.on('data', (chunk) => {
        raw += String(chunk);
      });
      request.on('end', () => {
        this.requests.push(JSON.parse(raw) as ChatRequest);
        const answer = this.script.shift() ?? this.answer;
        response.setHeader('content-type', 'application/json');
        if ('status' in answer) {
          response.statusCode = answer.status;
          response.end(JSON.stringify({ error: { message: 'refused' } }));
          return;
        }
        response.end(
          JSON.stringify({
            id: 'fake',
            object: 'chat.completion',
            created: 0,
            model: 'fake-chat',
            choices: [
              {
                index: 0,
                finish_reason: 'stop',
                message: { role: 'assistant', content: answer.text },
              },
            ],
            usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
          }),
        );
      });
    });
    const { server } = this;
    await new Promise<void>((resolve) =>
      server.listen(0, '127.0.0.1', resolve),
    );
  }

  get baseUrl(): string {
    const { port } = this.server!.address() as AddressInfo;
    return `http://127.0.0.1:${port}/v1`;
  }

  async stop(): Promise<void> {
    await new Promise((resolve) => this.server?.close(resolve));
  }
}
