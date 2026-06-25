import {
  AnswerInput,
  LlmDelta,
  LlmProvider,
  RewriteInput,
} from './llm-provider.interface';

/**
 * Deterministic, no-network provider used when no real LLM key is configured.
 * It lets the entire pipeline — retrieval, hybrid search, reranking, citations,
 * SSE streaming — run end-to-end offline. Answers are extractive (drawn from the
 * retrieved context) rather than generated.
 */
export class MockProvider implements LlmProvider {
  readonly name = 'mock';
  readonly available = true;

  async rewriteQuery({ query }: RewriteInput): Promise<string> {
    // Without an LLM, the safest rewrite is the original query.
    return query;
  }

  async *streamAnswer({ question, context }: AnswerInput): AsyncIterable<LlmDelta> {
    const firstPassage = context.split(/\n\n/)[0] ?? '';
    const answer =
      `**[Mock provider — no LLM key configured]**\n\n` +
      `Based on the retrieved context, here is the most relevant passage for ` +
      `"${question}":\n\n${firstPassage}\n\n` +
      `Configure ANTHROPIC_API_KEY (or another provider) to get a fully ` +
      `generated, cited answer.`;

    // Stream word-by-word to exercise the SSE path exactly like a real model.
    const words = answer.split(/(\s+)/);
    for (const word of words) {
      yield { type: 'token', text: word };
      await new Promise((r) => setTimeout(r, 8));
    }

    yield {
      type: 'usage',
      inputTokens: Math.ceil((question.length + context.length) / 4),
      outputTokens: Math.ceil(answer.length / 4),
    };
  }
}
