// RAG 请求/响应类型
export type IngestSource = 'WORD' | 'TEXT' | 'CHAT';

export type IngestItem = {
  title: string; //标题（如单词本身）
  content: string; //正文
  userId?: string; //为空表示公共知识
  source?: IngestSource; //来源，默认 TEXT
  sourceId?: string; //来源业务ID，用于幂等
  meta?: Record<string, unknown>; //附加元信息
};

export type WordBookIngestDto = {
  limit?: number; //最多导入多少个单词，默认 2000
  tag?: string; //考试标签过滤：zk/gk/cet4/cet6/ky/toefl/ielts/gre
};

export type SearchDto = {
  q: string; //检索问题
  userId?: string; //用户id（公共知识 + 该用户私有知识一起查）
  topK?: number; //返回条数，默认 RAG_TOP_K
};
