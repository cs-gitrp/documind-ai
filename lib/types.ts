export type DocStatus = 'indexed' | 'processing' | 'failed' | 'error'

export interface DocumentItem {
  id: string
  filename: string
  fileType: string
  sizeBytes: number
  status: DocStatus
  uploadedAt: Date
  pages: number
  chunks: number
  summary: string
  /** Shared sample document: visible to everyone, read-only. */
  demo: boolean
  /** Signed, expiring token that opens the original file (the API gives one per listed document). */
  downloadToken?: string
  /** While indexing: what the server is doing now ("Reading scanned page 3 of 12"). */
  progress?: string
  /** R5: place in line for indexing (0 = running, 1 = next, n = n-1 start first) */
  queuePosition?: number
  /** U1: pages without a text layer that were read by OCR, and pages over the OCR limit left unread. */
  ocrPages?: number
  ocrSkippedPages?: number
  /** Why indexing failed, when the server knows. */
  error?: string
  /** D5: the web page or PDF link it was imported from */
  sourceUrl?: string
  /** where it came from when there's no lasting link to show, e.g. 'dropbox' */
  origin?: string
  /** 2.1: the earlier version this document replaces */
  previousId?: string
  /** ISO code when the text isn't English ('hi', 'es'): indexed with the multilingual model */
  language?: string
  /** personal data found by the scan after upload (services/privacy.py) */
  privacy?: { total: number; counts: Record<string, number>; artifact_id: string }
  /** D4: a video transcript imported by the extension; page n starts at timestamps[n-1] seconds */
  media?: { kind: 'youtube'; timestamps: number[] }
}

/** A retrieved passage the answer was grounded on. */
export interface Source {
  chunkId: number
  page: number
  /** Reranker relevance (0..1) when available, else the RRF score. */
  score: number
  rrfScore: number
  rerankScore: number
  text: string
  docId?: string
  filename: string
  /** The passage contains text addressed to an AI (possible prompt injection). */
  flagged?: boolean
  /** Cited by the document brief (auto mode summaries), not found by a search: no retrieval scores. */
  origin?: 'brief'
  /** U1: a table read from the page image, or a chart described by a model (approximate values). */
  kind?: 'table' | 'figure'
}

export type ChatMode = 'rag' | 'agent' | 'auto'

/** C2 auto mode: how DocuMind chose to answer (services/routing.py). */
export interface RouteInfo {
  route: 'rag' | 'agent' | 'brief' | 'smalltalk'
  intent: 'smalltalk' | 'fact' | 'opinion' | 'multi_part' | 'visual' | 'summary'
  reason: string
  confidence: number
  /** 'model' (M1) or 'rules' (fallback) */
  source: string
  ms: number
}

/** One step reported by the LangGraph agent while it works. */
export interface AgentStep {
  type: 'step'
  name: 'plan' | 'retrieve' | 'grade' | 'rewrite' | 'answer' | 'verify'
  sub_questions?: string[]
  query?: string
  passages?: number
  best_score?: number
  weak?: string[]
  strong?: number
  from?: string
  to?: string
}

/** A claim from the agent's self-check, with its verified supporting quote. */
export interface CheckedClaim {
  text: string
  cited?: number[]
  /** 'unverified': the verifier model was unsure and the LLM check was unavailable */
  supported: 'yes' | 'partial' | 'no' | 'n/a' | 'unverified'
  /** who decided: the trained verifier (M2), the LLM, a rule, or nobody */
  checker?: 'model' | 'llm' | 'rules' | 'none'
  confidence?: number
  supported_raw?: string
  evidence?: string
  evidence_verified?: boolean
}

/** Per-request performance, measured on the server (also sent to Langfuse when enabled). */
export interface TraceSummary {
  total_ms: number
  retrieval_ms: number
  llm_ms: number
  llm_calls: number
  tokens_in: number
  tokens_out: number
  models: string[]
  traced: boolean
  /** id of the saved answer (newer backends), used for feedback */
  message_id?: string
}

