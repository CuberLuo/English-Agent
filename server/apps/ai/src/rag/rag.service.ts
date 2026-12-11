// RAG 核心服务：分块入库 + pgvector 相似度检索 + 单词表导入 + LangChain 检索工具
import { Injectable } from '@nestjs/common';
import { Prisma, PrismaService } from '@libs/shared';
import { tool } from '@langchain/core/tools';
import { EmbeddingService } from './embedding.service';
import type { IngestItem, SearchDto, WordBookIngestDto } from './rag.dto';

// 检索结果
export type RagSearchResult = {
  id: string;
  title: string;
  content: string;
  source: string;
  userId: string | null;
  score: number; // cosine 相似度 0~1，越大越相关
};

const CHUNK_SIZE = 500; //分块目标长度（字符）
const CHUNK_OVERLAP = 50; //块间重叠，避免语义被切断
const EMBED_BATCH_SIZE = 32; //向量化批大小（接口单请求上限内）
const SQL_BATCH_SIZE = 50; //单条 INSERT 的行数上限（受 65535 参数上限约束）
const ALLOWED_TAGS = ['zk', 'gk', 'cet4', 'cet6', 'ky', 'toefl', 'ielts', 'gre'] as const;

@Injectable()
export class RagService {
  constructor(
    private readonly prismaService: PrismaService,
    private readonly embeddingService: EmbeddingService,
  ) {}

  // ---------- 分块 ----------
  // 长文本切成 CHUNK_SIZE 大小的块；按句子边界切分，块尾保留 overlap
  private chunk(text: string): string[] {
    const clean = text.replace(/\r\n/g, '\n').trim();
    if (!clean) return [];
    if (clean.length <= CHUNK_SIZE) return [clean];
    // 先按段落/句子边界拆，再拼回目标长度
    const sentences = clean.split(/(?<=[\n。！？.!?;；])/);
    const chunks: string[] = [];
    let current = '';
    for (const sentence of sentences) {
      if ((current + sentence).length > CHUNK_SIZE && current) {
        chunks.push(current.trim());
        current = current.slice(-CHUNK_OVERLAP) + sentence; //带尾部重叠继续拼
      } else {
        current += sentence;
      }
    }
    if (current.trim()) chunks.push(current.trim());
    return chunks;
  }

  // pgvector 的向量字面量：[0.1,0.2,...]，作为文本参数绑定后 ::vector 强转
  private toVectorLiteral(vec: number[]): string {
    return `[${vec.join(',')}]`;
  }

  // ---------- 入库 ----------
  // 支持批量：内部自动分块 -> 批量向量化 -> 多行 upsert（按 source+sourceId 幂等）
  async ingest(items: IngestItem[]): Promise<number> {
    if (items.length === 0) return 0;
    //1.分块：一条知识可能拆成多个向量
    const docs = items.flatMap(item =>
      this.chunk(item.content).map((content, chunkIndex) => ({
        id: crypto.randomUUID(),
        userId: item.userId ?? null,
        source: item.source ?? 'TEXT',
        sourceId: item.sourceId ?? null,
        title: item.title,
        content, //分块后的正文
        meta: item.meta ? JSON.stringify({ ...item.meta, chunkIndex }) : null,
      })),
    );
    if (docs.length === 0) return 0;
    //2.批量向量化
    const embeddings: number[][] = [];
    for (let i = 0; i < docs.length; i += EMBED_BATCH_SIZE) {
      const batch = docs.slice(i, i + EMBED_BATCH_SIZE);
      embeddings.push(...(await this.embeddingService.embed(batch.map(d => d.content))));
    }
    //3.多行 upsert：ON CONFLICT 命中 source+sourceId 唯一键则更新（重复导入单词表不产生脏数据）
    let inserted = 0;
    for (let i = 0; i < docs.length; i += SQL_BATCH_SIZE) {
      const batch = docs.slice(i, i + SQL_BATCH_SIZE);
      const rows = batch.map((d, j) =>
        Prisma.sql`(${d.id}, ${d.userId}, ${d.source}::"KnowledgeSource", ${d.sourceId}, ${d.title}, ${d.content}, ${d.meta}::jsonb, ${this.toVectorLiteral(embeddings[i + j]!)}::vector)`,
      );
      const result = await this.prismaService.$executeRaw`
        INSERT INTO "KnowledgeBase" ("id", "userId", "source", "sourceId", "title", "content", "meta", "embedding", "createdAt", "updatedAt")
        VALUES ${Prisma.join(rows)}
        ON CONFLICT ("source", "sourceId") DO UPDATE SET
          "title" = EXCLUDED."title",
          "content" = EXCLUDED."content",
          "meta" = EXCLUDED."meta",
          "embedding" = EXCLUDED."embedding",
          "updatedAt" = NOW()
      `;
      inserted += result;
    }
    return inserted;
  }

