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
}

export type ChatMode = 'rag' | 'agent'

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: Date
  sources?: Source[]
  /** Agent mode: tools called while producing this answer, in order. */
  tools?: string[]
  status?: 'streaming' | 'done' | 'error' | 'stopped'
  mode?: ChatMode
}

export interface SessionItem {
  id: string
  title: string
  documentId: string
  documentName: string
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
