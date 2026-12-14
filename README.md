<div align="center">

# DocuMind

**Ask your documents anything. Every answer cites its source, and every claim is checked.**

[![Live app](https://img.shields.io/badge/live_app-documind-1d1c1a?style=flat-square)](https://documind-ai-ashy-ten.vercel.app)
[![API](https://img.shields.io/badge/API-Hugging_Face_Space-f5d76e?style=flat-square)](https://cs-hug-documind.hf.space/docs)
[![CI](https://github.com/cs-gitrp/documind-backend/actions/workflows/ci.yml/badge.svg)](https://github.com/cs-gitrp/documind-backend/actions/workflows/ci.yml)
[![Case study](https://img.shields.io/badge/read-the_case_study-e2552b?style=flat-square)](https://github.com/cs-gitrp/documind-backend/blob/main/docs/CASE_STUDY.md)

<img src="docs/media/demo.gif" alt="DocuMind tour: home, library, a cited answer with evidence, the agent verifying its claims, history, benchmarks and MCP setup" width="900">

<sub>A live tour of every page: a cited answer with its evidence, the agent splitting a two-part question and verifying each claim, history, the benchmarks, and MCP setup.</sub>

</div>

This is the **web app** (Next.js): chat with streamed, cited answers, a live agent trace, an evidence rail, the
benchmarks dashboard and MCP setup. The API, agent, evals and MCP server are in
[documind-backend](https://github.com/cs-gitrp/documind-backend).
**[Read the case study →](https://github.com/cs-gitrp/documind-backend/blob/main/docs/CASE_STUDY.md)**

## Highlights

- **Measured, not guessed.** A public 54-question benchmark with paired-bootstrap 95% confidence intervals on
  every comparison. Production retrieval: **Hit@1 0.88 · Hit@5 0.98 · MRR 0.92**. The ablation found a real bug
  (reranking on the HyDE draft cost −0.23 Hit@1) and corrected an overclaim (hybrid vs BM25 is within noise).
- **Answers that are checked, not just generated.** Claim-level judging where every accepted claim must quote its
  passage word for word: **88% correct, 93% of claims grounded, 6/6 unanswerable questions declined.**
- **An agent that earns its cost where it matters.** LangGraph plan → retrieve → grade → rewrite → answer →
  verify. Multi-hop correctness **67% → 100%** (+33 pts, 95% CI +8..+67); elsewhere within noise, so RAG stays
  the default.
- **Prompt-injection defense, red-teamed.** Detection, fenced prompts and an output guard cut attack success
  **38% → 17%** with no loss in answer quality; residual attacks are reported, not hidden.
- **MCP server.** Your library inside Claude, Cursor or VS Code: search, ask, and `verify_answer` to fact-check
  any model's draft. Elicitation, progress, both protocol versions.
- **Production on free tiers.** Langfuse tracing with quality scores, LLM failover across Groq, Gemini and
  OpenRouter, data mirrored across restarts, daily fair-use limits, CI-gated deploys. Profiling cut retrieval
  from **9.5 s to 0.9 s** (thread pools vs the container's real CPU quota) and memory by half (ONNX, no PyTorch).

## See it

<table>
  <tr>
    <td width="50%" valign="top"><img src="docs/media/chat-rag.png" alt="Cited answer with the evidence rail: where each passage sits in the document"><br><sub>Cited answer with the evidence rail: where each passage sits in the document</sub></td>
    <td width="50%" valign="top"><img src="docs/media/chat-agent.png" alt="Agent mode: live plan and searches, then a claim-by-claim self-check with quotes"><br><sub>Agent mode: live plan and searches, then a claim-by-claim self-check with quotes</sub></td>
  </tr>
  <tr>
    <td width="50%" valign="top"><img src="docs/media/chat-guard.png" alt="Prompt-injection guard: a poisoned document's link disabled, the passage flagged"><br><sub>Prompt-injection guard: a poisoned document's link disabled, the passage flagged</sub></td>
    <td width="50%" valign="top"><img src="docs/media/settings-mcp.png" alt="Connect Claude, Cursor or VS Code over MCP with copy-ready setup"><br><sub>Connect Claude, Cursor or VS Code over MCP with copy-ready setup</sub></td>
  </tr>
  <tr>
    <td width="50%" valign="top"><img src="docs/media/bench-agent-vs-rag.png" alt="Agent vs RAG with 95% intervals: only the multi-hop gain is real"><br><sub>Agent vs RAG with 95% intervals: only the multi-hop gain is real</sub></td>
    <td width="50%" valign="top"><img src="docs/media/bench-significance.png" alt="Which pipeline steps survive a significance test"><br><sub>Which pipeline steps survive a significance test</sub></td>
  </tr>
  <tr>
    <td width="50%" valign="top"><img src="docs/media/library.png" alt="Library with shared sample documents, ready to try"><br><sub>Library with shared sample documents, ready to try</sub></td>
    <td width="50%" valign="top"><img src="docs/media/history.png" alt="Every conversation kept and searchable, per document"><br><sub>Every conversation kept and searchable, per document</sub></td>
  </tr>
  <tr>
    <td width="50%" valign="top"><img src="docs/media/bench-answers.png" alt="Answer quality: correctness, grounding and citations per question type"><br><sub>Answer quality: correctness, grounding and citations per question type</sub></td>
    <td width="50%" valign="top"><img src="docs/media/wake-up.png" alt="Free hosting sleeps when idle: the app explains the one-minute wake-up"><br><sub>Free hosting sleeps when idle: the app explains the one-minute wake-up</sub></td>
  </tr>
</table>

## Architecture

<img src="docs/media/architecture.svg" alt="DocuMind architecture" width="100%">

---

## What it does

- Upload PDF, DOCX, or TXT files and track indexing status (processing / indexed / failed)
- Chat over a document in **RAG mode**: hybrid BM25 + dense retrieval with cross-encoder reranking, with streamed responses and source citations
- **Agent mode** (LangGraph): splits multi-part questions, retries weak searches and self-checks every claim; the chat shows each step live and a claim-by-claim check under the answer
- Streamed responses with exact source citations per answer — document name, page number, retrieval score (`rrf_score` and `rerank_score` from the hybrid pipeline)
- Click any cited source to preview the exact retrieved passage
- Tune retrieval behavior from the Settings page: chunk size, overlap, response temperature and response mode. HyDE and multi-query expansion are request flags on the chat API (both off by default) with no UI toggle yet
- Manage documents: rename, download, delete, inspect metadata (pages, chunks, size, status)
- Browse conversation history and storage usage from the dashboard
- Global search across documents and conversations
- **Connect an AI assistant** (Settings): copy-ready MCP setup for Claude Code, Cursor, VS Code and Claude Desktop, so an assistant can search, cite and fact-check against your library
- **Browser extension** (Chrome, Edge, Brave, Firefox): add the page, PDF or YouTube video you're on and ask about it; citations highlight the passage on the page or play the video from that moment. Pair it with the web app (Settings) to share one library. See [extension/README.md](extension/README.md)
- A **Benchmarks** page with the retrieval ablation study: what each pipeline stage adds, the quality/latency trade-off, results by question type, and every benchmark question with which configuration found its evidence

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

In agent mode the backend streams answer tokens live and inserts tool markers (`[🔧 Used tool: search_document]`) between them so a UI can show which tools fired. Markers are not saved in history, and agent answers return the passages the search tools retrieved as sources.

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

Point this to wherever the backend is running — locally on port 8000 by default, or your deployed backend URL in production (it must be HTTPS, because the Vercel site is served over HTTPS).

Optional, for sign-in (Google, GitHub) and Google Drive import. Leave them out and the app stays anonymous, with no Drive button:

```env
AUTH_SECRET=            # Auth.js session encryption: openssl rand -base64 33
API_AUTH_SECRET=        # signs API tokens; the same value as the backend's API_AUTH_SECRET
GOOGLE_CLIENT_ID=       # OAuth web client: sign-in and the Drive Picker
GOOGLE_CLIENT_SECRET=
GOOGLE_API_KEY=         # restricted to the Google Picker API and this site
GOOGLE_APP_ID=          # the Google Cloud project number
GITHUB_ID=              # GitHub OAuth app
GITHUB_SECRET=
DROPBOX_APP_KEY=        # Dropbox Chooser; list this site under the app's Chooser/Saver domains
```

OAuth callbacks are `<site>/api/auth/callback/google` and `<site>/api/auth/callback/github`. The Drive Picker asks only for `drive.file` (the files a person picks), which needs no Google app verification.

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
│   └── settings/         # RAG tuning, MCP connection panel
├── components/           # Reusable UI components (shadcn/ui based)
│   ├── chat/             # Message bubbles, source citations, tool call display
│   ├── documents/        # Upload, status, metadata cards
│   ├── settings/         # Connect-an-AI-assistant (MCP) panel
│   └── ui/               # Base shadcn/ui primitives
├── lib/
│   └── api.ts            # API client — all backend communication centralised here
├── extension/            # Browser extension (Chromium + Firefox builds), see extension/README.md
├── public/
└── ...
```

---

## How it connects to the backend

All API calls are in `lib/api.ts`. Each browser gets an anonymous client identifier stored in `localStorage` and sent as an `X-Client-Id` header, keeping documents and chat history private per browser without requiring login.

The streaming chat response is consumed as a `ReadableStream` — tokens are appended to the message in real time, and the trailing `__SESSION_ID__...__SOURCES__[...]` frame is parsed out to attach source citations after the stream closes.

---

## Notes

- The backend runs free on a Hugging Face Space ([cs-hug-documind.hf.space](https://cs-hug-documind.hf.space)), deployed automatically from the backend repo; see its README for how.
- Retrieval quality comes from the backend's 54-question ablation benchmark (production pipeline: Hit@1 0.88, Hit@5 0.98, MRR 0.92). The Benchmarks page reads it live from `GET /api/eval/benchmark`.
- This project was built to understand the full lifecycle of a production-style RAG system: ingestion, hybrid retrieval, reranking, agentic tool use, evaluation and CI.

---

## License

This project is for educational and portfolio purposes.

## Author

**Chandan Singh**
[LinkedIn](https://www.linkedin.com/in/chandan-singh-a23563304/) · [GitHub](https://github.com/cs-gitrp)
