export type LanguageMode = 'en' | 'bn'

export interface Citation {
  section_number: string
  section_title: string
  chapter: string
  page_number: number
  relevance_score: number
  snippet: string
}

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  citations?: Citation[]
  maskedPii?: string[]
  timestamp: string
  language: LanguageMode
  isError?: boolean
}

export interface HealthStatus {
  status: 'ok' | 'degraded'
  model_loaded: boolean
  qdrant_connected: boolean
  collection_name: string
  indexed_points: number | null
  llm_configured: boolean
  details?: string | null
}

export interface QuickPrompt {
  id: string
  category: string
  prompt: string
  description: string
}
