// RAG HTTP 接口：调试检索 + 手动入库 + 单词表导入
import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ResponseService } from '@libs/shared';
import { RagService } from './rag.service';
import type { IngestItem, SearchDto, WordBookIngestDto } from './rag.dto';

@Controller('rag')
export class RagController {
  constructor(
    private readonly ragService: RagService,
    private readonly responseService: ResponseService,
  ) {}

  //手动入库：支持单条或数组
  @Post('ingest')
  async ingest(@Body() body: IngestItem | IngestItem[]) {
    const items = Array.isArray(body) ? body : [body];
    const count = await this.ragService.ingest(items);
    return this.responseService.success({ imported: count });
  }

  //单词表导入（幂等，重复调用只会更新）
  @Post('ingest/word-book')
  async ingestWordBook(@Body() dto: WordBookIngestDto) {
    const result = await this.ragService.ingestWordBook(dto ?? {});
    return this.responseService.success(result);
  }

  //向量检索（调试用）
  @Get('search')
  async search(@Query() dto: SearchDto) {
    const results = await this.ragService.search(dto);
    return this.responseService.success(results);
  }
}
