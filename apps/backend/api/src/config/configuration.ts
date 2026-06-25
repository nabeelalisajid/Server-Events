/** Centralised, typed access to environment configuration. */
export interface RagConfig {
  llmProvider: string;
  anthropicApiKey: string;
  anthropicModel: string;
  qdrantUrl: string;
  qdrantCollection: string;
  embeddingModel: string;
  rerankerModel: string;
  retrievalTopK: number;
  rerankTopN: number;
  chunkSize: number;
  chunkOverlap: number;
  port: number;
}

const num = (value: string | undefined, fallback: number): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export const loadConfig = (): RagConfig => ({
  llmProvider: process.env.LLM_PROVIDER ?? 'anthropic',
  anthropicApiKey: process.env.ANTHROPIC_API_KEY ?? '',
  anthropicModel: process.env.ANTHROPIC_MODEL ?? 'claude-opus-4-8',
  qdrantUrl: process.env.QDRANT_URL ?? 'http://localhost:6333',
  qdrantCollection: process.env.QDRANT_COLLECTION ?? 'rag_chunks',
  embeddingModel: process.env.EMBEDDING_MODEL ?? 'Xenova/all-MiniLM-L6-v2',
  rerankerModel: process.env.RERANKER_MODEL ?? 'Xenova/ms-marco-MiniLM-L-6-v2',
  retrievalTopK: num(process.env.RETRIEVAL_TOP_K, 20),
  rerankTopN: num(process.env.RERANK_TOP_N, 6),
  chunkSize: num(process.env.CHUNK_SIZE, 1000),
  chunkOverlap: num(process.env.CHUNK_OVERLAP, 150),
  port: num(process.env.PORT, 3333),
});

export const CONFIG = 'RAG_CONFIG';
