export type AniListSort =
  | 'TRENDING_DESC'
  | 'POPULARITY_DESC'
  | 'SCORE_DESC'
  | 'UPDATED_AT_DESC'
  | 'FAVOURITES_DESC'
  | 'SEARCH_MATCH'

export interface AniListMedia {
  id: number
  title: string
  nativeTitle: string | null
  coverUrl: string | null
  description: string
  authors: string[]
  genres: string[]
  status: string | null
  releaseYear: number | null
  sourceUrl: string | null
  averageScore: number | null
  popularity: number | null
  updatedAt: number | null
  synonyms?: string[]
}

export interface AniListSearchResponse {
  items: AniListMedia[]
  currentPage: number
  hasNextPage: boolean
  total: number
}
