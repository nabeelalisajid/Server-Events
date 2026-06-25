import { Module } from '@nestjs/common';

import { RagModule } from '../rag/rag.module';
import { AppController } from './app.controller';
import { AppService } from './app.service';

@Module({
  imports: [RagModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
