import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { EmptyState } from '../../components/common/EmptyState'
import { ErrorMessage } from '../../components/common/ErrorMessage'
import { Loading } from '../../components/common/Loading'
import { AniListCard } from '../../components/reader/AniListCard'
import { ComicCard } from '../../components/reader/ComicCard'
import { CoverImage } from '../../components/reader/CoverImage'
import { aniListApi } from '../../services/api/aniListApi'
import { categoryApi } from '../../services/api/categoryApi'
import { comicApi } from '../../services/api/comicApi'
import { getApiErrorMessage } from '../../services/api/apiClient'
import type { AniListMedia, AniListSort } from '../../types/anilist'
import type { Category, ComicSummary } from '../../types/comic'
import { formatCount } from '../../utils/media'
import {
  ANILIST_GENRE_LABELS,
  WAKA_GENRE_OPTIONS,
  WAKA_RANKING_TABS,
  formatAniListRelativeTime,
  formatAniListScore,
} from '../../utils/wakaCatalog'

const publicationLabels: Record<string, string> = {
  ONGOING: 'Đang tiến hành',
  COMPLETED: 'Đã hoàn thành',
  HIATUS: 'Tạm ngưng',
  RELEASING: 'Đang phát hành',
  FINISHED: 'Đã hoàn thành',
  NOT_YET_RELEASED: 'Sắp phát hành',
  CANCELLED: 'Đã hủy',
}

interface UnifiedSlide {
  key: string
  to: string
  title: string
  coverUrl: string | null
  description: string
  badge: string
}

interface UnifiedRankItem {
  key: string
  to: string
  title: string
  coverUrl: string | null
  metaText: string
}

