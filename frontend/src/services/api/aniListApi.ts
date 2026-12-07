import { apiClient } from './apiClient'
import type {
  AniListMedia,
  AniListSearchResponse,
  AniListSort,
} from '../../types/anilist'

export interface AniListQueryParams {
  search?: string
  genre?: string
  status?: string
  sort?: AniListSort
  page?: number
  perPage?: number
}

export const aniListApi = {
  async query(params: AniListQueryParams = {}): Promise<AniListSearchResponse> {
    const { data } = await apiClient.get<AniListSearchResponse>('/api/anilist/media', {
      params: {
        search: params.search || undefined,
        genre: params.genre || undefined,
        status: params.status || undefined,
        sort: params.sort || undefined,
        page: params.page ?? 1,
        perPage: params.perPage ?? 24,
      },
    })
    return data
  },

  async search(search: string | undefined, page = 1): Promise<AniListSearchResponse> {
    return this.query({ search, page, perPage: 24 })
  },

  async getById(id: number): Promise<AniListMedia> {
    const { data } = await apiClient.get<AniListMedia>(`/api/anilist/media/${id}`)
    return data
  },
}
