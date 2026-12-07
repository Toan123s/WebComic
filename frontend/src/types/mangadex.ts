export interface MangaDexManga {
  id: string
  title: string
  nativeTitle: string
  coverUrl: string
  status: string
  year: number
  altTitles: string[]
  scanlationGroups: string[]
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
  mediaId: number
  mangaId: string
  mangaTitle: string
  language: string
}
