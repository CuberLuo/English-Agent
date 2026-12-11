-- 首次初始化时自动执行（仅容器首次建库时运行一次）
-- AI 服务的 LangGraph PostgresSaver 用这个库（对应 .env 的 AI_DATABASE_URL）
CREATE DATABASE langchain;