export function HomePage() {
  const location = useLocation()
  const locationState = location.state
  const registrationEmail = locationState
    && typeof locationState === 'object'
    && 'registrationEmail' in locationState
    && typeof locationState.registrationEmail === 'string'
    ? locationState.registrationEmail
    : ''
  const [comics, setComics] = useState<ComicSummary[]>([])
  const [popularComics, setPopularComics] = useState<ComicSummary[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [selectedPopularCategoryId, setSelectedPopularCategoryId] = useState<number | null>(null)
  const [selectedAniListGenre, setSelectedAniListGenre] = useState<string | null>(null)
  const [activeRankingSort, setActiveRankingSort] = useState<AniListSort>('TRENDING_DESC')

  const [aniListUpdated, setAniListUpdated] = useState<AniListMedia[]>([])
  const [aniListRanked, setAniListRanked] = useState<AniListMedia[]>([])
  const [aniListFinished, setAniListFinished] = useState<AniListMedia[]>([])
  const [aniListLoading, setAniListLoading] = useState(true)
  const [aniListRankedLoading, setAniListRankedLoading] = useState(true)
  const [aniListError, setAniListError] = useState('')
  const [aniListRankedError, setAniListRankedError] = useState('')

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [popularLoading, setPopularLoading] = useState(true)
  const [popularError, setPopularError] = useState('')
  const [nextComicPage, setNextComicPage] = useState(1)
  const [nextPopularPage, setNextPopularPage] = useState(1)
  const [hasMoreComics, setHasMoreComics] = useState(false)
  const [hasMorePopular, setHasMorePopular] = useState(false)
  const [loadingMoreComics, setLoadingMoreComics] = useState(false)
  const [loadingMorePopular, setLoadingMorePopular] = useState(false)
  const [comicLoadMoreError, setComicLoadMoreError] = useState('')
  const [popularLoadMoreError, setPopularLoadMoreError] = useState('')
  const [retry, setRetry] = useState(0)
  const [featuredIndex, setFeaturedIndex] = useState(0)
  const [genreMenuOpen, setGenreMenuOpen] = useState(false)

  const latestSentinel = useRef<HTMLDivElement>(null)
  const popularSentinel = useRef<HTMLDivElement>(null)
  const genreDropdownRef = useRef<HTMLDivElement>(null)
  const loadingLatestRef = useRef(false)
  const loadingPopularRef = useRef(false)
  const popularRequestVersionRef = useRef(0)

  useEffect(() => {
    let active = true
    comicApi.search({ page: 0, size: 8, sortBy: 'publishedAt' })
      .then((result) => {
        if (!active) return
        setComics(result.content)
        setNextComicPage(result.page + 1)
        setHasMoreComics(result.page + 1 < result.totalPages)
        setComicLoadMoreError('')
      })
      .catch((requestError: unknown) => {
        if (active) setError(getApiErrorMessage(requestError))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [retry])

  useEffect(() => {
    let active = true
    categoryApi.list()
      .then((items) => {
        if (active) setCategories(items)
      })
      .catch(() => {
        // Local category failures are handled gracefully using curated genres.
      })
    return () => { active = false }
  }, [retry])

  useEffect(() => {
    let active = true
    comicApi.search({
      page: 0,
      size: 10,
      sortBy: activeRankingSort === 'UPDATED_AT_DESC'
        ? 'publishedAt'
        : activeRankingSort === 'POPULARITY_DESC'
          ? 'viewCount'
          : 'ratingAvg',
      categoryId: selectedPopularCategoryId ?? undefined,
    })
      .then((result) => {
        if (!active) return
        setPopularComics(result.content)
        setNextPopularPage(result.page + 1)
        setHasMorePopular(result.page + 1 < result.totalPages)
        setPopularLoadMoreError('')
      })
      .catch((requestError: unknown) => {
        if (active) setPopularError(getApiErrorMessage(requestError))
      })
      .finally(() => {
        if (active) setPopularLoading(false)
      })
    return () => { active = false }
  }, [retry, selectedPopularCategoryId, activeRankingSort])

  useEffect(() => {
    let active = true
    Promise.all([
      aniListApi.query({ sort: 'UPDATED_AT_DESC', page: 1, perPage: 8 }),
      aniListApi.query({ status: 'FINISHED', sort: 'POPULARITY_DESC', page: 1, perPage: 8 }),
    ])
      .then(([updatedResult, finishedResult]) => {
        if (!active) return
        setAniListUpdated(updatedResult.items)
        setAniListFinished(finishedResult.items)
        setAniListError('')
      })
      .catch((requestError: unknown) => {
        if (active) setAniListError(getApiErrorMessage(requestError))
      })
      .finally(() => {
        if (active) setAniListLoading(false)
      })
    return () => { active = false }
  }, [retry])

  useEffect(() => {
    let active = true
    aniListApi.query({
      genre: selectedAniListGenre ?? undefined,
      sort: activeRankingSort,
      page: 1,
      perPage: 10,
    })
      .then((result) => {
        if (!active) return
        setAniListRanked(result.items)
        setAniListRankedError('')
      })
      .catch((requestError: unknown) => {
        if (active) {
          setAniListRanked([])
          setAniListRankedError(getApiErrorMessage(requestError))
        }
      })
      .finally(() => {
        if (active) setAniListRankedLoading(false)
      })
    return () => { active = false }
  }, [retry, selectedAniListGenre, activeRankingSort])

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (genreDropdownRef.current && !genreDropdownRef.current.contains(event.target as Node)) {
        setGenreMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [])

  const findMatchingLocalCategoryId = useCallback((aniListGenre: string | null): number | null => {
    if (!aniListGenre || !categories.length) return null
    const option = WAKA_GENRE_OPTIONS.find((item) => item.aniListGenre === aniListGenre)
    const keywords = option ? option.keywords : [aniListGenre.toLowerCase()]
    const matched = categories.find((category) => {
      const normalized = `${category.name} ${category.slug}`.toLowerCase()
      return keywords.some((kw) => normalized.includes(kw))
    })
    return matched?.id ?? null
  }, [categories])

  const selectGenreFilter = (aniListGenre: string | null, explicitLocalCategoryId?: number | null) => {
    const nextLocalId = explicitLocalCategoryId !== undefined
      ? explicitLocalCategoryId
      : findMatchingLocalCategoryId(aniListGenre)
    if (selectedAniListGenre === aniListGenre && selectedPopularCategoryId === nextLocalId) return

    popularRequestVersionRef.current += 1
    setSelectedAniListGenre(aniListGenre)
    setSelectedPopularCategoryId(nextLocalId)
    setPopularLoading(true)
    setPopularError('')
    setPopularComics([])
    setNextPopularPage(1)
    setHasMorePopular(false)
    setLoadingMorePopular(false)
    setPopularLoadMoreError('')
    setAniListRankedLoading(true)
    setAniListRankedError('')
  }

  const selectRankingTab = (sort: AniListSort) => {
    if (activeRankingSort === sort) return
    popularRequestVersionRef.current += 1
    setActiveRankingSort(sort)
    setAniListRankedLoading(true)
    setAniListRankedError('')
    setPopularLoading(true)
    setPopularError('')
    setPopularComics([])
    setNextPopularPage(1)
    setHasMorePopular(false)
    setLoadingMorePopular(false)
    setPopularLoadMoreError('')
  }

  const loadMoreComics = useCallback(async () => {
    if (!hasMoreComics || loadingLatestRef.current) return
    loadingLatestRef.current = true
    setLoadingMoreComics(true)
    setComicLoadMoreError('')
    try {
      const result = await comicApi.search({ page: nextComicPage, size: 8, sortBy: 'publishedAt' })
      setComics((current) => {
        const existingIds = new Set(current.map((comic) => comic.id))
        return [...current, ...result.content.filter((comic) => !existingIds.has(comic.id))]
      })
      setNextComicPage(result.page + 1)
      setHasMoreComics(result.page + 1 < result.totalPages)
    } catch (requestError) {
      setHasMoreComics(false)
      setComicLoadMoreError(getApiErrorMessage(requestError))
    } finally {
      loadingLatestRef.current = false
      setLoadingMoreComics(false)
    }
  }, [hasMoreComics, nextComicPage])

  const loadMorePopular = useCallback(async () => {
    if (popularLoading || !hasMorePopular || loadingPopularRef.current) return
    loadingPopularRef.current = true
    setLoadingMorePopular(true)
    setPopularLoadMoreError('')
    const categoryId = selectedPopularCategoryId
    const requestVersion = popularRequestVersionRef.current
    try {
      const result = await comicApi.search({
        page: nextPopularPage,
        size: 10,
        sortBy: activeRankingSort === 'UPDATED_AT_DESC'
          ? 'publishedAt'
          : activeRankingSort === 'POPULARITY_DESC'
            ? 'viewCount'
            : 'ratingAvg',
        categoryId: categoryId ?? undefined,
      })
      if (popularRequestVersionRef.current !== requestVersion) return
      setPopularComics((current) => {
        const existingIds = new Set(current.map((comic) => comic.id))
        return [...current, ...result.content.filter((comic) => !existingIds.has(comic.id))]
      })
      setNextPopularPage(result.page + 1)
      setHasMorePopular(result.page + 1 < result.totalPages)
    } catch (requestError) {
      if (popularRequestVersionRef.current === requestVersion) {
        setHasMorePopular(false)
        setPopularLoadMoreError(getApiErrorMessage(requestError))
      }
    } finally {
      loadingPopularRef.current = false
      setLoadingMorePopular(false)
    }
  }, [activeRankingSort, hasMorePopular, nextPopularPage, popularLoading, selectedPopularCategoryId])

  useEffect(() => {
    const element = latestSentinel.current
    if (!element || !hasMoreComics || loadingMoreComics || !('IntersectionObserver' in window)) return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) void loadMoreComics()
    }, { rootMargin: '250px' })
    observer.observe(element)
    return () => observer.disconnect()
  }, [hasMoreComics, loadingMoreComics, loadMoreComics])

  useEffect(() => {
    const element = popularSentinel.current
    if (!element || popularLoading || !hasMorePopular || loadingMorePopular || !('IntersectionObserver' in window)) return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) void loadMorePopular()
    }, { rootMargin: '250px' })
    observer.observe(element)
    return () => observer.disconnect()
  }, [hasMorePopular, loadingMorePopular, loadMorePopular, popularLoading])

  const retryLoad = () => {
    popularRequestVersionRef.current += 1
    setError('')
    setLoading(true)
    setAniListError('')
    setAniListLoading(true)
    setAniListRankedError('')
    setAniListRankedLoading(true)
    setPopularError('')
    setPopularLoading(true)
    setPopularComics([])
    setNextPopularPage(1)
    setHasMorePopular(false)
    setLoadingMorePopular(false)
    setPopularLoadMoreError('')
    setComics([])
    setRetry((value) => value + 1)
  }

  const featuredSlides: UnifiedSlide[] = useMemo(() => {
    const localSlides: UnifiedSlide[] = (popularComics.length > 0 ? popularComics : comics)
      .slice(0, 3)
      .map((comic) => ({
        key: `comic-${comic.id}`,
        to: `/comics/${comic.id}`,
        title: comic.title,
        coverUrl: comic.coverUrl,
        description: `Tác giả: ${comic.authorName || 'Tác giả ẩn danh'} · ★ ${comic.ratingAvg?.toFixed(1) ?? '—'} · ${formatCount(comic.viewCount)} lượt đọc · ${publicationLabels[comic.publicationStatus] ?? comic.publicationStatus}.`,
        badge: 'COMICHUB ĐỀ XUẤT',
      }))
    const aniSlides: UnifiedSlide[] = (aniListRanked.length > 0 ? aniListRanked : aniListUpdated)
      .slice(0, Math.max(0, 5 - localSlides.length))
      .map((media) => ({
        key: `anilist-${media.id}`,
        to: `/anilist/${media.id}`,
        title: media.title,
        coverUrl: media.coverUrl,
        description: media.description
          ? `${media.description.slice(0, 175)}${media.description.length > 175 ? '...' : ''}`
          : `${media.authors.join(', ') || 'Manga tuyển chọn'} · ★ ${formatAniListScore(media.averageScore)} · ${media.genres.slice(0, 3).map((g) => ANILIST_GENRE_LABELS[g] ?? g).join(', ')}.`,
        badge: 'WAKA · ANILIST ĐỀ XUẤT',
      }))
    return [...localSlides, ...aniSlides].slice(0, 5)
  }, [aniListRanked, aniListUpdated, comics, popularComics])

  const safeFeaturedIndex = featuredSlides.length > 0 ? featuredIndex % featuredSlides.length : 0
  const activeFeatured = featuredSlides[safeFeaturedIndex] ?? null
  const prevFeatured = featuredSlides.length > 1
    ? featuredSlides[(safeFeaturedIndex - 1 + featuredSlides.length) % featuredSlides.length]
    : null
  const nextFeatured = featuredSlides.length > 2
    ? featuredSlides[(safeFeaturedIndex + 1) % featuredSlides.length]
    : null

  const extraLocalCategories = useMemo(
    () => categories.filter((category) => {
      const normalized = `${category.name} ${category.slug}`.toLowerCase()
      return !WAKA_GENRE_OPTIONS.some((option) => option.keywords.some((kw) => normalized.includes(kw)))
    }),
    [categories],
  )

  const selectedGenreLabel = selectedAniListGenre
    ? (ANILIST_GENRE_LABELS[selectedAniListGenre] ?? selectedAniListGenre)
    : selectedPopularCategoryId !== null
      ? categories.find((c) => c.id === selectedPopularCategoryId)?.name
      : undefined

  const topTenItems: UnifiedRankItem[] = useMemo(() => {
    const localItems: UnifiedRankItem[] = popularComics.map((comic) => ({
      key: `rank-comic-${comic.id}`,
      to: `/comics/${comic.id}`,
      title: comic.title,
      coverUrl: comic.coverUrl,
      metaText: `★ ${comic.ratingAvg?.toFixed(1) ?? '—'} · ${formatCount(comic.viewCount)} lượt đọc`,
    }))
    const aniItems: UnifiedRankItem[] = aniListRanked.map((media) => ({
      key: `rank-anilist-${media.id}`,
      to: `/anilist/${media.id}`,
      title: media.title,
      coverUrl: media.coverUrl,
      metaText: `★ ${formatAniListScore(media.averageScore)} · ${media.genres.slice(0, 2).map((g) => ANILIST_GENRE_LABELS[g] ?? g).join(', ') || 'Manga'}`,
    }))
    return [...localItems, ...aniItems].slice(0, 10)
  }, [aniListRanked, popularComics])

  const completedLocalComics = useMemo(
    () => comics.filter((comic) => comic.publicationStatus === 'COMPLETED'),
    [comics],
  )

  const initialStillLoading = loading && aniListLoading
  const hasAnyContent = comics.length > 0 || aniListUpdated.length > 0 || aniListRanked.length > 0

  const aniListExploreLink = useMemo(() => {
    const params = new URLSearchParams()
    params.set('sort', activeRankingSort)
    if (selectedAniListGenre) params.set('genre', selectedAniListGenre)
    return `/anilist?${params.toString()}`
  }, [activeRankingSort, selectedAniListGenre])

  return (
    <main className="reader-content waka-home">
      {registrationEmail && (
        <p className="inline-notice" role="status">
          Đăng ký thành công. Tài khoản của bạn đã sẵn sàng.
          {' '}<Link to="/login">Đăng nhập</Link> để sử dụng các tính năng cá nhân.
        </p>
      )}

      <section className="home-hero waka-hero">
        {activeFeatured?.coverUrl && (
          <div aria-hidden="true" className="waka-hero-backdrop">
            <CoverImage src={activeFeatured.coverUrl} title="" />
          </div>
        )}
        <div aria-hidden="true" className="waka-hero-vignette" />

        <div className="waka-hero-inner">
          <div className="home-hero-copy waka-hero-copy">
            <div className="waka-hero-header-row">
              <h1>Truyện tranh</h1>
              <div className="waka-genre-select" ref={genreDropdownRef}>
                <button
                  aria-expanded={genreMenuOpen}
                  className="waka-genre-trigger"
                  onClick={() => setGenreMenuOpen((open) => !open)}
                  type="button"
                >
                  <span>{selectedGenreLabel || 'Chọn thể loại'}</span>
                  <span aria-hidden="true" className="waka-genre-caret">⌄</span>
                </button>
                {genreMenuOpen && (
                  <div className="waka-genre-menu" role="menu">
                    <button
                      className={`waka-genre-option ${selectedAniListGenre === null && selectedPopularCategoryId === null ? 'is-selected' : ''}`}
                      onClick={() => {
                        selectGenreFilter(null, null)
                        setGenreMenuOpen(false)
                        document.getElementById('popular')?.scrollIntoView({ behavior: 'smooth' })
                      }}
                      type="button"
                    >
                      Tất cả thể loại
                    </button>
                    {WAKA_GENRE_OPTIONS.map((option) => (
                      <button
                        className={`waka-genre-option ${selectedAniListGenre === option.aniListGenre ? 'is-selected' : ''}`}
                        key={option.aniListGenre}
                        onClick={() => {
                          selectGenreFilter(option.aniListGenre)
                          setGenreMenuOpen(false)
                          document.getElementById('popular')?.scrollIntoView({ behavior: 'smooth' })
                        }}
                        type="button"
                      >
                        {option.label}
                      </button>
                    ))}
                    {extraLocalCategories.map((category) => (
                      <button
                        className={`waka-genre-option ${selectedPopularCategoryId === category.id && !selectedAniListGenre ? 'is-selected' : ''}`}
                        key={category.id}
                        onClick={() => {
                          selectGenreFilter(null, category.id)
                          setGenreMenuOpen(false)
                          document.getElementById('popular')?.scrollIntoView({ behavior: 'smooth' })
                        }}
                        type="button"
                      >
                        {category.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <span className="waka-suggest-badge">
              {activeFeatured?.badge ?? 'COMICHUB ĐỀ XUẤT'}
            </span>

            {activeFeatured ? (
              <>
                <h2 className="waka-hero-featured-title">{activeFeatured.title}</h2>
                <p className="waka-hero-desc">{activeFeatured.description}</p>
                <div className="featured-actions waka-hero-actions">
                  <Link className="button button-primary waka-read-cta" to={activeFeatured.to}>
                    <span aria-hidden="true">📖</span> Đọc truyện
                  </Link>
                  <Link
                    aria-label="Khám phá kho truyện"
                    className="waka-circle-action"
                    title="Tìm kiếm & khám phá"
                    to="/anilist"
                  >
                    ♡
                  </Link>
                </div>
              </>
            ) : (
              <>
                <h2 className="waka-hero-featured-title">Mỗi trang truyện, một thế giới mới</h2>
                <p className="waka-hero-desc">
                  Khám phá truyện mới cập nhật, bảng xếp hạng thịnh hành và đọc chương trực tiếp trên ComicHub.
                </p>
                <div className="featured-actions waka-hero-actions">
                  <Link className="button button-primary waka-read-cta" to="/anilist">
                    Khám phá AniList
                  </Link>
                  <Link className="button button-secondary" to="/search">Tìm truyện</Link>
                </div>
              </>
            )}
          </div>

          {featuredSlides.length > 0 && (
            <div className="waka-coverflow" aria-label="Truyện đề xuất nổi bật">
              <div className="waka-coverflow-stage">
                {prevFeatured && (
                  <button
                    aria-label={`Xem ${prevFeatured.title}`}
                    className="waka-coverflow-slide is-left"
                    onClick={() => setFeaturedIndex((safeFeaturedIndex - 1 + featuredSlides.length) % featuredSlides.length)}
                    type="button"
                  >
                    <CoverImage src={prevFeatured.coverUrl} title={prevFeatured.title} />
                  </button>
                )}
                {activeFeatured && (
                  <Link
                    aria-label={`Mở truyện ${activeFeatured.title}`}
                    className="waka-coverflow-slide is-center"
                    to={activeFeatured.to}
                  >
                    <CoverImage src={activeFeatured.coverUrl} title={activeFeatured.title} />
                    <span aria-hidden="true" className="book-border" />
                  </Link>
                )}
                {nextFeatured && (
                  <button
                    aria-label={`Xem ${nextFeatured.title}`}
                    className="waka-coverflow-slide is-right"
                    onClick={() => setFeaturedIndex((safeFeaturedIndex + 1) % featuredSlides.length)}
                    type="button"
                  >
                    <CoverImage src={nextFeatured.coverUrl} title={nextFeatured.title} />
                  </button>
                )}
              </div>

              {featuredSlides.length > 1 && (
                <div className="waka-coverflow-controls">
                  <button
                    aria-label="Truyện đề xuất trước"
                    className="waka-coverflow-arrow"
                    onClick={() => setFeaturedIndex((safeFeaturedIndex - 1 + featuredSlides.length) % featuredSlides.length)}
                    type="button"
                  >
                    ‹
                  </button>
                  <div className="waka-coverflow-dots">
                    {featuredSlides.map((slide, index) => (
                      <button
                        aria-label={`Chọn ${slide.title}`}
                        className={`waka-coverflow-dot ${index === safeFeaturedIndex ? 'is-active' : ''}`}
                        key={slide.key}
                        onClick={() => setFeaturedIndex(index)}
                        type="button"
                      />
                    ))}
                  </div>
                  <button
                    aria-label="Truyện đề xuất tiếp theo"
                    className="waka-coverflow-arrow"
                    onClick={() => setFeaturedIndex((safeFeaturedIndex + 1) % featuredSlides.length)}
                    type="button"
                  >
                    ›
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {initialStillLoading ? (
        <Loading label="Đang tải kho truyện khám phá..." />
      ) : !hasAnyContent && (error || aniListError) ? (
        <ErrorMessage message={error || aniListError} onRetry={retryLoad} />
      ) : !hasAnyContent ? (
        <div className="waka-container-block" id="popular">
          <EmptyState
            actionLabel="Mở kho AniList"
            actionTo="/anilist"
            description="Hiện chưa có truyện để hiển thị trên trang khám phá."
            title="Chưa có truyện để khám phá"
          />
        </div>
      ) : (
        <div className="waka-sections">
          {/* Section 1: Chương mới cập nhật (ComicHub + AniList) */}
          <section className="waka-section">
            <div className="section-heading">
              <div><h2>Chương mới cập nhật</h2></div>
              <Link className="section-link" to={comics.length > 0 ? '/updates' : '/anilist?sort=UPDATED_AT_DESC'}>
                Xem tất cả <span aria-hidden="true">→</span>
              </Link>
            </div>
            {(error || aniListError) && (
              <p className="inline-notice" role="status">
                {error || aniListError}{' '}
                <button className="text-button" onClick={retryLoad} type="button">Thử lại</button>
              </p>
            )}
            <div className="waka-updates-grid">
              {comics.map((comic) => (
                <article className="waka-update-card" key={`local-${comic.id}`}>
                  <Link className="waka-update-cover" to={`/comics/${comic.id}`}>
                    <CoverImage src={comic.coverUrl} title={comic.title} />
                    <span aria-hidden="true" className="book-border" />
                  </Link>
                  <div className="waka-update-meta">
                    <span className="waka-update-time">
                      ComicHub · {publicationLabels[comic.publicationStatus] ?? comic.publicationStatus}
                    </span>
                    <Link className="waka-update-title" to={`/comics/${comic.id}`}>
                      {comic.title}
                    </Link>
                    <Link className="waka-update-chapter" to={`/comics/${comic.id}`}>
                      ★ {comic.ratingAvg?.toFixed(1) ?? '—'} · {formatCount(comic.viewCount)} lượt đọc
                    </Link>
                    <span className="waka-update-genres">
                      {comic.authorName || 'Tác giả ẩn danh'} · {formatCount(comic.ratingCount)} đánh giá
                    </span>
                  </div>
                </article>
              ))}
              {aniListUpdated.map((media) => (
                <article className="waka-update-card" key={`anilist-${media.id}`}>
                  <Link className="waka-update-cover" to={`/anilist/${media.id}`}>
                    <CoverImage src={media.coverUrl} title={media.title} />
                    <span aria-hidden="true" className="book-border" />
                  </Link>
                  <div className="waka-update-meta">
                    <span className="waka-update-time">
                      {formatAniListRelativeTime(media.updatedAt)}
                    </span>
                    <Link className="waka-update-title" to={`/anilist/${media.id}`}>
                      {media.title}
                    </Link>
                    <Link className="waka-update-chapter" to={`/anilist/${media.id}`}>
                      Đọc chương · ★ {formatAniListScore(media.averageScore)}
                    </Link>
                    <span className="waka-update-genres">
                      {media.genres.slice(0, 3).map((g) => ANILIST_GENRE_LABELS[g] ?? g).join(', ') || 'Manga'}
                    </span>
                  </div>
                </article>
              ))}
            </div>
            <div aria-hidden="true" ref={latestSentinel} />
            {comicLoadMoreError ? (
              <p className="inline-notice" role="status">
                {comicLoadMoreError}{' '}
                <button className="text-button" onClick={() => { setHasMoreComics(true); setComicLoadMoreError('') }} type="button">Thử lại</button>
              </p>
            ) : loadingMoreComics ? <Loading label="Đang tải thêm truyện mới..." /> : null}
          </section>

          {/* Section 2: Bảng xếp hạng Top 10 & Phân loại theo thể loại kiểu Waka */}
          <section className="waka-section" id="popular">
            <div className="section-heading waka-ranking-heading">
              <div>
                <h2>
                  Bảng xếp hạng Truyện tranh
                  {selectedGenreLabel ? ` · ${selectedGenreLabel}` : ''}
                </h2>
              </div>
              <div className="waka-ranking-header-right">
                <div aria-label="Tiêu chí xếp hạng" className="waka-ranking-tabs" role="tablist">
                  {WAKA_RANKING_TABS.map((tab) => (
                    <button
                      aria-selected={activeRankingSort === tab.sort}
                      className={`waka-ranking-tab ${activeRankingSort === tab.sort ? 'is-active' : ''}`}
                      key={tab.sort}
                      onClick={() => selectRankingTab(tab.sort)}
                      role="tab"
                      type="button"
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                <Link className="section-link" to={aniListExploreLink}>
                  Xem tất cả <span aria-hidden="true">→</span>
                </Link>
              </div>
            </div>

            <div aria-label="Phân loại truyện theo thể loại" className="category-pills home-category-pills" role="group">
              <button
                aria-pressed={selectedAniListGenre === null && selectedPopularCategoryId === null}
                className={`category-pill ${selectedAniListGenre === null && selectedPopularCategoryId === null ? 'is-selected' : ''}`}
                onClick={() => selectGenreFilter(null, null)}
                type="button"
              >
                Tất cả
              </button>
              {WAKA_GENRE_OPTIONS.map((option) => (
                <button
                  aria-pressed={selectedAniListGenre === option.aniListGenre}
                  className={`category-pill ${selectedAniListGenre === option.aniListGenre ? 'is-selected' : ''}`}
                  key={option.aniListGenre}
                  onClick={() => selectGenreFilter(option.aniListGenre)}
                  type="button"
                >
                  {option.label}
                </button>
              ))}
              {extraLocalCategories.map((category) => (
                <button
                  aria-pressed={selectedPopularCategoryId === category.id && !selectedAniListGenre}
                  className={`category-pill ${selectedPopularCategoryId === category.id && !selectedAniListGenre ? 'is-selected' : ''}`}
                  key={category.id}
                  onClick={() => selectGenreFilter(null, category.id)}
                  type="button"
                >
                  {category.name}
                </button>
              ))}
            </div>

            {(popularLoading && aniListRankedLoading) ? (
              <Loading label="Đang tải bảng xếp hạng truyện..." />
            ) : (popularError && aniListRankedError) ? (
              <ErrorMessage message={aniListRankedError || popularError} onRetry={retryLoad} />
            ) : topTenItems.length === 0 ? (
              <EmptyState
                description="Chưa có truyện thuộc thể loại đã chọn."
                title="Không có truyện phù hợp"
              />
            ) : (
              <>
                <div className="waka-rank-carousel">
                  {topTenItems.map((item, index) => {
                    const rankClass = index === 0
                      ? 'bg-rank-1'
                      : index === 1
                        ? 'bg-rank-2'
                        : index === 2
                          ? 'bg-rank-3'
                          : 'bg-rank-default'
                    return (
                      <article className="waka-rank-card" key={item.key}>
                        <Link className="waka-rank-cover-link" to={item.to}>
                          <CoverImage src={item.coverUrl} title={item.title} />
                          <span aria-hidden="true" className="book-border" />
                          <span aria-hidden="true" className={`waka-rank-overlay ${rankClass}`} />
                          <span aria-hidden="true" className="label-rank">{index + 1}</span>
                        </Link>
                        <Link className="comic-card-title waka-rank-title" to={item.to}>
                          {item.title}
                        </Link>
                        <span className="waka-rank-submeta">{item.metaText}</span>
                      </article>
                    )
                  })}
                </div>

                {(popularComics.length > 0 || aniListRanked.length > 0) && (
                  <div className="waka-subsection">
                    <div className="section-heading">
                      <div>
                        <h3 className="waka-subsection-title">
                          Tuyển chọn theo {selectedGenreLabel ? `thể loại ${selectedGenreLabel}` : 'bảng xếp hạng'}
                        </h3>
                      </div>
                      <Link className="section-link" to={aniListExploreLink}>
                        Mở toàn bộ danh sách <span aria-hidden="true">→</span>
                      </Link>
                    </div>
                    <div className="comic-grid waka-portrait-grid">
                      {popularComics.map((comic) => <ComicCard comic={comic} key={`grid-comic-${comic.id}`} />)}
                      {aniListRanked.slice(0, 10).map((media) => (
                        <AniListCard key={`grid-anilist-${media.id}`} media={media} />
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            <div aria-hidden="true" ref={popularSentinel} />
            {popularLoadMoreError ? (
              <p className="inline-notice" role="status">
                {popularLoadMoreError}{' '}
                <button className="text-button" onClick={() => { setHasMorePopular(true); setPopularLoadMoreError('') }} type="button">Thử lại</button>
              </p>
            ) : loadingMorePopular ? <Loading label="Đang tải thêm truyện phổ biến..." /> : null}
          </section>

          {/* Section 3: Waka Gradient Block — Truyện đã hoàn thành */}
          {(completedLocalComics.length > 0 || aniListFinished.length > 0) && (
            <section className="waka-gradient-block">
              <div className="waka-split-row">
                <div className="waka-split-intro">
                  <span aria-hidden="true" className="waka-split-icon">♛</span>
                  <h2>Truyện hoàn thành</h2>
                  <Link className="waka-split-more" to="/anilist?status=FINISHED&sort=POPULARITY_DESC">
                    Xem tất cả <span aria-hidden="true">›</span>
                  </Link>
                </div>
                <div className="waka-horizontal-cards">
                  {completedLocalComics.slice(0, 4).map((comic) => (
                    <ComicCard comic={comic} key={`done-comic-${comic.id}`} />
                  ))}
                  {aniListFinished.map((media) => (
                    <AniListCard key={`done-anilist-${media.id}`} media={media} />
                  ))}
                </div>
              </div>
            </section>
          )}

        </div>
      )}
    </main>
  )
}
