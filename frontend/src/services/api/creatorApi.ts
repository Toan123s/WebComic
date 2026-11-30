import { apiClient } from './apiClient'
import type { Category, Comic, ComicSummary } from '../../types/comic'
import type { Chapter, ChapterPage } from '../../types/chapter'

export interface ComicWriteRequest {
  title: string
  description: string
  coverUrl: string | null
  publicationStatus: 'ONGOING' | 'COMPLETED' | 'HIATUS'
}

export interface ChapterWriteRequest {
  chapterNumber: number
  title: string
}

export interface ComicEditResult {
  comic: Comic
  pendingRevision: unknown | null
}

export const creatorApi = {
  async listMyComics(): Promise<ComicSummary[]> {
    const { data } = await apiClient.get<ComicSummary[]>('/api/comics/mine')
    return data
  },

  async getComic(id: number): Promise<Comic> {
    const { data } = await apiClient.get<Comic>(`/api/comics/${id}`)
    return data
  },

  async createComic(request: ComicWriteRequest): Promise<Comic> {
    const { data } = await apiClient.post<Comic>('/api/comics', request)
    return data
  },

  async updateComic(id: number, request: ComicWriteRequest): Promise<ComicEditResult> {
    const { data } = await apiClient.patch<ComicEditResult>(`/api/comics/${id}`, request)
    return data
  },

  async submitComic(id: number): Promise<Comic> {
    const { data } = await apiClient.post<Comic>(`/api/comics/${id}/submit`)
    return data
  },

  async getComicCategories(id: number): Promise<Category[]> {
    const { data } = await apiClient.get<Category[]>(`/api/comics/${id}/categories`)
    return data
  },

  async setComicCategories(id: number, categoryIds: number[]): Promise<Category[]> {
    const { data } = await apiClient.put<Category[]>(`/api/comics/${id}/categories`, {
      categoryIds,
    })
    return data
  },

  async listCategories(): Promise<Category[]> {
    const { data } = await apiClient.get<Category[]>('/api/categories')
    return data
  },

  async createChapter(comicId: number, request: ChapterWriteRequest): Promise<Chapter> {
    const { data } = await apiClient.post<Chapter>(
      `/api/comics/${comicId}/chapters`,
      request,
    )
    return data
  },

  async updateChapter(id: number, request: ChapterWriteRequest): Promise<Chapter> {
    const { data } = await apiClient.patch<Chapter>(`/api/chapters/${id}`, request)
    return data
  },

  async submitChapter(id: number): Promise<Chapter> {
    const { data } = await apiClient.post<Chapter>(`/api/chapters/${id}/submit`)
    return data
  },

  async getChapterPages(chapterId: number): Promise<ChapterPage[]> {
    const { data } = await apiClient.get<ChapterPage[]>(
      `/api/chapters/${chapterId}/pages`,
    )
    return data
  },

  async uploadChapterPages(chapterId: number, files: File[]): Promise<ChapterPage[]> {
    const formData = new FormData()
    files.forEach((file) => formData.append('files', file))
    const { data } = await apiClient.post<ChapterPage[]>(
      `/api/chapters/${chapterId}/pages`,
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' } },
    )
    return data
  },

  async deleteChapterPage(pageId: number): Promise<void> {
    await apiClient.delete(`/api/chapter-pages/${pageId}`)
  },
}
