/**
 * Every number on the Inside page, with the file it comes from in documind-backend. Nothing here is estimated:
 * if a figure isn't in the code, a results file or the design notes, it isn't on the page.
 */
export const REPO = 'https://github.com/cs-gitrp/documind-backend/blob/main/'

export type Spec = { label: string; value: string; src?: string }

export const COUNTS: Spec[] = [
  { label: 'Service modules', value: '98', src: 'services/' },
  { label: 'API endpoints', value: '132', src: 'routers/' },
  { label: 'Tests', value: '708', src: 'tests/' },
  { label: 'Eval suites', value: '30', src: 'evals/' },
  { label: 'Cost a month', value: '₹0' },
]

/** The parts of the machine, top to bottom, as the cover draws them apart. */
export const PARTS = [
  { n: 1, name: 'Where you ask', parts: 'Web app · browser extension · Telegram · MCP clients', at: 'Vercel, Chrome, your assistant' },
  { n: 2, name: 'The API', parts: 'FastAPI · 132 endpoints · answers streamed as they’re written', at: 'Hugging Face Space' },
  { n: 3, name: 'The services', parts: 'Routing · hybrid search · reranker · agent · verifier · queue · guard', at: '98 modules' },
  { n: 4, name: 'Its own models', parts: 'Intent (M1) · verifier (M2) · entities (M4) · embedder · reranker, all on ONNX', at: 'CPU, no PyTorch' },
  { n: 5, name: 'Memory', parts: 'FAISS + BM25 per document · SQLite or Postgres · Redis · private dataset backup', at: 'restored on every start' },
  { n: 6, name: 'The language models', parts: 'Groq → Gemini → OpenRouter, behind one router with a circuit breaker', at: 'free tiers, no card' },
] as const

export const CHAPTERS = [
  { id: 'journey', n: 1, title: 'One question, end to end' },
  { id: 'reading', n: 2, title: 'Reading a document' },
  { id: 'finding', n: 3, title: 'Finding the line' },
  { id: 'thinking', n: 4, title: 'When one search isn’t enough' },
  { id: 'models', n: 5, title: 'Talking to the models' },
  { id: 'reach', n: 6, title: 'Reaching other apps' },
  { id: 'guard', n: 7, title: 'Standing guard' },
  { id: 'scale', n: 8, title: 'Built to scale' },
  { id: 'trained', n: 9, title: 'Models trained for it' },
  { id: 'measured', n: 10, title: 'Measured, every day' },
] as const

/** Chapter 1: the stations a question passes, in order. */
export const STATIONS = [
  {
    key: 'route',
    name: 'Route',
    what: 'A small model of DocuMind’s own reads the question and picks the path: a quick reply, a single search, the research agent, the document’s brief, or a drawing.',
    specs: [
      { label: 'Model', value: 'M1 intent, ONNX', src: 'services/intent.py' },
      { label: 'Time', value: '5.6 ms' },
      { label: 'Paths', value: '6', src: 'services/routing.py' },
    ],
  },
  {
    key: 'search',
    name: 'Search two ways',
    what: 'The question is searched by meaning (FAISS vectors) and by exact words (BM25) at once, and the two ranked lists are merged.',
    specs: [
      { label: 'Fusion', value: 'RRF, k = 60', src: 'services/retrieval.py' },
      { label: 'Weights', value: '0.6 meaning · 0.4 words' },
      { label: 'Candidates', value: '4 × top k' },
    ],
  },
  {
    key: 'rerank',
    name: 'Rerank',
    what: 'A cross-encoder reads the question beside each candidate and scores how well it answers it. This is the stage that moves the right passage to the top.',
    specs: [
      { label: 'Model', value: 'ms-marco-MiniLM-L-12', src: 'services/retrieval.py' },
      { label: 'Hit@1', value: '0.60 → 0.88', src: 'evals/benchmark/RESULTS.md' },
      { label: 'Median', value: '905 ms' },
    ],
  },
  {
    key: 'write',
    name: 'Write, citing',
    what: 'The answer is written from the top passages only, with a [n] after each claim, and streamed to you word by word with markers for the steps behind it.',
    specs: [
      { label: 'Streamed', value: 'text/plain, chunked', src: 'routers/chat.py' },
      { label: 'Markers', value: 'step · claims · coverage · guard' },
    ],
  },
  {
    key: 'check',
    name: 'Check every claim',
    what: 'Each sentence is split into claims and checked against its passage. The trained verifier decides the clear ones; only the unsure ones go to a language model.',
    specs: [
      { label: 'Verifier', value: 'M2, DeBERTa-v3', src: 'services/claim_check.py' },
      { label: 'Fewer LLM calls', value: '17%', src: 'training/m2_verifier/results.json' },
      { label: 'Per claim', value: '131 ms' },
    ],
  },
  {
    key: 'remember',
    name: 'Remember',
    what: 'The checked answer is kept. A later question that means the same, with the same numbers and names, gets it back at once.',
    specs: [
      { label: 'Match', value: 'cosine ≥ 0.95 + same numbers', src: 'services/answer_cache.py' },
      { label: 'False hits', value: '0 of 304 near-misses' },
    ],
  },
] as const
