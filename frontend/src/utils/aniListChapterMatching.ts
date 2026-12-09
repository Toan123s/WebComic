import type { AniListMedia } from '../types/anilist'
import type { ComicSummary } from '../types/comic'
import type { MangaDexManga } from '../types/mangadex'

export function normalizeMangaTitle(value: string): string {
  return value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

export function findAniListMangaMatches(
  media: AniListMedia,
  candidates: MangaDexManga[],
): MangaDexManga[] {
  const knownTitles = [media.title, media.nativeTitle, ...(media.synonyms ?? [])]
    .filter((title): title is string => Boolean(title?.trim()))
    .map(normalizeMangaTitle)
  const linkedMatches = candidates.filter((candidate) => candidate.aniListId === media.id)
  const titleMatches = candidates.filter((candidate) => {
    const candidateTitles = [
      candidate.title,
      candidate.nativeTitle,
      ...candidate.altTitles,
    ].map(normalizeMangaTitle)
    return candidateTitles.some((candidateTitle) => knownTitles.includes(candidateTitle))
  })
  const uniqueMatches = new Map<string, MangaDexManga>()
  for (const candidate of [...linkedMatches, ...titleMatches]) {
    uniqueMatches.set(candidate.id, candidate)
  }
  return [...uniqueMatches.values()]
}

export function findUniqueLocalComicMatch(
  media: AniListMedia,
  comics: ComicSummary[],
): ComicSummary | null {
  const knownTitles = new Set(
    [media.title, media.nativeTitle, ...(media.synonyms ?? [])]
      .filter((title): title is string => Boolean(title?.trim()))
      .map(normalizeMangaTitle),
  )
  const matches = new Map<number, ComicSummary>()
  comics.forEach((comic) => {
    if (knownTitles.has(normalizeMangaTitle(comic.title))) matches.set(comic.id, comic)
  })
  if (matches.size !== 1) return null
  return matches.values().next().value ?? null
}
