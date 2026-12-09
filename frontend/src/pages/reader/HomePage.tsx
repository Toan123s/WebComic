import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { EmptyState } from '../../components/common/EmptyState'
import { ErrorMessage } from '../../components/common/ErrorMessage'
import { Loading } from '../../components/common/Loading'
import { ComicCard } from '../../components/reader/ComicCard'
import { CoverImage } from '../../components/reader/CoverImage'
import { MangaDexCard } from '../../components/reader/MangaDexCard'
import { categoryApi } from '../../services/api/categoryApi'
import { comicApi } from '../../services/api/comicApi'
import { mangaDexApi } from '../../services/api/mangaDexApi'
import { getApiErrorMessage } from '../../services/api/apiClient'
import type { AniListSort } from '../../types/anilist'
import type { Category, ComicSummary } from '../../types/comic'
import type { MangaDexManga } from '../../types/mangadex'
import { formatCount } from '../../utils/media'
import {
  ANILIST_GENRE_LABELS,
  WAKA_GENRE_OPTIONS,
  WAKA_RANKING_TABS,
  findLocalCategoryIdForAniListGenre,
  matchesMangaDexGenre,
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
  const [mangaDexComics, setMangaDexComics] = useState<MangaDexManga[]>([])
  const [nextMangaDexPage, setNextMangaDexPage] = useState(1)
  const [categories, setCategories] = useState<Category[]>([])
  const [selectedPopularCategoryId, setSelectedPopularCategoryId] = useState<number | null>(null)
  const [selectedAniListGenre, setSelectedAniListGenre] = useState<string | null>(null)
  const [activeRankingSort, setActiveRankingSort] = useState<AniListSort>('TRENDING_DESC')

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [popularLoading, setPopularLoading] = useState(true)
  const [popularError, setPopularError] = useState('')
  const [mangaDexLoading, setMangaDexLoading] = useState(true)
  const [mangaDexError, setMangaDexError] = useState('')
  const [hasMoreMangaDex, setHasMoreMangaDex] = useState(false)
  const [loadingMoreMangaDex, setLoadingMoreMangaDex] = useState(false)
  const [mangaDexLoadMoreError, setMangaDexLoadMoreError] = useState('')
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
  const loadingMangaDexRef = useRef(false)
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
    mangaDexApi.catalog({ page: 0, size: 24, sort: 'latestUploadedChapter' })
      .then((catalog) => {
        if (active) {
          setMangaDexComics(catalog.items)
          setNextMangaDexPage(catalog.currentPage + 1)
          setHasMoreMangaDex(catalog.hasNextPage)
          setMangaDexLoadMoreError('')
        }
      })
      .catch((requestError: unknown) => {
        if (active) setMangaDexError(getApiErrorMessage(requestError))
      })
      .finally(() => {
        if (active) setMangaDexLoading(false)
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
    const handleOutside = (event: MouseEvent) => {
      if (genreDropdownRef.current && !genreDropdownRef.current.contains(event.target as Node)) {
        setGenreMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [])

  const findMatchingLocalCategoryId = useCallback(
    (aniListGenre: string | null) => findLocalCategoryIdForAniListGenre(aniListGenre, categories),
    [categories],
  )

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
  }

  const selectRankingTab = (sort: AniListSort) => {
    if (activeRankingSort === sort) return
    popularRequestVersionRef.current += 1
    setActiveRankingSort(sort)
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

  const loadMoreMangaDex = useCallback(async () => {
    if (!hasMoreMangaDex || loadingMangaDexRef.current) return
    loadingMangaDexRef.current = true
    setLoadingMoreMangaDex(true)
    setMangaDexLoadMoreError('')
    try {
      const catalog = await mangaDexApi.catalog({
        page: nextMangaDexPage,
        size: 24,
        sort: 'latestUploadedChapter',
      })
      setMangaDexComics((current) => {
        const existingIds = new Set(current.map((manga) => manga.id))
        return [...current, ...catalog.items.filter((manga) => !existingIds.has(manga.id))]
      })
      setNextMangaDexPage(catalog.currentPage + 1)
      setHasMoreMangaDex(catalog.hasNextPage)
    } catch (requestError: unknown) {
      setMangaDexLoadMoreError(getApiErrorMessage(requestError))
    } finally {
      loadingMangaDexRef.current = false
      setLoadingMoreMangaDex(false)
    }
  }, [hasMoreMangaDex, nextMangaDexPage])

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
    setPopularError('')
    setPopularLoading(true)
    setPopularComics([])
    setNextPopularPage(1)
    setHasMorePopular(false)
    setLoadingMorePopular(false)
    setPopularLoadMoreError('')
    setComics([])
    setMangaDexComics([])
    setNextMangaDexPage(1)
    setMangaDexLoading(true)
    setMangaDexError('')
    setHasMoreMangaDex(false)
    setLoadingMoreMangaDex(false)
    setMangaDexLoadMoreError('')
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
    return localSlides
  }, [comics, popularComics])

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
  const selectedLocalCategory = categories.find((category) => category.id === selectedPopularCategoryId)
  const filteredMangaDexComics = mangaDexComics.filter((manga) => matchesMangaDexGenre(
    manga.genres,
    selectedAniListGenre,
    selectedLocalCategory,
  ))

  const topTenItems: UnifiedRankItem[] = useMemo(() => {
    const localItems: UnifiedRankItem[] = popularComics.map((comic) => ({
      key: `rank-comic-${comic.id}`,
      to: `/comics/${comic.id}`,
      title: comic.title,
      coverUrl: comic.coverUrl,
      metaText: `★ ${comic.ratingAvg?.toFixed(1) ?? '—'} · ${formatCount(comic.viewCount)} lượt đọc`,
    }))
    return localItems.slice(0, 10)
  }, [popularComics])

  const completedLocalComics = useMemo(
    () => comics.filter((comic) => comic.publicationStatus === 'COMPLETED'),
    [comics],
  )

  const initialStillLoading = loading || popularLoading
    || (mangaDexLoading && comics.length === 0 && popularComics.length === 0)
  const hasAnyContent = comics.length > 0 || popularComics.length > 0 || mangaDexComics.length > 0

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
                    to="/#mangadex"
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
                  <Link className="button button-primary waka-read-cta" to="/#mangadex">
                    Khám phá manga có chương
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
      ) : !hasAnyContent && (mangaDexError || error) ? (
        <ErrorMessage message={mangaDexError || error} onRetry={retryLoad} />
      ) : !hasAnyContent ? (
        <div className="waka-container-block" id="popular">
          <EmptyState
            actionLabel="Tìm truyện"
            actionTo="/search"
            description="Hiện chưa có truyện để hiển thị. Hãy thử tìm theo tên hoặc thể loại."
            title="Chưa có truyện để khám phá"
          />
        </div>
      ) : (
        <div className="waka-sections">
          {/* Section 1: Chương mới cập nhật */}
          <section className="waka-section">
            <div className="section-heading">
              <div><h2>Chương mới cập nhật</h2></div>
              <Link className="section-link" to={comics.length > 0 ? '/updates' : '/search'}>
                Xem tất cả <span aria-hidden="true">→</span>
              </Link>
            </div>
            {error && (
              <p className="inline-notice" role="status">
                {error}{' '}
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
            </div>
            <div aria-hidden="true" ref={latestSentinel} />
            {comicLoadMoreError ? (
              <p className="inline-notice" role="status">
                {comicLoadMoreError}{' '}
                <button className="text-button" onClick={() => { setHasMoreComics(true); setComicLoadMoreError('') }} type="button">Thử lại</button>
              </p>
            ) : loadingMoreComics ? <Loading label="Đang tải thêm truyện mới..." /> : null}
          </section>

          <section className="waka-section" id="mangadex">
            <div className="section-heading">
              <div>
                <span className="eyebrow">MANGADEX · CHAPTER KHẢ DỤNG</span>
                <h2>
                  Manga mới có chương
                  {selectedGenreLabel ? ` · ${selectedGenreLabel}` : ''}
                </h2>
              </div>
              <button
                className="section-link"
                disabled={!hasMoreMangaDex || loadingMoreMangaDex}
                onClick={() => void loadMoreMangaDex()}
                type="button"
              >
                {loadingMoreMangaDex ? 'Đang tải...' : hasMoreMangaDex ? 'Tải thêm' : 'Đã hiển thị hết'}
                {' '}<span aria-hidden="true">→</span>
              </button>
            </div>
            {mangaDexLoading ? (
              <Loading label="Đang tải manga có chapter từ MangaDex..." />
            ) : mangaDexError ? (
              <ErrorMessage message={mangaDexError} onRetry={retryLoad} />
            ) : filteredMangaDexComics.length === 0 ? (
              <EmptyState
                description={selectedGenreLabel
                  ? `Chưa có manga thuộc thể loại ${selectedGenreLabel} trong trang dữ liệu đã tải.`
                  : 'MangaDex hiện chưa trả về truyện có chapter khả dụng.'}
                title="Chưa có manga phù hợp"
              />
            ) : (
              <div className="comic-grid waka-portrait-grid">
                {filteredMangaDexComics.map((manga) => (
                  <MangaDexCard key={`home-mangadex-${manga.id}`} manga={manga} />
                ))}
              </div>
            )}
            {mangaDexLoadMoreError && (
              <p className="inline-notice" role="status">
                {mangaDexLoadMoreError}{' '}
                <button className="text-button" onClick={() => void loadMoreMangaDex()} type="button">
                  Thử tải thêm
                </button>
              </p>
            )}
            {filteredMangaDexComics.length > 0 && hasMoreMangaDex && (
              <button
                className="button button-secondary"
                disabled={loadingMoreMangaDex}
                onClick={() => void loadMoreMangaDex()}
                type="button"
              >
                {loadingMoreMangaDex ? 'Đang tải...' : 'Tải thêm manga có chương'}
              </button>
            )}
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
                <Link className="section-link" to="/search">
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

            {popularLoading ? (
              <Loading label="Đang tải bảng xếp hạng truyện..." />
            ) : popularError ? (
              <ErrorMessage message={popularError} onRetry={retryLoad} />
            ) : topTenItems.length === 0
              && !(selectedGenreLabel && filteredMangaDexComics.length > 0) ? (
              <EmptyState
                description="Chưa có truyện thuộc thể loại đã chọn."
                title="Không có truyện phù hợp"
              />
            ) : (
              <>
                {topTenItems.length > 0 && (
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
                )}

                {popularComics.length > 0 && (
                  <div className="waka-subsection">
                    <div className="section-heading">
                      <div>
                        <h3 className="waka-subsection-title">
                          Tuyển chọn theo {selectedGenreLabel ? `thể loại ${selectedGenreLabel}` : 'bảng xếp hạng'}
                        </h3>
                      </div>
                      <Link className="section-link" to="/search">
                        Mở toàn bộ danh sách <span aria-hidden="true">→</span>
                      </Link>
                    </div>
                    <div className="comic-grid waka-portrait-grid">
                      {popularComics.map((comic) => <ComicCard comic={comic} key={`grid-comic-${comic.id}`} />)}
                    </div>
                  </div>
                )}
                {selectedGenreLabel && filteredMangaDexComics.length > 0 && (
                  <div className="waka-subsection">
                    <div className="section-heading">
                      <div><h3 className="waka-subsection-title">Manga có chương từ MangaDex</h3></div>
                      <button
                        className="section-link"
                        disabled={!hasMoreMangaDex || loadingMoreMangaDex}
                        onClick={() => void loadMoreMangaDex()}
                        type="button"
                      >
                        {loadingMoreMangaDex ? 'Đang tải...' : 'Tải thêm'}
                        {' '}<span aria-hidden="true">→</span>
                      </button>
                    </div>
                    <div className="comic-grid waka-portrait-grid">
                      {filteredMangaDexComics.map((manga) => (
                        <MangaDexCard key={`genre-mangadex-${manga.id}`} manga={manga} />
                      ))}
                    </div>
                  </div>
                )}
                {selectedGenreLabel && filteredMangaDexComics.length === 0 && hasMoreMangaDex && (
                  <p className="inline-notice" role="status">
                    Chưa thấy manga phù hợp trong dữ liệu đã tải.{' '}
                    <button className="text-button" onClick={() => void loadMoreMangaDex()} type="button">
                      Tìm thêm MangaDex
                    </button>
                  </p>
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
          {completedLocalComics.length > 0 && (
            <section className="waka-gradient-block">
              <div className="waka-split-row">
                <div className="waka-split-intro">
                  <span aria-hidden="true" className="waka-split-icon">♛</span>
                  <h2>Truyện hoàn thành</h2>
                  <Link className="waka-split-more" to="/search?publicationStatus=COMPLETED">
                    Xem tất cả <span aria-hidden="true">›</span>
                  </Link>
                </div>
                <div className="waka-horizontal-cards">
                  {completedLocalComics.slice(0, 4).map((comic) => (
                    <ComicCard comic={comic} key={`done-comic-${comic.id}`} />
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
