import type { ComicSummary } from './comic'

export interface ReaderAiMessage {
  role: 'USER' | 'ASSISTANT'
  content: string
}

export interface ReaderAiChatResponse {
  reply: string
  recommendations: ComicSummary[]
}
