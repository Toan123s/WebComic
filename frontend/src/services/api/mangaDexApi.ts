import { apiClient } from './apiClient'
import type {
  MangaDexCatalog,
  MangaDexChapter,
  MangaDexManga,
  MangaDexPageData,
} from '../../types/mangadex'

export const mangaDexApi = {
  async catalog(params: {
    keyword?: string
    status?: string
    sort?: 'latestUploadedChapter' | 'relevance' | 'title' | 'year' | 'rating'
    page?: number
    size?: number
  } = {}): Promise<MangaDexCatalog> {
    const { data } = await apiClient.get<MangaDexCatalog>('/api/mangadex/catalog', {
      params,
    })
    return data
  },

  async findManga(title: string, nativeTitle?: string): Promise<MangaDexManga> {
    const { data } = await apiClient.get<MangaDexManga>('/api/mangadex/manga', {
      params: { title, nativeTitle },
    })
    return data
  },

  async searchManga(
    title: string,
    nativeTitle?: string,
    synonyms: string[] = [],
  ): Promise<MangaDexManga[]> {
    const { data } = await apiClient.get<MangaDexManga[]>('/api/mangadex/search', {
      params: { title, nativeTitle, synonyms },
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

  async listLatestChapters(
    mangaId: string,
    language = 'all',
    count = 4,
  ): Promise<MangaDexChapter[]> {
    const { data } = await apiClient.get<MangaDexChapter[]>(
      `/api/mangadex/manga/${encodeURIComponent(mangaId)}/chapters/latest`,
      { params: { language, count } },
    )
    return data
  },

  async listFirstChapters(mangaId: string, language = 'all'): Promise<MangaDexChapter[]> {
    const { data } = await apiClient.get<MangaDexChapter[]>(
      `/api/mangadex/manga/${encodeURIComponent(mangaId)}/chapters/first`,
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
