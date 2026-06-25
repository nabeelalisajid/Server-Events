import { Inject, Injectable, Logger } from '@nestjs/common';
import { CONFIG, RagConfig } from '../../config/configuration';
import { RetrievedChunk } from '../types';

/**
 * Cross-encoder reranking with a local model (transformers.js). A cross-encoder
 * scores each (query, passage) pair jointly, which is far more accurate than the
 * bi-encoder similarity used for first-stage retrieval. If the model can't load
 * (e.g. offline), we fall back to the fused hybrid ranking.
 */
@Injectable()
export class RerankService {
  private readonly logger = new Logger(RerankService.name);
  private tokenizer: unknown;
  private model: unknown;
  private initPromise?: Promise<boolean>;

  constructor(@Inject(CONFIG) private readonly config: RagConfig) {}

  private init(): Promise<boolean> {
    if (!this.initPromise) {
      this.initPromise = (async () => {
        try {
          this.logger.log(`Loading reranker ${this.config.rerankerModel}…`);
          const { AutoTokenizer, AutoModelForSequenceClassification } = await import(
            '@huggingface/transformers'
          );
          this.tokenizer = await AutoTokenizer.from_pretrained(
            this.config.rerankerModel
          );
          this.model = await AutoModelForSequenceClassification.from_pretrained(
            this.config.rerankerModel
          );
          this.logger.log('Reranker ready.');
          return true;
        } catch (err) {
          this.logger.warn(
            `Reranker unavailable (${(err as Error).message}); using hybrid order.`
          );
          return false;
        }
      })();
    }
    return this.initPromise;
  }

  /** Rerank candidates against the query and keep the top N. */
  async rerank(
    query: string,
    candidates: RetrievedChunk[],
    topN: number
  ): Promise<RetrievedChunk[]> {
    if (candidates.length === 0) return [];

    const ready = await this.init();
    if (!ready) {
      return candidates.slice(0, topN);
    }

    const tokenizer = this.tokenizer as (
      text: string[],
      opts: { text_pair: string[]; padding: boolean; truncation: boolean }
    ) => Record<string, unknown>;
    const model = this.model as (
      inputs: Record<string, unknown>
    ) => Promise<{ logits: { data: Float32Array; dims: number[] } }>;

    const queries = candidates.map(() => query);
    const passages = candidates.map((c) => c.text);
    const inputs = tokenizer(queries, {
      text_pair: passages,
      padding: true,
      truncation: true,
    });
    const { logits } = await model(inputs);

    // logits shape is [n, 1] for a single-label cross-encoder.
    const scored = candidates.map((c, i) => ({ ...c, score: logits.data[i] }));
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, topN);
  }
}
