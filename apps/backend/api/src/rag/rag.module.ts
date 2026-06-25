import { Module } from '@nestjs/common';
import { CONFIG, loadConfig } from '../config/configuration';
import { ChatController } from './chat/chat.controller';
import { ChatService } from './chat/chat.service';
import { EmbeddingsService } from './embeddings/embeddings.service';
import { SparseEncoderService } from './embeddings/sparse-encoder.service';
import { IngestionController } from './ingestion/ingestion.controller';
import { IngestionService } from './ingestion/ingestion.service';
import { llmProviderFactory } from './llm/llm.factory';
import { RerankService } from './rerank/rerank.service';
import { RetrievalService } from './retrieval/retrieval.service';
import { QdrantService } from './vector-store/qdrant.service';

const configProvider = { provide: CONFIG, useFactory: loadConfig };

@Module({
  controllers: [IngestionController, ChatController],
  providers: [
    configProvider,
    EmbeddingsService,
    SparseEncoderService,
    QdrantService,
    IngestionService,
    RerankService,
    RetrievalService,
    ChatService,
    llmProviderFactory,
  ],
})
export class RagModule {}
