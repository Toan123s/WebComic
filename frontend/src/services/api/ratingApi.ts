import { apiClient } from './apiClient'
import type { Rating } from '../../types/social'

export interface RatingRequest {
  score: number
  review?: string | null
}

export const ratingApi = {
  async getMyRating(comicId: number): Promise<Rating> {
    const { data } = await apiClient.get<Rating>(`/api/comics/${comicId}/rating`)
    return data
  },

  async rate(comicId: number, request: RatingRequest): Promise<Rating> {
    const { data } = await apiClient.put<Rating>(
      `/api/comics/${comicId}/rating`,
      request,
    )
    return data
  },

  async getAniListRating(mediaId: number): Promise<Rating> {
    const { data } = await apiClient.get<Rating>(`/api/anilist/${mediaId}/rating`)
    return data
  },

  async rateAniList(mediaId: number, request: RatingRequest): Promise<Rating> {
    const { data } = await apiClient.put<Rating>(
      `/api/anilist/${mediaId}/rating`,
      request,
    )
    return data
  },
}
