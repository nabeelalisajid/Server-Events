import { Inject, Injectable, Logger } from '@nestjs/common';
import { QdrantClient } from '@qdrant/js-client-rest';
import { CONFIG, RagConfig } from '../../config/configuration';
import { ChunkPayload, RetrievedChunk, SparseVector } from '../types';

export interface UpsertPoint {
  id: string;
  dense: number[];
  sparse: SparseVector;
  payload: ChunkPayload;
}

const DENSE = 'dense';
const SPARSE = 'sparse';

/**
 * Thin wrapper over Qdrant. The collection holds one named dense vector and one
 * named sparse vector per point, which is what enables server-side hybrid search
 * with Reciprocal Rank Fusion via the Query API.
 */
@Injectable()
export class QdrantService {
  private readonly logger = new Logger(QdrantService.name);
  private readonly client: QdrantClient;
  private readonly collection: string;

  constructor(@Inject(CONFIG) private readonly config: RagConfig) {
    this.client = new QdrantClient({ url: config.qdrantUrl });
    this.collection = config.qdrantCollection;
  }

  /** Create the collection (named dense + sparse vectors) if it doesn't exist. */
  async ensureCollection(dimension: number): Promise<void> {
    const { exists } = await this.client.collectionExists(this.collection);
    if (exists) return;
    this.logger.log(`Creating collection "${this.collection}" (dim=${dimension}).`);
    await this.client.createCollection(this.collection, {
      vectors: { [DENSE]: { size: dimension, distance: 'Cosine' } },
      sparse_vectors: { [SPARSE]: {} },
    });
  }

  async upsert(points: UpsertPoint[]): Promise<void> {
    if (points.length === 0) return;
    await this.client.upsert(this.collection, {
      wait: true,
      points: points.map((p) => ({
        id: p.id,
        vector: {
          [DENSE]: p.dense,
          [SPARSE]: { indices: p.sparse.indices, values: p.sparse.values },
        },
        payload: { ...p.payload },
      })),
    });
  }

  /**
   * Hybrid retrieval: run dense and sparse sub-queries in parallel and fuse the
   * rankings with RRF, all inside Qdrant.
   */
  async hybridSearch(
    dense: number[],
    sparse: SparseVector,
    limit: number
  ): Promise<RetrievedChunk[]> {
    const prefetchLimit = Math.max(limit * 2, 20);
    const response = await this.client.query(this.collection, {
      prefetch: [
        { query: dense, using: DENSE, limit: prefetchLimit },
        {
          query: { indices: sparse.indices, values: sparse.values },
          using: SPARSE,
          limit: prefetchLimit,
        },
      ],
      query: { fusion: 'rrf' },
      limit,
      with_payload: true,
    });

    return response.points.map((point) => {
      const payload = (point.payload ?? {}) as unknown as ChunkPayload;
      return {
        id: String(point.id),
        score: point.score ?? 0,
        documentId: payload.documentId,
        documentName: payload.documentName,
        chunkIndex: payload.chunkIndex,
        text: payload.text,
      };
    });
  }

  /** Stats for the UI / health checks. */
  async stats(): Promise<{ chunks: number }> {
    try {
      const info = await this.client.getCollection(this.collection);
      return { chunks: info.points_count ?? 0 };
    } catch {
      return { chunks: 0 };
    }
  }

  async deleteByDocument(documentId: string): Promise<void> {
    await this.client.delete(this.collection, {
      wait: true,
      filter: { must: [{ key: 'documentId', match: { value: documentId } }] },
    });
  }
}
