import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

/** What the model does with the next requests. */
export type FakeModelAnswer =
  | { readonly text: string; readonly hold?: Promise<void> }
  | { readonly status: number; readonly hold?: Promise<void> }
  | { readonly tool: string; readonly args: Record<string, unknown> };

interface StreamingRequest {
  readonly stream?: boolean;
}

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
  /**
   * What a request to say what a group's tickets share is answered, apart from `script` and `answer`. Such a run is
   * queued by what a test does to a group, beside the run the test is about, and would otherwise take the answer
   * meant for that one and stand as the last request asked. Its requests are kept in `groupRequests`.
   */
  groupDescription: string | null = '';
  /** The name it gives the group with that description; null keeps the one the group has. */
  groupTheme: string | null = null;
  readonly groupRequests: ChatRequest[] = [];

  async start(): Promise<void> {
    this.server = createServer((request, response) => {
      let raw = '';
      request.on('data', (chunk) => {
        raw += String(chunk);
      });
      request.on('end', async () => {
        const request = JSON.parse(raw) as ChatRequest;
        const describesGroup = request.messages.some(
          (message) =>
            message.role === 'system' &&
            typeof message.content === 'string' &&
            message.content.includes('# Group brief'),
        );
        if (describesGroup) this.groupRequests.push(request);
        else this.requests.push(request);
        const answer: FakeModelAnswer = describesGroup
          ? {
              text: JSON.stringify({
                description: this.groupDescription,
                theme: this.groupTheme,
              }),
            }
          : (this.script.shift() ?? this.answer);
        if ('hold' in answer && answer.hold) {
          await Promise.race([
            answer.hold,
            new Promise<void>((resolve) => response.once('close', resolve)),
          ]);
          if (response.destroyed) return;
        }
        response.setHeader('content-type', 'application/json');
        if ('status' in answer) {
          response.statusCode = answer.status;
          response.end(JSON.stringify({ error: { message: 'refused' } }));
          return;
        }
        if ('tool' in answer || (request as StreamingRequest).stream) {
          // A conversation streams, and is how a model calls a tool.
          response.setHeader('content-type', 'text/event-stream');
          const chunk = (delta: unknown, finish: string | null) =>
            `data: ${JSON.stringify({
              id: 'fake',
              object: 'chat.completion.chunk',
              created: 0,
              model: 'fake-chat',
              choices: [{ index: 0, delta, finish_reason: finish }],
            })}\n\n`;
          response.end(
            ('tool' in answer
              ? chunk(
                  {
                    role: 'assistant',
                    tool_calls: [
                      {
                        index: 0,
                        id: `call_${this.requests.length}`,
                        type: 'function',
                        function: {
                          name: answer.tool,
                          arguments: JSON.stringify(answer.args),
                        },
                      },
                    ],
                  },
                  null,
                ) + chunk({}, 'tool_calls')
              : chunk({ role: 'assistant', content: answer.text }, null) +
                chunk({}, 'stop')) + 'data: [DONE]\n\n',
          );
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
