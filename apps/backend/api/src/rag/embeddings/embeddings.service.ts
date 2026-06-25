import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { CONFIG, RagConfig } from '../../config/configuration';

/**
 * Dense embeddings produced locally with transformers.js — no API key required.
 * The package is ESM-only, so it is pulled in with a dynamic import and the
 * pipeline is initialised lazily on first use (the model is downloaded once).
 */
@Injectable()
export class EmbeddingsService implements OnModuleInit {
  private readonly logger = new Logger(EmbeddingsService.name);
  private extractor: unknown;
  private dim = 384; // all-MiniLM-L6-v2 default; corrected after first embed
  private initPromise?: Promise<void>;

  constructor(@Inject(CONFIG) private readonly config: RagConfig) {}

  onModuleInit() {
    // Warm the model in the background so the first query isn't slow.
    void this.init().catch((err) =>
      this.logger.warn(`Embedding model warm-up deferred: ${err.message}`)
    );
  }

  private init(): Promise<void> {
    if (!this.initPromise) {
      this.initPromise = (async () => {
        this.logger.log(`Loading embedding model ${this.config.embeddingModel}…`);
        const { pipeline } = await import('@huggingface/transformers');
        this.extractor = await pipeline(
          'feature-extraction',
          this.config.embeddingModel
        );
        this.logger.log('Embedding model ready.');
      })();
    }
    return this.initPromise;
  }

  get dimension(): number {
    return this.dim;
  }

  /** Embed a single piece of text into a normalised dense vector. */
  async embed(text: string): Promise<number[]> {
    const [vec] = await this.embedBatch([text]);
    return vec;
  }

  /** Embed many texts. Mean-pooled and L2-normalised for cosine similarity. */
  async embedBatch(texts: string[]): Promise<number[][]> {
    await this.init();
    const extractor = this.extractor as (
      input: string,
      opts: { pooling: 'mean'; normalize: boolean }
    ) => Promise<{ data: Float32Array; dims: number[] }>;

    const results: number[][] = [];
    for (const text of texts) {
      const output = await extractor(text, { pooling: 'mean', normalize: true });
      const vector = Array.from(output.data);
      this.dim = vector.length;
      results.push(vector);
    }
    return results;
  }
}
