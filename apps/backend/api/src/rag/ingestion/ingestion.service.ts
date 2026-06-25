import { Inject, Injectable, Logger } from '@nestjs/common';
import { v4 as uuid } from 'uuid';
import { CONFIG, RagConfig } from '../../config/configuration';
import { EmbeddingsService } from '../embeddings/embeddings.service';
import { SparseEncoderService } from '../embeddings/sparse-encoder.service';
import { QdrantService, UpsertPoint } from '../vector-store/qdrant.service';
import { chunkText } from './chunker';
import { extractText } from './text-extractor';

export interface IngestResult {
  documentId: string;
  documentName: string;
  chunks: number;
}

/** Orchestrates the document → chunks → embeddings → Qdrant pipeline. */
@Injectable()
export class IngestionService {
  private readonly logger = new Logger(IngestionService.name);

  constructor(
    @Inject(CONFIG) private readonly config: RagConfig,
    private readonly embeddings: EmbeddingsService,
    private readonly sparse: SparseEncoderService,
    private readonly qdrant: QdrantService
  ) {}

  async ingest(filename: string, buffer: Buffer): Promise<IngestResult> {
    const text = await extractText(filename, buffer);
    const chunks = chunkText(text, this.config.chunkSize, this.config.chunkOverlap);
    if (chunks.length === 0) {
      throw new Error(`No extractable text found in "${filename}".`);
    }

    const documentId = uuid();
    this.logger.log(`Ingesting "${filename}" → ${chunks.length} chunks.`);

    // Update BM25 corpus statistics before encoding so IDF reflects this doc.
    this.sparse.fit(chunks);

    const dense = await this.embeddings.embedBatch(chunks);
    await this.qdrant.ensureCollection(this.embeddings.dimension);

    const points: UpsertPoint[] = chunks.map((chunk, i) => ({
      id: uuid(),
      dense: dense[i],
      sparse: this.sparse.encodeDocument(chunk),
      payload: {
        documentId,
        documentName: filename,
        chunkIndex: i,
        text: chunk,
      },
    }));

    await this.qdrant.upsert(points);
    this.logger.log(`Indexed ${points.length} chunks for "${filename}".`);

    return { documentId, documentName: filename, chunks: chunks.length };
  }
}
