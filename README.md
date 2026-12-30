<div align="center">

# DocuMind

**Ask your documents anything. Every answer cites its source, and every claim is checked.**

[![Live app](https://img.shields.io/badge/live_app-documind-1d1c1a?style=flat-square)](https://documind-ai-ashy-ten.vercel.app)
[![API](https://img.shields.io/badge/API-Hugging_Face_Space-f5d76e?style=flat-square)](https://cs-hug-documind.hf.space/docs)
[![CI](https://github.com/cs-gitrp/documind-backend/actions/workflows/ci.yml/badge.svg)](https://github.com/cs-gitrp/documind-backend/actions/workflows/ci.yml)
[![Case study](https://img.shields.io/badge/read-the_case_study-e2552b?style=flat-square)](https://github.com/cs-gitrp/documind-backend/blob/main/docs/CASE_STUDY.md)

</div>

<img src="docs/media/tour-1.webp" alt="The story, in one scroll: how a question becomes a checked answer" width="100%">

<p align="center"><sub>The story, in one scroll: the home page plays how a question becomes a checked answer. The rest of the tour is <a href="#the-tour">below</a>.</sub></p>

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

## The tour

Every frame is the real app on real documents, recorded at 1920 × 1080 and shown at 1280 wide, 20 frames a second, played at 1.5×; waits for an answer are sped up further. Each chapter plays by itself and starts again at the end.

### 2 · Your library, and <i>asking it</i>

The shelf, the covers and the list; a lease opened and asked, each sentence tied to its passage; the tools; then a question across everything.

<img src="docs/media/tour-2.webp" alt="Your library, and asking it: the shelf, a lease asked and cited, the tools, a question across everything" width="100%">

### 3 · Compare, collect, <i>keep</i>

Two leases side by side, a collection and its map, the notebook and the history.

<img src="docs/media/tour-3.webp" alt="Compare, collect, keep: two leases side by side, a collection and its map, the notebook and the history" width="100%">

### 4 · Beside every page, plugged into <i>your apps</i>

The browser extension's page, and the switchboard of connectors.

<img src="docs/media/tour-4.webp" alt="Beside every page, plugged into your apps: the extension and the connectors" width="100%">

### 5 · Measured, and <i>taken apart</i>

Benchmarks, the workshop manual, the trained models, settings and search.

<img src="docs/media/tour-5.webp" alt="Measured, and taken apart: benchmarks, the workshop manual, the trained models, settings and search" width="100%">

## See it

<sub>Full HD, light theme. Click a picture for full size.</sub>

<table>
  <tr>
    <td width="50%" valign="top"><a href="docs/media/home.png"><img src="docs/media/home.png" alt="Home: ask your files anything, and see the exact line"></a><br><sub>Home: ask your files anything, and see the exact line</sub></td>
    <td width="50%" valign="top"><a href="docs/media/library.png"><img src="docs/media/library.png" alt="The library as a shelf: each book opens to its real first page"></a><br><sub>The library as a shelf: each book opens to its real first page</sub></td>
  </tr>
  <tr>
    <td width="50%" valign="top"><a href="docs/media/answer.png"><img src="docs/media/answer.png" alt="An answer, with a line from the sentence to the passage it came from"></a><br><sub>An answer, with a line from the sentence to the passage it came from</sub></td>
    <td width="50%" valign="top"><a href="docs/media/compare.png"><img src="docs/media/compare.png" alt="Two versions side by side, every difference cited"></a><br><sub>Two versions side by side, every difference cited</sub></td>
  </tr>
  <tr>
    <td width="50%" valign="top"><a href="docs/media/collections.png"><img src="docs/media/collections.png" alt="Folders you can ask as one, and share with a team"></a><br><sub>Folders you can ask as one, and share with a team</sub></td>
    <td width="50%" valign="top"><a href="docs/media/notebook.png"><img src="docs/media/notebook.png" alt="Pin what matters, then have it written up as a cited report"></a><br><sub>Pin what matters, then have it written up as a cited report</sub></td>
  </tr>
  <tr>
    <td width="50%" valign="top"><a href="docs/media/connectors.png"><img src="docs/media/connectors.png" alt="Plug your apps in by their cords"></a><br><sub>Plug your apps in by their cords</sub></td>
    <td width="50%" valign="top"><a href="docs/media/extension.png"><img src="docs/media/extension.png" alt="The browser extension, beside any page"></a><br><sub>The browser extension, beside any page</sub></td>
  </tr>
  <tr>
    <td width="50%" valign="top"><a href="docs/media/benchmarks.png"><img src="docs/media/benchmarks.png" alt="Every benchmark question is a page; the yellow line is where the right passage came"></a><br><sub>Every benchmark question is a page; the yellow line is where the right passage came</sub></td>
    <td width="50%" valign="top"><a href="docs/media/inside.png"><img src="docs/media/inside.png" alt="How it works, taken apart and measured"></a><br><sub>How it works, taken apart and measured</sub></td>
  </tr>
  <tr>
    <td width="50%" valign="top"><a href="docs/media/models.png"><img src="docs/media/models.png" alt="The small models DocuMind trained, against what they replaced"></a><br><sub>The small models DocuMind trained, against what they replaced</sub></td>
    <td width="50%" valign="top"><a href="docs/media/history.png"><img src="docs/media/history.png" alt="Every conversation by day"></a><br><sub>Every conversation by day</sub></td>
  </tr>
  <tr>
    <td width="50%" valign="top"><a href="docs/media/picture.png"><img src="docs/media/picture.png" alt="Ask for a picture: drawn for you, and labelled as an AI illustration"></a><br><sub>Ask for a picture: drawn for you, and labelled as an AI illustration</sub></td>
    <td width="50%" valign="top"><a href="docs/media/page-picture.png"><img src="docs/media/page-picture.png" alt="An explainer opens with a picture under its title; every fact below is checked"></a><br><sub>An explainer opens with a picture under its title; every fact below is checked</sub></td>
  </tr>
</table>

## Architecture

<img src="docs/media/architecture.svg" alt="DocuMind architecture" width="100%">

---

## What it does

- **Ask** one document, a few, a collection or everything you have. Each sentence of an answer cites the passage it came
  from, and the passage opens on its page. What your files don't cover is looked up on the web, and labelled as that.
- **Collect:** group files into collections, ask them as one, compare versions, and share them with people by link, with comments.
- **Make something of it:** explainers, infographics, mind maps, quizzes, flashcards, a two-voice audio overview, cited reports.
- **Pictures, drawn for you:** say "draw an image of…", and explainers and reports open with a picture under their title.
  Each is labelled as an AI illustration, never a source of facts; only a short description leaves for drawing, never
  your files, and every picture is checked before it's shown.
- **Act on it:** deadlines into your calendar, to-dos into Linear, Jira or GitHub, always after you say yes.
- **Ask from anywhere:** a [browser extension](extension/README.md) for any page, PDF or YouTube video; Telegram; and Claude,
  Cursor or VS Code over MCP.
- **By voice**, in English and Hindi, or with a model that runs **in your own browser** (private mode).
- **In the open:** the Benchmarks and Models pages show how often it's right, and where it isn't.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js (App Router) + TypeScript |
| Styling | Tailwind CSS + Base UI |
| Motion | GSAP, three.js, React view transitions |
| Deployment | Vercel |

---

## How an answer is made

```
question -> hybrid search (BM25 + vectors, fused) -> a second model re-reads the best passages -> cited answer -> checks
```

**Auto** picks the way for you: a fast answer, or the **research agent** (plan, search, grade, rewrite, answer, check every
claim) for questions with several parts. The answer arrives as a stream; markers in it carry the route, the steps, the
checks and the sources, and `lib/chat-stream.ts` reads them.

---

## Getting Started

### Prerequisites

- Node.js 18+
- A running instance of the [DocuMind AI backend](https://github.com/cs-gitrp/documind-backend)

### Installation

```bash
git clone https://github.com/cs-gitrp/documind-ai.git
cd documind-AI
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

The four browser-side keys (`GOOGLE_CLIENT_ID`, `GOOGLE_API_KEY`, `GOOGLE_APP_ID`, `DROPBOX_APP_KEY`) can also be set with a
`NEXT_PUBLIC_` prefix, as Vercel suggests; either name works. They are read when the site is built, so redeploy after changing them.

OAuth callbacks are `<site>/api/auth/callback/google` and `<site>/api/auth/callback/github`. The Drive Picker asks only for `drive.file` (the files a person picks), which needs no Google app verification.

### Run locally

```bash
npm run dev          # http://localhost:3000, while you work on it
npm run build        # always this, not `next build`: it copies the PDF viewer's files first
npm start
```

The backend runs separately (see its repo).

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
documind-AI/
├── app/                  # pages: home, documents, chat, collections, notebook, history, connectors, benchmarks, models, settings ...
├── components/
│   ├── home/             # the opening film and the 3D tour (GSAP, three.js)
│   ├── chat/             # answers, the evidence beside them, voice, the new chat screen
│   ├── documents/        # the library: shelf, covers, list
│   ├── connectors/       # the switchboard and its cords
│   ├── shared/           # headlines, the highlighter, the cord that came loose (404)
│   └── ui/               # base pieces (menus, dialogs, sheets)
├── lib/                  # api.ts is every call to the backend; chat-stream.ts reads an answer as it arrives
├── extension/            # the browser extension (Chromium and Firefox), see extension/README.md
└── public/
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

© 2026 Chandan Singh. All rights reserved.

The code is public to be read, not reused: copying, redeploying or presenting any part of DocuMind as
your own needs written permission. See [LICENSE](LICENSE).

## Author

**Chandan Singh**
[LinkedIn](https://www.linkedin.com/in/chandan-singh-a23563304/) · [GitHub](https://github.com/cs-gitrp)
