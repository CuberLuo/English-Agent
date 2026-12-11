import { Module } from '@nestjs/common';
import { RagController } from './rag.controller';
import { RagService } from './rag.service';
import { EmbeddingService } from './embedding.service';

@Module({
  controllers: [RagController],
  providers: [RagService, EmbeddingService],
  exports: [RagService], //导出给 ChatModule 挂检索工具
})
export class RagModule {}
