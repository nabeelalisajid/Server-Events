# Advanced RAG

A full-stack **Retrieval-Augmented Generation** application built on an Nx
monorepo: a **NestJS** backend that runs the retrieval/generation pipeline and a
**Next.js** frontend with a streaming chat UI.

## What makes it "advanced"

| Technique | How it's implemented |
|---|---|
| **Local embeddings (no key)** | Dense vectors via [transformers.js](https://github.com/huggingface/transformers.js) (`all-MiniLM-L6-v2`) running in-process — no embedding API key required. |
| **Hybrid search** | Dense (vector) **+** sparse (BM25) retrieval, fused server-side in **Qdrant** with Reciprocal Rank Fusion. |
| **Reranking** | A local cross-encoder (`ms-marco-MiniLM-L-6-v2`) re-scores candidates for precision; falls back to hybrid order if unavailable. |
| **Query rewriting** | The LLM rewrites each (conversational) question into a standalone search query before retrieval. |
| **Conversational memory** | Prior turns are passed to both rewriting and answer generation. |
| **Streaming + citations** | The answer streams token-by-token over **Server-Sent Events**, with inline `[n]` citations linked to source chunks. |
| **Provider-agnostic LLM** | `LlmProvider` interface with a Claude implementation and a deterministic **mock** fallback, so the whole pipeline runs offline without a key. |

## Architecture

```
Upload ─▶ extract text ─▶ chunk (overlap) ─▶ embed (dense + BM25) ─▶ Qdrant
                                                                       │
Question ─▶ rewrite (LLM) ─▶ hybrid search (RRF) ─▶ rerank ──────────▶│
                                                                       ▼
                                   build cited context ─▶ stream answer (SSE)
```

- **Backend** — `apps/backend/api` (NestJS). Pipeline modules live in
  `src/rag/` (`embeddings`, `vector-store`, `ingestion`, `rerank`, `retrieval`,
  `llm`, `chat`).
- **Frontend** — `apps/frontend/fe` (Next.js App Router). Chat UI in
  `app/components/Chat.tsx`, API/SSE client in `app/lib/api.ts`.

## Prerequisites

- Node 18+ (tested on 22)
- Docker (for Qdrant)
- Outbound access to `huggingface.co` on first run (to download the embedding +
  reranker models, ~120 MB, cached afterwards)

## Setup

```bash
# 1. Install dependencies
#    --ignore-scripts skips sharp/onnxruntime native builds we don't need;
#    transformers.js falls back to its WASM runtime.
npm install --ignore-scripts

# 2. Start Qdrant
docker compose up -d

# 3. Configure environment
cp .env.example .env
#    Optional: set ANTHROPIC_API_KEY for real generation.
#    Without it, the app uses the offline "mock" provider.
```

## Run

```bash
# Backend  → http://localhost:3333/api
npm run be

# Frontend → http://localhost:4200   (in a second terminal)
npm run fe
```

Open the frontend, upload a few documents (PDF / txt / md / csv / json / html),
then ask questions. Answers stream in with citations to the source chunks.

## Configuration

All settings live in `.env` (see `.env.example`): `LLM_PROVIDER`,
`ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `QDRANT_URL`, model names, and retrieval
tuning (`RETRIEVAL_TOP_K`, `RERANK_TOP_N`, `CHUNK_SIZE`, `CHUNK_OVERLAP`).

## API

| Method | Route | Purpose |
|---|---|---|
| `POST` | `/api/documents/upload` | Upload + index a document (multipart `file`). |
| `GET`  | `/api/documents/stats` | Indexed chunk count. |
| `POST` | `/api/chat/stream` | RAG turn; streams SSE events (`status`, `rewritten_query`, `citations`, `token`, `usage`, `done`). |

## Extending it

- **Swap the LLM provider** — implement `LlmProvider`
  (`src/rag/llm/llm-provider.interface.ts`) and register it in
  `llm.factory.ts`. Nothing else in the pipeline changes.
- **Swap embeddings** — change `EMBEDDING_MODEL`, or replace `EmbeddingsService`
  with a Voyage/OpenAI-backed implementation.

## Notes

- Behind a corporate proxy, the backend honours `HTTPS_PROXY` / `NO_PROXY` for
  model downloads (via undici's `EnvHttpProxyAgent`) — inert when unset.
- BM25 corpus statistics persist to `.rag-data/sparse-stats.json`.