export interface GuardNotice {
  leaked: boolean
  blocked_urls: string[]
  images_removed: number
  /** 1-based numbers of sources with instruction-like text */
  flagged: number[]
}

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: Date
  sources?: Source[]
  /** Agent mode: tools called while producing this answer, in order. */
  tools?: string[]
  /** Agent mode: graph steps, in order. */
  steps?: AgentStep[]
  /** Agent mode: self-check verdicts (null = check failed, undefined = not yet) */
  claims?: CheckedClaim[] | null
  perf?: TraceSummary
  /** Prompt-injection guard report, when it found something. */
  guard?: GuardNotice
  status?: 'streaming' | 'done' | 'error' | 'stopped'
  /** The pipeline that produced the answer (auto mode resolves to rag or agent). */
  mode?: 'rag' | 'agent'
  /** Auto mode: the route DocuMind chose, and why. */
  route?: RouteInfo
  /** S4: drawn as a diagram, flowchart, timeline, chart or table (content keeps the same answer as text). */
  visual?: VisualAnswer | PageVisual | ImageVisual | ExtractionVisual | ResearchVisual
  /** R2: which parts of the question the answer covers. */
  coverage?: Coverage
  /** C3: reused from an earlier identical question. */
  cached?: CachedInfo
  /** private mode: written by a model in this browser (lib/private-llm.ts) */
  private?: PrivateInfo
  /** C4: the web lookup that continued an answer the document couldn't give. */
  web?: WebLookup
  /** The answer's id on the server (needed to rate it). */
  serverId?: string
  /** This browser's rating of the answer. */
  feedback?: Feedback | null
  /** User message: asked by voice. */
  spoken?: boolean
  /** Assistant message answered aloud (T1): language and measured latencies. */
  voice?: { lang: string; heardMs?: number; firstAudioMs?: number }
}

/** Where a generated item came from in the document. */
export interface ChunkRef {
  chunk_id: number
  page: number
}

/** S1: the document brief (services/brief.py). Every item cites the passages it came from. */
export interface DocBrief {
  title: string
  summary: { text: string; cites: ChunkRef[]; support?: string | null }[]
  key_numbers: { label: string; value: string; cites: ChunkRef[] }[]
  outline: { title: string; level: number; page: number; source: 'bookmarks' | 'derived' }[]
  glossary: { term: string; definition: string; cites: ChunkRef[] }[]
  questions: string[]
  stats: Record<string, number | boolean>
}

/** A generated view of a document (brief, map, …), built in the background. */
export interface Artifact<P = unknown> {
  id: string
  doc_id: string
  kind: string
  status: 'queued' | 'running' | 'ready' | 'failed'
  payload: P | null
  error: string | null
  models: string[]
  progress: { message: string; pct?: number } | null
  /** R5: place in line while it waits (1 = next, n = n-1 start first) */
  queue_position?: number | null
}

/** C1: suggested next questions for one answer ("recovery" = after a refusal). */
export interface FollowUps {
  kind: 'next' | 'recovery'
  questions: string[]
}

export type FeedbackReason = 'wrong' | 'not_cited' | 'incomplete' | 'other'

export interface Feedback {
  rating: 1 | -1
  reason?: FeedbackReason | null
}

export interface QualityReport {
  days: number
  total: number
  up: number
  down: number
  satisfaction: number | null
  reasons: Record<FeedbackReason | 'unspecified', number>
  by_mode: Record<string, { up: number; down: number }>
  daily: { day: string; up: number; down: number }[]
  my_thumbs_down: {
    message_id: string
    session_id: string
    question: string
    answer: string
    reason: FeedbackReason | null
    comment: string | null
    mode: string | null
  }[]
}

export interface FeatureInfo {
  features: Record<string, boolean>
  quota: Record<string, { used: number; budget: number | null; left_pct: number | null }>
  gpu: { zerogpu: boolean; enabled: boolean }
  /** days a document is kept; null or missing where nothing is deleted */
  retention_days?: number | null
}

