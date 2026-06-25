import Anthropic from '@anthropic-ai/sdk';
import { Logger } from '@nestjs/common';
import { RagConfig } from '../../config/configuration';
import {
  AnswerInput,
  LlmDelta,
  LlmProvider,
  RewriteInput,
} from './llm-provider.interface';
import {
  ANSWER_SYSTEM,
  buildAnswerUserPrompt,
  buildHistoryBlock,
  REWRITE_SYSTEM,
} from './prompts';

/** Claude-backed implementation of the LLM contract. */
export class AnthropicProvider implements LlmProvider {
  readonly name = 'anthropic';
  private readonly logger = new Logger(AnthropicProvider.name);
  private readonly client: Anthropic;

  constructor(private readonly config: RagConfig) {
    this.client = new Anthropic({ apiKey: config.anthropicApiKey });
  }

  get available(): boolean {
    return this.config.anthropicApiKey.length > 0;
  }

  async rewriteQuery({ query, history }: RewriteInput): Promise<string> {
    const historyBlock = buildHistoryBlock(history);
    const userContent = historyBlock
      ? `Conversation so far:\n${historyBlock}\n\nLatest message: ${query}`
      : query;

    const response = await this.client.messages.create({
      model: this.config.anthropicModel,
      max_tokens: 256,
      system: REWRITE_SYSTEM,
      messages: [{ role: 'user', content: userContent }],
    });

    const text = response.content
      .filter((b): b is Anthropic.TextBlock => b.type === 'text')
      .map((b) => b.text)
      .join(' ')
      .trim();
    return text || query;
  }

  async *streamAnswer({
    question,
    context,
    history,
  }: AnswerInput): AsyncIterable<LlmDelta> {
    const messages: Anthropic.MessageParam[] = [
      ...history.map((m) => ({ role: m.role, content: m.content })),
      { role: 'user' as const, content: buildAnswerUserPrompt(question, context) },
    ];

    const stream = this.client.messages.stream({
      model: this.config.anthropicModel,
      max_tokens: 1024,
      system: ANSWER_SYSTEM,
      messages,
    });

    let inputTokens = 0;
    let outputTokens = 0;

    for await (const event of stream) {
      if (event.type === 'message_start') {
        inputTokens = event.message.usage.input_tokens;
      } else if (
        event.type === 'content_block_delta' &&
        event.delta.type === 'text_delta'
      ) {
        yield { type: 'token', text: event.delta.text };
      } else if (event.type === 'message_delta') {
        outputTokens = event.usage.output_tokens;
      }
    }

    yield { type: 'usage', inputTokens, outputTokens };
  }
}
