import type { AniListMedia } from './anilist'
import type { ComicSummary } from './comic'

export interface ReaderAiMessage {
  role: 'USER' | 'ASSISTANT'
  content: string
}

export interface ReaderAiChatResponse {
  conversationId: number
  reply: string
  recommendations: ComicSummary[]
  aniListRecommendations?: AniListMedia[]
}

export interface ReaderAiConversation {
  id: number
  title: string
  createdAt: string
  updatedAt: string
}

export interface ReaderAiConversationMessage extends ReaderAiMessage {
  id: number
  createdAt: string
  recommendations: ComicSummary[]
  aniListRecommendations?: AniListMedia[]
}
