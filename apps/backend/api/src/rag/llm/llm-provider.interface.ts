import { ChatHistoryMessage } from '../types';

export type LlmDelta =
  | { type: 'token'; text: string }
  | { type: 'usage'; inputTokens: number; outputTokens: number };

export interface RewriteInput {
  query: string;
  history: ChatHistoryMessage[];
}

export interface AnswerInput {
  question: string;
  context: string;
  history: ChatHistoryMessage[];
}

/**
 * Provider-agnostic LLM contract. Swap Claude, OpenAI, a local model, etc. by
 * implementing this interface and registering it in the factory — nothing else
 * in the RAG pipeline changes.
 */
export interface LlmProvider {
  /** Human-readable provider name, surfaced to the client. */
  readonly name: string;
  /** Whether the provider is fully configured (e.g. API key present). */
  readonly available: boolean;
  /** Rewrite a (possibly conversational) query into a standalone search query. */
  rewriteQuery(input: RewriteInput): Promise<string>;
  /** Stream a grounded answer token-by-token. */
  streamAnswer(input: AnswerInput): AsyncIterable<LlmDelta>;
}

export const LLM_PROVIDER = 'LLM_PROVIDER';
