# DocuMind AI — Frontend

The frontend for **DocuMind AI**, a production-grade Retrieval-Augmented Generation (RAG) platform that turns your documents into a searchable, conversational knowledge base.

This repo is the Next.js client — upload, chat, agent mode, history, and settings UI — that talks to the [DocuMind AI backend](https://github.com/cs-gitrp/documind-backend).

**Live demo:** [documind-ai-ashy-ten.vercel.app](https://documind-ai-ashy-ten.vercel.app)
**Backend repo:** [github.com/cs-gitrp/documind-backend](https://github.com/cs-gitrp/documind-backend)

---

## What it does

- Upload PDF, DOCX, or TXT files and track indexing status (processing / indexed / failed)
- Chat in two modes:
  - **RAG mode** — hybrid BM25 + dense retrieval with cross-encoder reranking and HyDE query rewriting; streamed responses with source citations
  - **Agent mode** — LLM drives a tool-calling loop (document search, cross-document search, calculator, metadata extraction, section summariser); shows which tools were invoked per turn
- Streamed responses with exact source citations per answer — document name, page number, retrieval score (`rrf_score` and `rerank_score` from the hybrid pipeline)
- Click any cited source to preview the exact retrieved passage
- Tune retrieval behavior from the UI: chunk size, overlap, response temperature, response mode (concise / detailed / bullet-point), HyDE on/off, multi-query expansion on/off
- Manage documents: rename, download, delete, inspect metadata (pages, chunks, size, status)
- Browse conversation history and storage usage from the dashboard
- Global search across documents and conversations

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js (App Router) + TypeScript |
| Styling | Tailwind CSS + shadcn/ui |
| Deployment | Vercel |

---

## Chat Modes

The chat request sends a `mode` field to the backend:

```ts
// lib/api.ts
{
  query: string,
  document_id: string,
  mode: "rag" | "agent",       // switch between retrieval and agentic loop
  use_hyde: boolean,            // HyDE query rewriting (default: true)
  use_multi_query: boolean      // multi-query expansion (default: false)
}
```

**RAG mode** runs the 4-stage hybrid retrieval pipeline:
```
HyDE rewrite → BM25 + FAISS → RRF fusion → FlashRank reranker → grounded answer
```

**Agent mode** runs a tool-calling loop where the LLM decides what to search and compute:
```
Question → LLM + tools → tool executes → result in context → repeat → final answer
```

The streaming response in agent mode includes tool invocation markers (`[🔧 Used tool: search_document]`) so the UI can surface which tools fired per turn.

---

## Source Citations

Every RAG response returns sources with full retrieval scores:

```json
{
  "chunk_id": 12,
  "page": 4,
  "score": 0.874,
  "rrf_score": 0.0312,
  "rerank_score": 0.874,
  "text": "..."
}
```

`rerank_score` is the final cross-encoder score from FlashRank. `rrf_score` is the Reciprocal Rank Fusion score before reranking. Both are shown in the source preview so retrieval quality is transparent, not a black box.

---

## Getting Started

### Prerequisites

- Node.js 18+
- A running instance of the [DocuMind AI backend](https://github.com/cs-gitrp/documind-backend)

### Installation

```bash
git clone https://github.com/cs-gitrp/documind-ai.git
cd documind-ai
npm install
```

### Environment Variables

Create a `.env.local` file in the project root:

```env
NEXT_PUBLIC_API_URL=http://127.0.0.1:8000
```

Point this to wherever the backend is running — locally on port 8000 by default, or your deployed Cloud Run URL in production.

### Run locally

```bash
npm run dev
```

App available at `http://localhost:3000`. Backend must be running separately (see backend repo).

### Run with full stack (Docker)

The backend repo includes a `docker-compose.yml` that spins up both services:

```bash
# from documind-backend/
docker compose up --build
```

Frontend at `http://localhost:3000`, backend at `http://localhost:8000`.

---

## Project Structure

```
documind-ai/
├── app/                  # Next.js App Router pages
│   ├── page.tsx          # Dashboard — document list, storage stats
│   ├── chat/             # Chat interface — RAG and agent modes
│   ├── history/          # Conversation history browser
│   └── settings/         # RAG parameter tuning UI
├── components/           # Reusable UI components (shadcn/ui based)
│   ├── chat/             # Message bubbles, source citations, tool call display
│   ├── documents/        # Upload, status, metadata cards
│   └── ui/               # Base shadcn/ui primitives
├── lib/
│   └── api.ts            # API client — all backend communication centralised here
├── public/
└── ...
```

---

## How it connects to the backend

All API calls are in `lib/api.ts`. Each browser gets an anonymous client identifier stored in `localStorage` and sent as an `X-Client-Id` header, keeping documents and chat history private per browser without requiring login.

The streaming chat response is consumed as a `ReadableStream` — tokens are appended to the message in real time, and the trailing `__SESSION_ID__...__SOURCES__[...]` frame is parsed out to attach source citations after the stream closes.

---

## Notes

- The backend now deploys to **GCP Cloud Run** via GitHub Actions CI/CD (see backend repo) rather than Render's free tier — no cold start resets, no ephemeral disk.
- RAG evaluation results (Hit@5: 100%, MRR: 0.95, Faithfulness: 77.3%) are produced by the backend's eval pipeline and are not surfaced in the UI — they live in `GET /api/eval/results/{doc_id}` on the backend.
- This project was built to understand the full lifecycle of a production-style RAG system: ingestion, hybrid retrieval, reranking, agentic tool use, evaluation, containerisation, and CI/CD.

---

## License

This project is for educational and portfolio purposes.

## Author

**Chandan Singh**
[LinkedIn](https://www.linkedin.com/in/chandan-singh-a23563304/) · [GitHub](https://github.com/cs-gitrp)
