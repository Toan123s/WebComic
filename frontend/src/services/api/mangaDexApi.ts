import { apiClient } from './apiClient'
import type { MangaDexChapter, MangaDexManga, MangaDexPageData } from '../../types/mangadex'

export const mangaDexApi = {
  async findManga(title: string, nativeTitle?: string): Promise<MangaDexManga> {
    const { data } = await apiClient.get<MangaDexManga>('/api/mangadex/manga', {
      params: { title, nativeTitle },
    })
    return data
  },

  async searchManga(title: string, nativeTitle?: string): Promise<MangaDexManga[]> {
    const { data } = await apiClient.get<MangaDexManga[]>('/api/mangadex/search', {
      params: { title, nativeTitle },
    })
    return data
  },

  async getManga(mangaId: string): Promise<MangaDexManga> {
    const { data } = await apiClient.get<MangaDexManga>(
      `/api/mangadex/manga/${encodeURIComponent(mangaId)}`,
    )
    return data
  },

  async listChapters(mangaId: string, language = 'en'): Promise<MangaDexChapter[]> {
    const { data } = await apiClient.get<MangaDexChapter[]>(
      `/api/mangadex/manga/${encodeURIComponent(mangaId)}/chapters`,
      { params: { language } },
    )
    return data
  },

  async getPages(chapterId: string): Promise<MangaDexPageData> {
    const { data } = await apiClient.get<MangaDexPageData>(
      `/api/mangadex/chapter/${encodeURIComponent(chapterId)}/pages`,
    )
    return data
  },
}
