-- RAG 知识库（pgvector）
-- 前置条件：Postgres 镜像为 pgvector/pgvector:pg16（见根目录 docker-compose.yml）
CREATE EXTENSION IF NOT EXISTS vector;

-- CreateEnum
CREATE TYPE "KnowledgeSource" AS ENUM ('WORD', 'TEXT', 'CHAT');

-- CreateTable
CREATE TABLE "KnowledgeBase" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "source" "KnowledgeSource" NOT NULL DEFAULT 'TEXT',
    "sourceId" TEXT,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "meta" JSONB,
    "embedding" vector(1024),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KnowledgeBase_pkey" PRIMARY KEY ("id")
);

-- CreateIndex（幂等去重 + 用户过滤）
CREATE UNIQUE INDEX "KnowledgeBase_source_sourceId_key" ON "KnowledgeBase"("source", "sourceId");
CREATE INDEX "KnowledgeBase_userId_idx" ON "KnowledgeBase"("userId");

-- pgvector HNSW 近似最近邻索引（余弦距离，向量检索的核心索引）
-- HNSW：Hierarchical Navigable Small World，查询近似 O(logN)，支持高并发低延迟召回
CREATE INDEX "KnowledgeBase_embedding_hnsw_idx"
  ON "KnowledgeBase" USING hnsw ("embedding" vector_cosine_ops);
