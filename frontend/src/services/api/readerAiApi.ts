import { apiClient } from './apiClient'
import type { ReaderAiChatResponse, ReaderAiMessage } from '../../types/reader-ai'

export const readerAiApi = {
  async chat(message: string, history: ReaderAiMessage[]): Promise<ReaderAiChatResponse> {
    const { data } = await apiClient.post<ReaderAiChatResponse>(
      '/api/reader/ai/chat',
      { message, history },
    )
    return data
  },
}
