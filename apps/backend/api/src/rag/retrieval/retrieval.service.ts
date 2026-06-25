import { Inject, Injectable } from '@nestjs/common';
import { CONFIG, RagConfig } from '../../config/configuration';
import { EmbeddingsService } from '../embeddings/embeddings.service';
import { SparseEncoderService } from '../embeddings/sparse-encoder.service';
import { RerankService } from '../rerank/rerank.service';
import { RetrievedChunk } from '../types';
import { QdrantService } from '../vector-store/qdrant.service';

/**
 * Two-stage retrieval: hybrid (dense + sparse) first-stage recall from Qdrant,
 * then cross-encoder reranking for precision.
 */
@Injectable()
export class RetrievalService {
  constructor(
    @Inject(CONFIG) private readonly config: RagConfig,
    private readonly embeddings: EmbeddingsService,
    private readonly sparse: SparseEncoderService,
    private readonly qdrant: QdrantService,
    private readonly reranker: RerankService
  ) {}

  async retrieve(query: string): Promise<RetrievedChunk[]> {
    const [dense, sparse] = [
      await this.embeddings.embed(query),
      this.sparse.encodeQuery(query),
    ];

    const candidates = await this.qdrant.hybridSearch(
      dense,
      sparse,
      this.config.retrievalTopK
    );

    return this.reranker.rerank(query, candidates, this.config.rerankTopN);
  }
}
