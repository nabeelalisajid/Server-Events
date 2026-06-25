/** A sparse vector in Qdrant's {indices, values} form. */
export interface SparseVector {
  indices: number[];
  values: number[];
}

/** A chunk of a document as stored in the vector DB payload. */
export interface ChunkPayload {
  documentId: string;
  documentName: string;
  chunkIndex: number;
  text: string;
}

/** A retrieved chunk with its relevance score. */
export interface RetrievedChunk extends ChunkPayload {
  id: string;
  score: number;
}

/** A source surfaced to the client as a citation. */
export interface Citation {
  id: string;
  documentId: string;
  documentName: string;
  chunkIndex: number;
  text: string;
  score: number;
}

/** A single SSE event streamed to the client during a chat turn. */
export type ChatStreamEvent =
  | { type: 'status'; stage: string; detail?: string }
  | { type: 'rewritten_query'; query: string }
  | { type: 'citations'; citations: Citation[] }
  | { type: 'token'; text: string }
  | { type: 'usage'; inputTokens: number; outputTokens: number }
  | { type: 'done' }
  | { type: 'error'; message: string };

export interface ChatHistoryMessage {
  role: 'user' | 'assistant';
  content: string;
}
