export interface MangaDexManga {
  id: string
  title: string
  nativeTitle: string
  coverUrl: string
  aniListId: number | null
  status: string
  year: number
  description: string | null
  authors: string[]
  artists: string[]
  genres: string[]
  updatedAt: string | null
  altTitles: string[]
  scanlationGroups: string[]
}

export interface MangaDexCatalog {
  items: MangaDexManga[]
  currentPage: number
  hasNextPage: boolean
  total: number
}

export interface MangaDexChapter {
  id: string
  chapter: string | null
  title: string | null
  language: string
  publishAt: string | null
  pages: number
  externalUrl: string | null
  scanlationGroups: string[]
}

export interface MangaDexPageData {
  chapterId: string
  chapter: string | null
  title: string | null
  pages: string[]
  scanlationGroups: string[]
  mangaDexChapterUrl: string
}

export interface MangaDexReaderContext {
  mediaId?: number
  mangaId: string
  mangaTitle: string
  language: string
  detailPath?: string
}
