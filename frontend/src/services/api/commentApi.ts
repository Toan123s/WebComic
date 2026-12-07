import { apiClient } from './apiClient'
import type { Comment } from '../../types/social'

export interface CreateCommentRequest {
  content: string
  chapterId?: number
  parentId?: number
}

export interface CreateAniListCommentRequest {
  title: string
  content: string
  parentId?: number
}

export const commentApi = {
  async list(comicId: number, chapterId?: number): Promise<Comment[]> {
    const { data } = await apiClient.get<Comment[]>(`/api/comics/${comicId}/comments`, {
      params: chapterId === undefined ? undefined : { chapterId },
    })
    return data
  },

  async create(comicId: number, request: CreateCommentRequest): Promise<Comment> {
    const { data } = await apiClient.post<Comment>(
      `/api/comics/${comicId}/comments`,
      request,
    )
    return data
  },

  async listAniList(mediaId: number): Promise<Comment[]> {
    const { data } = await apiClient.get<Comment[]>(`/api/anilist/${mediaId}/comments`)
    return data
  },

  async createAniList(
    mediaId: number,
    request: CreateAniListCommentRequest,
  ): Promise<Comment> {
    const { data } = await apiClient.post<Comment>(
      `/api/anilist/${mediaId}/comments`,
      request,
    )
    return data
  },
}
