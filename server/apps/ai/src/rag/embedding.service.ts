// Embedding 服务：对接 OpenAI 兼容的 /v1/embeddings 接口
// 默认硅基流动 + BAAI/bge-m3（1024 维，中文语义友好，开发期免费）
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export type EmbeddingBatch = {
  index: number;
  embedding: number[];
};

@Injectable()
export class EmbeddingService {
  constructor(private readonly configService: ConfigService) {}

  get model(): string {
    return this.configService.get<string>('EMBEDDING_MODEL') ?? 'BAAI/bge-m3';
  }

  get dimensions(): number {
    return Number(this.configService.get('EMBEDDING_DIMENSIONS') ?? 1024);
  }

  get topK(): number {
    return Number(this.configService.get('RAG_TOP_K') ?? 5);
  }

  get scoreThreshold(): number {
    return Number(this.configService.get('RAG_SCORE_THRESHOLD') ?? 0.3);
  }

  private get baseUrl(): string {
    return this.configService.get<string>('EMBEDDING_BASE_URL') ?? 'https://api.siliconflow.cn/v1';
  }

  private get apiKey(): string | undefined {
    return this.configService.get<string>('EMBEDDING_API_KEY');
  }

  // 批量向量化：input 传字符串数组，返回按 index 还原顺序的向量矩阵
  async embed(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) return [];
    const apiKey = this.apiKey;
    if (!apiKey) {
      throw new Error('EMBEDDING_API_KEY 未配置，无法调用向量化服务（见 server/.env 的 RAG 配置段）');
    }
    const res = await fetch(`${this.baseUrl}/embeddings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: this.model, //模型名
        input: texts, //批量输入
      }),
    });
    if (!res.ok) {
      throw new Error(`Embedding 请求失败：${res.status} ${await res.text()}`);
    }
    const { data } = (await res.json()) as { data: EmbeddingBatch[] };
    return data
      .sort((a, b) => a.index - b.index) //接口不保证顺序，按 index 还原
      .map(item => {
        if (item.embedding.length !== this.dimensions) {
          throw new Error(
            `向量维度不匹配：模型返回 ${item.embedding.length} 维，配置 EMBEDDING_DIMENSIONS=${this.dimensions}。请同步修改 schema/migration 的 vector(1024)`,
          );
        }
        return item.embedding;
      });
  }

  async embedOne(text: string): Promise<number[]> {
    const [vec] = await this.embed([text]);
    return vec!;
  }
}
