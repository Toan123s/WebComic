import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { EmptyState } from '../../components/common/EmptyState'
import { ErrorMessage } from '../../components/common/ErrorMessage'
import { Loading } from '../../components/common/Loading'
import { ComicCard } from '../../components/reader/ComicCard'
import { CoverImage } from '../../components/reader/CoverImage'
import { ReaderAiChat } from '../../components/reader/ReaderAiChat'
import { useAuth } from '../../hooks/useAuth'
import { comicApi } from '../../services/api/comicApi'
import { categoryApi } from '../../services/api/categoryApi'
import { chapterApi } from '../../services/api/chapterApi'
import { readingHistoryApi } from '../../services/api/readingHistoryApi'
import { getApiErrorMessage } from '../../services/api/apiClient'
import type { Category, ComicSummary } from '../../types/comic'
import type { Chapter } from '../../types/chapter'
import type { ReadingHistory } from '../../types/reader'
import { formatDate } from '../../utils/media'

export function HomePage() {
  const { isAuthenticated, session } = useAuth()
  const userId = session?.userId ?? null
  const [comics, setComics] = useState<ComicSummary[]>([])
  const [popularComics, setPopularComics] = useState<ComicSummary[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [history, setHistory] = useState<ReadingHistory[]>([])
  const [featuredChapterState, setFeaturedChapterState] = useState<{ comicId: number; chapter: Chapter | null } | null>(null)
  const [featuredChapterErrorState, setFeaturedChapterErrorState] = useState<{ comicId: number; message: string } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [popularLoading, setPopularLoading] = useState(true)
  const [popularError, setPopularError] = useState('')
  const [categoryError, setCategoryError] = useState('')
  const [nextComicPage, setNextComicPage] = useState(1)
  const [nextPopularPage, setNextPopularPage] = useState(1)
  const [hasMoreComics, setHasMoreComics] = useState(false)
  const [hasMorePopular, setHasMorePopular] = useState(false)
  const [loadingMoreComics, setLoadingMoreComics] = useState(false)
  const [loadingMorePopular, setLoadingMorePopular] = useState(false)
  const [comicLoadMoreError, setComicLoadMoreError] = useState('')
  const [popularLoadMoreError, setPopularLoadMoreError] = useState('')
  const [historyError, setHistoryError] = useState<{ userId: number; message: string } | null>(null)
  const [historyOwnerId, setHistoryOwnerId] = useState<number | null>(null)
  const [retry, setRetry] = useState(0)
  const latestSentinel = useRef<HTMLDivElement>(null)
  const popularSentinel = useRef<HTMLDivElement>(null)
  const loadingLatestRef = useRef(false)
  const loadingPopularRef = useRef(false)
  const featured = comics[0]
  const featuredId = featured?.id
  const featuredChapter = featuredId !== undefined && featuredChapterState?.comicId === featuredId
    ? featuredChapterState.chapter
    : null
  const featuredChapterError = featuredId !== undefined && featuredChapterErrorState?.comicId === featuredId
    ? featuredChapterErrorState.message
    : ''

  useEffect(() => {
    let active = true
    comicApi.search({ page: 0, size: 6, sortBy: 'publishedAt' })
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
    return () => {
      active = false
    }
  }, [retry])

  useEffect(() => {
    let active = true
    categoryApi.list()
      .then((items) => {
        if (active) {
          setCategories(items)
          setCategoryError('')
        }
      })
      .catch((requestError: unknown) => {
        if (active) setCategoryError(getApiErrorMessage(requestError))
      })
    return () => { active = false }
  }, [retry])

  useEffect(() => {
    let active = true
    comicApi.search({ page: 0, size: 6, sortBy: 'ratingAvg' })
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
  }, [retry])

  useEffect(() => {
    let active = true
    if (isAuthenticated && userId !== null) {
      readingHistoryApi
        .list()
        .then((items) => {
          if (active) {
            setHistory(items.slice(0, 4))
            setHistoryOwnerId(userId)
          }
        })
        .catch((requestError: unknown) => {
          if (active) setHistoryError({
            userId,
            message: getApiErrorMessage(requestError),
          })
        })
    }
    return () => {
      active = false
    }
  }, [isAuthenticated, userId])

  useEffect(() => {
    let active = true
    if (featuredId === undefined) return () => { active = false }
    chapterApi.listByComic(featuredId)
      .then((items) => {
        if (!active) return
        const latest = items
          .filter((item) => item.status === 'PUBLISHED')
          .sort((left, right) => right.chapterNumber - left.chapterNumber)[0] ?? null
        setFeaturedChapterState({ comicId: featuredId, chapter: latest })
      })
      .catch((requestError: unknown) => {
        if (active) {
          setFeaturedChapterErrorState({ comicId: featuredId, message: getApiErrorMessage(requestError) })
        }
      })
    return () => { active = false }
  }, [featuredId])

  const visibleHistory = session && historyOwnerId === session.userId ? history : []
  const visibleHistoryError = session && historyError?.userId === session.userId
    ? historyError.message
    : ''

  const loadMoreComics = useCallback(async () => {
    if (!hasMoreComics || loadingLatestRef.current) return
    loadingLatestRef.current = true
    setLoadingMoreComics(true)
    setComicLoadMoreError('')
    try {
      const result = await comicApi.search({ page: nextComicPage, size: 6, sortBy: 'publishedAt' })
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
    if (!hasMorePopular || loadingPopularRef.current) return
    loadingPopularRef.current = true
    setLoadingMorePopular(true)
    setPopularLoadMoreError('')
    try {
      const result = await comicApi.search({ page: nextPopularPage, size: 6, sortBy: 'ratingAvg' })
      setPopularComics((current) => {
        const existingIds = new Set(current.map((comic) => comic.id))
        return [...current, ...result.content.filter((comic) => !existingIds.has(comic.id))]
      })
      setNextPopularPage(result.page + 1)
      setHasMorePopular(result.page + 1 < result.totalPages)
    } catch (requestError) {
      setHasMorePopular(false)
      setPopularLoadMoreError(getApiErrorMessage(requestError))
    } finally {
      loadingPopularRef.current = false
      setLoadingMorePopular(false)
    }
  }, [hasMorePopular, nextPopularPage])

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
    if (!element || !hasMorePopular || loadingMorePopular || !('IntersectionObserver' in window)) return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) void loadMorePopular()
    }, { rootMargin: '250px' })
    observer.observe(element)
    return () => observer.disconnect()
  }, [hasMorePopular, loadingMorePopular, loadMorePopular])

  const retryLoad = () => {
    setError('')
    setLoading(true)
    setPopularError('')
    setPopularLoading(true)
    setPopularComics([])
    setComics([])
    setRetry((value) => value + 1)
  }

  return (
    <main className="reader-content">
      {loading ? (
        <Loading label="Đang tìm những câu chuyện hay..." />
      ) : error ? (
        <ErrorMessage message={error} onRetry={retryLoad} />
      ) : comics.length === 0 ? (
        <EmptyState
          actionLabel="Thử tìm kiếm"
          actionTo="/search"
          description="Danh sách truyện công khai hiện chưa có nội dung."
          title="Chưa có truyện để khám phá"
        />
      ) : (
        <>
          {featured && (
            <section className="home-hero">
              <CoverImage className="home-hero-cover" src={featured.coverUrl} title={featured.title} />
              <div className="home-hero-copy">
                <div className="hero-tags">
                  <span className="hero-tag">MANGA</span>
                  <span className="hero-tag hero-tag-live">● {featured.publicationStatus === 'COMPLETED'
                    ? 'Đã hoàn thành'
                    : featured.publicationStatus === 'HIATUS' ? 'Tạm ngưng' : 'Đang tiến hành'}</span>
                </div>
                <h1>{featured.title}</h1>
                <p>
                  {featured.authorName ? `Tác giả ${featured.authorName}. ` : ''}
                  Khám phá câu chuyện và các chương mới nhất trên ComicHub.
                </p>
                {featuredChapterError && <p className="hero-chapter-error" role="status">{featuredChapterError}</p>}
                <div className="featured-actions">
                  <Link className="button button-primary" to={featuredChapter ? `/read/${featuredChapter.id}` : `/comics/${featured.id}`}>
                    {featuredChapter ? 'Đọc ngay' : 'Xem truyện'} <span aria-hidden="true">→</span>
                  </Link>
                  <Link className="button button-secondary" to={`/comics/${featured.id}`}>Xem chi tiết</Link>
                </div>
              </div>
            </section>
          )}

          <div className="home-columns">
            <div className="home-feed">
              <section className="reader-section home-section">
                <div className="section-heading">
                  <div><h2>Truyện mới cập nhật</h2></div>
                  <Link className="section-link" to="/updates">Xem tất cả <span aria-hidden="true">→</span></Link>
                </div>
                <div className="comic-grid home-card-grid">
                  {comics.map((comic) => <ComicCard comic={comic} key={comic.id} />)}
                </div>
                <div aria-hidden="true" ref={latestSentinel} />
                {comicLoadMoreError ? (
                  <p className="inline-notice" role="status">{comicLoadMoreError} <button className="text-button" onClick={() => { setHasMoreComics(true); setComicLoadMoreError('') }} type="button">Thử lại</button></p>
                ) : loadingMoreComics ? <Loading label="Đang tải thêm truyện mới..." /> : null}
              </section>

              <section className="reader-section home-section">
                <div className="section-heading">
                  <div><h2>Truyện phổ biến theo thể loại</h2></div>
                  <Link className="section-link" to="/search">Xem tất cả <span aria-hidden="true">→</span></Link>
                </div>
                {categories.length > 0 ? (
                  <div className="category-pills home-category-pills">
                    <Link className="category-pill is-selected" to="/search">Tất cả</Link>
                    {categories.slice(0, 7).map((category) => (
                      <Link
                        className="category-pill"
                        key={category.id}
                        to={`/search?categoryId=${category.id}`}
                      >
                        {category.name}
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="muted-copy">{categoryError || 'Chưa có thể loại nào được tạo.'}</p>
                )}
                <div className="comic-grid home-card-grid popular-grid">
                  {popularComics.map((comic) => <ComicCard comic={comic} key={comic.id} />)}
                </div>
                {popularLoading ? <Loading label="Đang tải truyện phổ biến..." /> : popularError ? (
                  <p className="inline-notice" role="status">{popularError}</p>
                ) : null}
                <div aria-hidden="true" ref={popularSentinel} />
                {popularLoadMoreError ? (
                  <p className="inline-notice" role="status">{popularLoadMoreError} <button className="text-button" onClick={() => { setHasMorePopular(true); setPopularLoadMoreError('') }} type="button">Thử lại</button></p>
                ) : loadingMorePopular ? <Loading label="Đang tải thêm truyện phổ biến..." /> : null}
              </section>
            </div>

            <aside className="home-sidebar">
              <ReaderAiChat />

              <section className="home-side-card">
                <div className="side-card-heading">
                  <span className="side-card-icon">◷</span>
                  <div><strong>Chế độ đọc tập trung</strong><small>Tối ưu cho màn hình đêm</small></div>
                  <span className="side-card-note">Tự động</span>
                </div>
              </section>

              {isAuthenticated && (
                <section className="home-side-card">
                  <div className="section-heading side-section-heading">
                    <div><h2>Đọc tiếp</h2></div>
                    <Link className="section-link" to="/reader/history">Tất cả</Link>
                  </div>
                  {visibleHistoryError ? (
                    <p className="inline-notice" role="status">{visibleHistoryError}</p>
                  ) : visibleHistory.length ? (
                    <div className="continue-list side-continue-list">
                      {visibleHistory.slice(0, 3).map((item) => (
                        <Link className="continue-card" key={item.id} to={`/read/${item.chapterId}?page=${item.lastPageNumber}`}>
                          <CoverImage src={item.comicCoverUrl} title={item.comicTitle} />
                          <span className="continue-copy">
                            <strong>{item.comicTitle}</strong>
                            <span>Ch. {item.chapterNumber} · Trang {item.lastPageNumber}/{item.pageCount}</span>
                            <span className="continue-date">{formatDate(item.readAt)}</span>
                          </span>
                          <span className="continue-arrow" aria-hidden="true">→</span>
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <p className="muted-copy">Lịch sử đọc sẽ hiện ở đây khi bạn bắt đầu đọc.</p>
                  )}
                </section>
              )}
            </aside>
          </div>
        </>
      )}
    </main>
  )
}