export interface SessionItem {
  id: string
  title: string
  documentId: string
  documentName: string
  /** chats across documents: their chosen documents, or 'all' for the whole library */
  sources?: 'all' | string[]
  /** 2.1: a chat over a collection (its documents at question time) */
  collectionId?: string
  messageCount: number
  createdAt: Date
  updatedAt: Date
}

export interface StorageStats {
  documents_mb: number
  index_mb: number
  total_mb: number
  max_mb: number
  document_count?: number
}

export interface RagSettings {
  temperature: number
  chunk_size: number
  chunk_overlap: number
  response_mode: 'concise' | 'balanced' | 'detailed'
  top_k?: number
}

export interface EvalSummary {
  hit_rate_at_k: number
  mrr: number
  faithfulness_score: number
}

/** S3: a document's concept map (services/concept_map.py). Every node and link cites its passages. */
export interface MapNode {
  id: string
  label: string
  type: string
  description: string
  cites: ChunkRef[]
  support?: 'yes' | 'partial' | null
  community: number
  degree: number
  mentions: number
}

export interface MapEdge {
  id: string
  source: string
  target: string
  label: string
  cites: ChunkRef[]
  support?: 'yes' | 'partial' | null
}

export interface ConceptMapData {
  nodes: MapNode[]
  edges: MapEdge[]
  communities: number
  total_concepts: number
  total_links: number
  stats: { windows: number; passages: number; dropped_uncited?: number; dropped_unsupported?: number; windows_verified?: number; /** parts the busy models couldn't read: missing from the map */ windows_failed?: number }
}

/** S4: a visual answer (services/visual.py). `cites` are the answer's passage numbers ([n]). */
interface Cites {
  cites: number[]
  support?: 'yes' | 'partial' | null
}
export type VisualAnswer = { title: string; verified: boolean; dropped: number; /** a diagram edited by a follow-up */ revised?: boolean } & (
  | { kind: 'flow'; steps: ({ id: string; text: string } & Cites)[]; arrows: { from: string; to: string; label: string }[] }
  | { kind: 'timeline'; events: ({ date: string; text: string } & Cites)[] }
  | { kind: 'table'; columns: string[]; rows: ({ cells: string[] } & Cites)[] }
  | {
      kind: 'chart'
      chart: 'bar' | 'line'
      measure: string
      unit: string
      /** value: parsed number; text: as the passage writes it */
      points: ({ label: string; value: number; text: string } & Cites)[]
    }
  | {
      /** Visuals 2: groups of components and the links between them, drawn as layers, columns, a tree or a mind map. */
      kind: 'diagram'
      layout: SceneLayout
      groups: SceneGroup[]
      /** `says`: the sentence the link was checked against (shown on hover) */
      links: ({ from: string; to: string; label: string; says: string } & Cites)[]
    }
)

export type SceneLayout = 'layers' | 'columns' | 'tree' | 'mindmap'

/** Visuals 2: a generated page (explainer, report, infographic, study sheet, walkthrough), made as a background job. */
export interface PageVisual {
  kind: 'page'
  artifact_id: string
  style: 'explainer' | 'report' | 'infographic' | 'study' | 'walkthrough'
  topic: string
  title: string
  /** a revision: the page it was made from, and what was asked */
  base?: string | null
  change?: string | null
}

/** Deep research: a plan researched across documents, the web and apps, written up with report-wide citations. */
export interface ResearchVisual {
  kind: 'research'
  question: string
  title: string
  status: 'planning' | 'researching' | 'writing' | 'done' | 'failed'
  reason?: string
  steps: { q: string; status: 'waiting' | 'searching' | 'found' | 'done'; docs: number; web: number; apps: number }[]
  summary: { text: string; cites: number[]; support?: string | null }[]
  sections: { heading: string; findings: { text: string; cites: number[]; support?: string | null }[] }[]
  conflicts: { text: string; cites: number[] }[]
  sources: { n: number; origin: 'doc' | 'web' | 'app'; title: string; page?: number; doc_id?: string; chunk_id?: number | null; url?: string; site?: string; provider?: string; text: string }[]
}

