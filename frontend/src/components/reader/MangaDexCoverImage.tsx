import { useEffect, useRef, useState } from 'react'
import { aniListApi } from '../../services/api/aniListApi'
import { getApiErrorMessage } from '../../services/api/apiClient'
import type { MangaDexManga } from '../../types/mangadex'
import type { AniListMedia } from '../../types/anilist'
import { resolveMediaUrl } from '../../utils/media'
import { CoverImage } from './CoverImage'

function normalizeCoverTitle(value: string): string {
  return value
    .replace(/\s*\([^)]*(?:official|colored|colour|digital|remastered|edition)[^)]*\)/gi, ' ')
    .replace(/\s*\[[^\]]*(?:official|colored|colour|digital|remastered|edition)[^\]]*\]/gi, ' ')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '')
}

function hasMatchingTitle(manga: MangaDexManga, media: AniListMedia): boolean {
  const mangaTitles = [
    manga.title,
    manga.nativeTitle,
    ...manga.altTitles,
  ]
    .filter(Boolean)
    .map(normalizeCoverTitle)
  const aniListTitles = [
    media.title,
    media.nativeTitle,
    ...(media.synonyms ?? []),
  ]
    .filter((title): title is string => Boolean(title?.trim()))
    .map(normalizeCoverTitle)
  return mangaTitles.some((title) => title && aniListTitles.includes(title))
}

export function MangaDexCoverImage({
  manga,
  className = '',
}: {
  manga: MangaDexManga
  className?: string
}) {
  const [fallbackCover, setFallbackCover] = useState<{ mangaId: string; url: string } | null>(null)
  const requestedMangaId = useRef<string | null>(null)
  const isMounted = useRef(true)
  const primaryUrl = resolveMediaUrl(manga.coverUrl)

  useEffect(() => {
    isMounted.current = true
    return () => { isMounted.current = false }
  }, [])

  return (
    <CoverImage
      className={className}
      fallbackSrc={fallbackCover?.mangaId === manga.id ? fallbackCover.url : undefined}
      onSourceError={(failedUrl) => {
        if (
          failedUrl !== primaryUrl
          || requestedMangaId.current === manga.id
          || !isMounted.current
        ) return
        requestedMangaId.current = manga.id
        const findFallbackCover = async () => {
          let linkedMedia: AniListMedia | null = null
          let lookupError: unknown
          if (manga.aniListId !== null) {
            try {
              linkedMedia = await aniListApi.getById(manga.aniListId)
            } catch (requestError: unknown) {
              lookupError = requestError
            }
          }

          if (linkedMedia?.coverUrl) {
            if (isMounted.current) {
              setFallbackCover({ mangaId: manga.id, url: linkedMedia.coverUrl })
            }
            return
          }

          const searchTitles = [...new Set([
            manga.title,
            manga.nativeTitle,
            ...manga.altTitles,
          ].map((title) => title.trim()).filter(Boolean))].slice(0, 3)
          for (const title of searchTitles) {
            try {
              const results = await aniListApi.query({
                search: title,
                sort: 'SEARCH_MATCH',
                perPage: 10,
              })
              const match = results.items.find(
                (media) => media.coverUrl && hasMatchingTitle(manga, media),
              )
              if (match?.coverUrl) {
                if (isMounted.current) {
                  setFallbackCover({ mangaId: manga.id, url: match.coverUrl })
                }
                return
              }
            } catch (requestError: unknown) {
              lookupError = requestError
              break
            }
          }

          if (lookupError && isMounted.current) {
            console.warn('AniList cover fallback unavailable:', getApiErrorMessage(lookupError))
          }
        }
        void findFallbackCover()
      }}
      src={manga.coverUrl}
      title={manga.title}
    />
  )
}
