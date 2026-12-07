import { apiClient } from './apiClient'
import type {
  ReaderAiChatResponse,
  ReaderAiConversation,
  ReaderAiConversationMessage,
} from '../../types/reader-ai'

export const readerAiApi = {
  async chat(message: string, conversationId: number | null): Promise<ReaderAiChatResponse> {
    const { data } = await apiClient.post<ReaderAiChatResponse>(
      '/api/reader/ai/chat',
      { message, history: [], conversationId },
      { timeout: 20000 },
    )
    return data
  },
  async getConversations(): Promise<ReaderAiConversation[]> {
    const { data } = await apiClient.get<ReaderAiConversation[]>('/api/reader/ai/conversations')
    return data
  },
  async createConversation(): Promise<ReaderAiConversation> {
    const { data } = await apiClient.post<ReaderAiConversation>('/api/reader/ai/conversations')
    return data
  },
  async getMessages(conversationId: number): Promise<ReaderAiConversationMessage[]> {
    const { data } = await apiClient.get<ReaderAiConversationMessage[]>(
      `/api/reader/ai/conversations/${conversationId}/messages`,
    )
    return data
  },
  async deleteConversation(conversationId: number): Promise<void> {
    await apiClient.delete(`/api/reader/ai/conversations/${conversationId}`)
  },
}