/** A table across documents: one row per document, each cell cited; it fills in live (pending → rows). */
export interface ExtractionVisual {
  kind: 'extraction'
  title: string
  fields: string[]
  rows: {
    doc_id: string
    filename: string
    error?: string
    cells: Record<string, { value: string; support?: 'yes' | 'partial' | null; cites: { chunk_id: number; page: number; text: string }[] } | null>
  }[]
  pending: { doc_id: string; filename: string }[]
  done: number
  total: number
}

/** Visuals 2: an AI illustration asked for in chat; always labelled, never a source of facts. */
export interface ImageVisual {
  kind: 'image'
  artifact_id: string
  title: string
  prompt: string
}

/** The page artifact's payload (services/page_maker.py). */
export interface PagePayload {
  title: string
  style: PageVisual['style']
  topic: string
  /** left out when a shared conversation asks (the page itself comes by its signed link) */
  html?: string
  version: number
  base?: string | null
  change?: string | null
  stats: { checked: number; kept: number; dropped_unsupported: number; dropped_uncited: number; illustration?: string }
  passages: { chunk_id: number; page: number; text: string }[]
}
export interface SceneGroup {
  id: string
  title: string
  boxes: ({ id: string; title: string; detail: string } & Cites)[]
}

/** U3: quiz and flashcards from the document (services/study.py). Every item cites its passages. */
export interface StudyData {
  questions: { question: string; options: string[]; answer: number; explanation: string; cites: ChunkRef[]; support?: string | null }[]
  cards: { front: string; back: string; cites: ChunkRef[]; support?: string | null }[]
  stats: { passages: number; of: number; dropped_uncited: number; dropped_unsupported: number; dropped_malformed: number }
}

/** D1: obligations, deadlines and to-dos (services/actions.py). Dates normalised only when unambiguous. */
export interface ActionItem {
  id: string
  kind: 'obligation' | 'deadline' | 'todo'
  text: string
  who: string
  due: string
  date: string | null
  date_status: 'exact' | 'relative' | 'no_year' | 'none'
  cites: ChunkRef[]
  support?: string | null
}

export interface ActionsData {
  items: ActionItem[]
  stats: { passages: number; candidates: number; windows: number; dropped_unsupported: number; dropped_due_not_in_text: number; /** left out: looked like a scam */ dropped_suspicious?: number; /** parts of the document the busy models couldn't read or check */ windows_unverified?: number }
}

/** R2: which parts of a multi-part question the answer covers; confidence only once its calibration is proven. */
export interface Coverage {
  parts: { part: string; status: 'covered' | 'not_covered' }[] | null
  confidence: { p: number; level: 'high' | 'medium' | 'low'; reasons: string[] } | null
}

/** C3: an answer reused from an earlier equivalent question. */
/** Private mode: the on-device model's state for this answer. */
export interface PrivateInfo {
  state: 'loading' | 'answering' | 'done' | 'error'
  model: string
  /** 0..1 while the model downloads or loads */
  progress?: number
}

export interface CachedInfo {
  question: string
  similarity: number
  created_at: string | null
}

/** R3: the document checked against itself (services/consistency.py). Every finding cites its passages. */
export interface ConsistencyData {
  findings: { kind: 'statements' | 'numbers' | 'gap'; summary: string; detail: string; cites: ChunkRef[]; confirmed_by: string }[]
  /** checked: pairs of statements the model gave a verdict on; statements_checked: all of them */
  stats: { passages: number; candidates: number; checked?: number; confirmed: number | null; statements_checked: boolean }
}

