export interface Citation {
  id: string;
  documentId: string;
  documentName: string;
  chunkIndex: number;
  text: string;
  score: number;
}

export type ChatStreamEvent =
  | { type: 'status'; stage: string; detail?: string }
  | { type: 'rewritten_query'; query: string }
  | { type: 'citations'; citations: Citation[] }
  | { type: 'token'; text: string }
  | { type: 'usage'; inputTokens: number; outputTokens: number }
  | { type: 'done' }
  | { type: 'error'; message: string };

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  citations?: Citation[];
  rewrittenQuery?: string;
  usage?: { inputTokens: number; outputTokens: number };
}