  // ---------- 检索 ----------
  // 余弦相似度：1 - (embedding <=> query)，只查公共知识 + 当前用户私有知识
  async search(dto: SearchDto): Promise<RagSearchResult[]> {
    const query = dto.q?.trim();
    if (!query) return [];
    const topK = dto.topK ?? this.embeddingService.topK;
    const threshold = this.embeddingService.scoreThreshold;
    const queryVector = this.toVectorLiteral(await this.embeddingService.embedOne(query));
    const rows = await this.prismaService.$queryRaw<
      { id: string; title: string; content: string; source: string; userId: string | null; score: number }[]
    >`
      SELECT "id", "title", "content", "source"::text AS "source", "userId",
             1 - ("embedding" <=> ${queryVector}::vector) AS "score"
      FROM "KnowledgeBase"
      WHERE "embedding" IS NOT NULL
        AND ("userId" IS NULL OR "userId" = ${dto.userId ?? null})
      ORDER BY "embedding" <=> ${queryVector}::vector
      LIMIT ${topK}
    `;
    //阈值过滤：低相关的召回宁可丢弃也不喂给模型（避免幻觉放大）
    return rows.filter(row => Number(row.score) >= threshold).map(row => ({ ...row, score: Number(row.score) }));
  }

  // ---------- 单词表导入 ----------
  // 从 WordBook 批量构建知识条目（标题=单词，正文=释义/词性/词形变化等）
  async ingestWordBook(dto: WordBookIngestDto): Promise<{ imported: number; total: number }> {
    const limit = Math.min(dto.limit ?? 2000, 20000);
    if (dto.tag && !ALLOWED_TAGS.includes(dto.tag as (typeof ALLOWED_TAGS)[number])) {
      throw new Error(`tag 仅支持：${ALLOWED_TAGS.join('/')}`);
    }
    const where = dto.tag
      ? { [dto.tag]: true, translation: { not: null } } //按考试标签筛
      : { bnc: { not: null } }; //默认按 BNC 语料库词频收录的词（更常用）
    const words = await this.prismaService.wordBook.findMany({
      where,
      orderBy: { bnc: 'asc' }, //词频高的排前面（bnc 为字符串，排序近似可用）
      take: limit,
    });
    const items: IngestItem[] = words.map(word => ({
      title: word.word,
      content: [
        `单词：${word.word}`,
        word.phonetic ? `音标：/${word.phonetic}/` : '',
        word.pos ? `词性：${word.pos}` : '',
        word.definition ? `英文释义：${word.definition}` : '',
        word.translation ? `中文释义：${word.translation}` : '',
        word.exchange ? `词形变化：${word.exchange}` : '',
        word.tag ? `考试标签：${word.tag}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
      userId: undefined, //单词库是公共知识
      source: 'WORD',
      sourceId: word.id, //幂等键
      meta: {
        word: word.word,
        pos: word.pos,
        translation: word.translation,
        tag: word.tag,
      },
    }));
    const imported = await this.ingest(items);
    return { imported, total: words.length };
  }

  // ---------- LangChain 检索工具 ----------
  // 交给 createAgent 的 tools，LLM 自主决定是否调用（真 ReAct）；
  // 工具闭包携带 userId，保证只检索公共知识 + 该用户私有知识
  searchTool(userId: string) {
    return tool(
      async ({ query }: { query: string }) => {
        try {
          const results = await this.search({ q: query, userId });
          if (results.length === 0) {
            return '知识库中没有找到相关内容，请基于你自己的知识回答，并告知用户知识库暂无该资料。';
          }
          return results
            .map(
              (r, i) =>
                `${i + 1}. 【${r.title}】(来源:${r.source} 相关度:${r.score.toFixed(2)})\n${r.content}`,
            )
            .join('\n---\n');
        } catch (error) {
          //工具失败不能炸掉整个 ReAct 链路，把错误信息交回给模型自行决策
          return `知识库检索失败：${(error as Error).message}`;
        }
      },
      {
        name: 'knowledgeSearch', //名字语义化且唯一
        description:
          '在英语学习知识库中做语义向量检索（RAG）。当用户询问单词的含义/用法/例句、或问题涉及学习资料与已保存的知识时调用，可返回单词释义和相关资料原文。',
        schema: {
          type: 'object',
          properties: {
            query: { type: 'string', description: '语义化的检索问题，如 "abandon 这个单词的意思和用法"' },
          },
          required: ['query'],
        },
      },
    );
  }
}