/** S6: a two-voice audio overview (services/audio_overview.py). Every answer line cites its passages; times in seconds. */
export interface AudioOverviewData {
  title: string
  duration_s: number
  voices: Record<'host' | 'guest', string>
  lines: { speaker: 'host' | 'guest'; text: string; cites: ChunkRef[]; support: string | null; start: number; end: number }[]
  stats: { passages: number; of: number; exchanges: number; dropped_uncited: number; dropped_unsupported: number; words: number; synthesis_s: number }
}

/** D2: a one-click template the server offers (services/data/templates/*.yaml). */
export interface TemplateInfo {
  id: string
  title: string
  description: string
  for: string
  sections: string[]
}

/** D2: a filled template. A section the document doesn't cover is not_found, never filled in. */
export interface TemplateData {
  template: { id: string; title: string }
  sections: {
    id: string
    title: string
    question: string
    status: 'found' | 'not_found' | 'unavailable'
    reason?: string
    items: { text: string; cites: ChunkRef[]; support?: string | null }[]
  }[]
  stats: { found: number; not_found: number; unavailable: number }
  markdown: string
}

/** C4: a web page passage the answer's web part may cite as [Wn]. */
export interface WebSource {
  n: number
  title: string
  url: string
  site: string
  provider: string
  text: string
  cited: boolean
}

/** C4: the web lookup after an answer the document couldn't (fully) give. */
export interface WebLookup {
  status: 'searching' | 'answered' | 'nothing_found' | 'unavailable'
  /** connectors: 'notion' when the part came from the person's Notion instead of the web */
  origin?: 'notion' | 'apps'
  sources?: WebSource[]
  providers?: string[]
  query?: string
}

/** R4: a nightly sample of real answers judged for groundedness on the server; aggregates only. */
export interface LiveEvalDay {
  day: string
  answers: number
  groundedness: number | null
  citation_accuracy: number | null
  citation_coverage: number | null
  abstained: number
  judges: string[]
}

export interface LiveEvalReport {
  days: number
  sample_per_day: number
  answers: number
  groundedness: number | null
  citation_accuracy: number | null
  by_day: LiveEvalDay[]
}

/** 2.1: a named set of documents (a workspace). */
export interface CollectionItem {
  id: string
  name: string
  description: string
  documents: number
  /** ids in the order they were added; the list draws each collection's file stack from the library */
  documentIds: string[]
  createdAt: Date
  updatedAt: Date
  /** 2.3 team spaces: what this person may do here, how many others are in it, and comments they haven't seen */
  role: 'owner' | 'editor' | 'viewer'
  people: number
  unread: number
}

export interface CollectionDetail extends CollectionItem {
  documentList: {
    id: string
    filename: string
    fileType: string
    status: string
    pages: number | null
    mine: boolean
    /** whose it is, when it's a teammate's */
    addedBy: string | null
    downloadToken?: string
  }[]
}

/** 2.1 global search: a passage that matches, with its document and page. */
export interface PassageHit {
  docId: string
  docName: string
  page: number | null
  chunkId: number
  snippet: string
  score: number
}

/** 2.1 version compare: one version in a document's chain. */
export interface VersionInfo {
  id: string
  filename: string
  fileType: string
  status: string
  pages: number | null
  previousId: string | null
  uploaded: Date
}

export type ChangeType = 'added' | 'removed' | 'changed' | 'moved'
export type ChangeCategory = 'numbers' | 'dates' | 'obligations' | 'scope' | 'wording' | 'format' | 'moved'

export interface ChangeSide {
  page: number
  section: string
  text: string
}

/** One difference between two versions (the "changes" artifact, services/versions.py). */
export interface VersionChange {
  id: number
  type: ChangeType
  category: ChangeCategory
  /** null: not judged (the model was unavailable) */
  material: boolean | null
  explanation: string
  edited: boolean | null
  old: ChangeSide | null
  new: ChangeSide | null
  /** word-level runs for a changed or edited-and-moved unit */
  diff: ['eq' | 'del' | 'ins', string][] | null
}

