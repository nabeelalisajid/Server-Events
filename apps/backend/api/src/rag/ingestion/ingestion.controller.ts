import {
  BadRequestException,
  Controller,
  Get,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { QdrantService } from '../vector-store/qdrant.service';
import { IngestionService } from './ingestion.service';

/** Minimal shape of a Multer-uploaded file (avoids the global Express.Multer namespace). */
interface UploadedFileLike {
  originalname: string;
  buffer: Buffer;
}

@Controller('documents')
export class IngestionController {
  constructor(
    private readonly ingestion: IngestionService,
    private readonly qdrant: QdrantService
  ) {}

  @Post('upload')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 25 * 1024 * 1024 } }))
  async upload(@UploadedFile() file?: UploadedFileLike) {
    if (!file) {
      throw new BadRequestException('No file uploaded (expected form field "file").');
    }
    try {
      return await this.ingestion.ingest(file.originalname, file.buffer);
    } catch (err) {
      throw new BadRequestException((err as Error).message);
    }
  }

  @Get('stats')
  async stats() {
    return this.qdrant.stats();
  }
}
