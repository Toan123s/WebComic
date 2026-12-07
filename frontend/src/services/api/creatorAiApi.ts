import { apiClient } from './apiClient'
import type { ReaderAiChatResponse } from '../../types/reader-ai'

export const creatorAiApi = {
  async chat(
    message: string,
    conversationId: number | null,
    comicId: number,
    chapterId: number | null,
  ): Promise<ReaderAiChatResponse> {
    const { data } = await apiClient.post<ReaderAiChatResponse>(
      '/api/creator/ai/chat',
      { message, conversationId, comicId, chapterId },
    )
    return data
  },
}
