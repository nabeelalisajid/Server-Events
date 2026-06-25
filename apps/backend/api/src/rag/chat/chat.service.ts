import { Inject, Injectable, Logger } from '@nestjs/common';
import { LLM_PROVIDER, LlmProvider } from '../llm/llm-provider.interface';
import { RetrievalService } from '../retrieval/retrieval.service';
import { ChatHistoryMessage, ChatStreamEvent, Citation } from '../types';

/**
 * The end-to-end RAG turn:
 *   1. rewrite the query (conversational → standalone),
 *   2. hybrid retrieve + rerank,
 *   3. stream a grounded, cited answer.
 * Emitted as a sequence of typed events for the SSE controller to serialise.
 */
@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);

  constructor(
    private readonly retrieval: RetrievalService,
    @Inject(LLM_PROVIDER) private readonly llm: LlmProvider
  ) {}

  async *run(
    message: string,
    history: ChatHistoryMessage[]
  ): AsyncIterable<ChatStreamEvent> {
    try {
      yield { type: 'status', stage: 'rewriting', detail: `provider: ${this.llm.name}` };
      const rewritten = await this.llm.rewriteQuery({ query: message, history });
      yield { type: 'rewritten_query', query: rewritten };

      yield { type: 'status', stage: 'retrieving' };
      const chunks = await this.retrieval.retrieve(rewritten);

      const citations: Citation[] = chunks.map((c) => ({
        id: c.id,
        documentId: c.documentId,
        documentName: c.documentName,
        chunkIndex: c.chunkIndex,
        text: c.text,
        score: c.score,
      }));
      yield { type: 'citations', citations };

      if (chunks.length === 0) {
        yield {
          type: 'token',
          text: "I couldn't find anything relevant in the indexed documents. Try uploading sources first.",
        };
        yield { type: 'done' };
        return;
      }

      const context = chunks
        .map((c, i) => `[${i + 1}] (source: ${c.documentName}) ${c.text}`)
        .join('\n\n');

      yield { type: 'status', stage: 'generating' };
      for await (const delta of this.llm.streamAnswer({
        question: message,
        context,
        history,
      })) {
        if (delta.type === 'token') {
          yield { type: 'token', text: delta.text };
        } else {
          yield {
            type: 'usage',
            inputTokens: delta.inputTokens,
            outputTokens: delta.outputTokens,
          };
        }
      }

      yield { type: 'done' };
    } catch (err) {
      this.logger.error(`Chat turn failed: ${(err as Error).message}`);
      yield { type: 'error', message: (err as Error).message };
    }
  }
}