export interface ChangesData {
  old: { id: string; filename: string; file_type: string; pages: number | null }
  new: { id: string; filename: string; file_type: string; pages: number | null }
  stats: { added: number; removed: number; changed: number; moved: number; material: number; minor: number; unjudged: number; reviewed: number; total: number }
  changes: VersionChange[]
}

/** 2.1 cross-document compare: a passage a row cites (the "compare" artifact, services/doc_compare.py). */
export interface CompareCite {
  doc: 'a' | 'b'
  chunk_id: number
  page: number
}

export interface CompareSide {
  text: string
  support: 'yes' | 'partial' | null
  cites: CompareCite[]
  /** true: the document's own words; false: the model's description of them (no sentence matched); absent: older results */
  quoted?: boolean
}

export interface CompareRow {
  topic: string
  kind: 'differs' | 'only_a' | 'only_b'
  difference: string
  a: CompareSide | null
  b: CompareSide | null
  /** a one-sided row: the other document's closest passage, so the reader can see what was checked */
  closest?: CompareCite & { text: string; similarity: number }
  unreviewed?: boolean
}

export interface CompareData {
  a: { id: string; filename: string; file_type: string; pages: number | null }
  b: { id: string; filename: string; file_type: string; pages: number | null }
  rows: CompareRow[]
  topic: string | null
  stats: { mode: 'near_copy' | 'topics'; rows: number; pairs?: number; shared_sentences?: number; verified?: boolean; batches?: number; /** parts the busy models couldn't compare */ batches_failed?: number
    /** long documents: pairs of passages past the free models' budget, never compared */ pairs_left_out?: number
    /** very long documents: passages never read (the rest is read at even intervals) */ passages_left_out?: number
    /** differences the busy models couldn't double-check against both documents */ rows_unchecked?: number }
}

/** 2.1 notebook: an answer or a passage kept for later (the text is a copy). */
export interface PinItem {
  id: string
  kind: 'answer' | 'passage'
  collectionId: string | null
  text: string
  question: string | null
  sources: { doc_id: string; doc_name: string; page: number | string | null; chunk_id: number | string | null; text: string }[]
  messageId: string | null
  sessionId: string | null
  docId: string | null
  docName: string | null
  chunkId: number | null
  page: number | null
  note: string
  createdAt: Date
}

export interface NotebookReport {
  title: string
  sections: { heading: string; sentences: { text: string; cites: number[]; support: 'yes' | 'partial' | null }[] }[]
  sources: { n: number; pin_id: string; kind: 'answer' | 'passage'; doc_name: string | null; page: number | null; question: string | null; excerpt: string }[]
  stats: { pins: number; pins_cited: number; sentences: number; dropped_uncited: number; dropped_unsupported: number; verified: boolean }
  markdown: string
  models: string[]
}

/** 2.1 collection map: documents' concept maps merged (services/collection_map.py). */
export interface CollectionMapNode {
  id: string
  label: string
  type: string
  descriptions: { doc_id: string; text: string; support: 'yes' | 'partial' | null }[]
  cites: { doc_id: string; chunk_id: number; page: number }[]
  docs: string[]
  shared: boolean
  community: number
  degree: number
  mentions: number
}

export interface CollectionMapEdge {
  id: string
  source: string
  target: string
  label: string
  docs: string[]
  shared: boolean
  cites: { doc_id: string; chunk_id: number; page: number }[]
}

export interface CollectionMapState {
  status: 'empty' | 'working' | 'ready' | 'missing'
  documents: { id: string; filename: string; status: 'ready' | 'working' | 'failed' | 'missing'; progress?: { message: string } | null; error?: string }[]
  map: {
    nodes: CollectionMapNode[]
    edges: CollectionMapEdge[]
    shared_concepts: number
    shared_links: number
    total_concepts: number
    total_links: number
  } | null
  skipped: number
}
