import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { EmptyState } from '../../components/common/EmptyState'
import { ErrorMessage } from '../../components/common/ErrorMessage'
import { Loading } from '../../components/common/Loading'
import { ComicCard } from '../../components/reader/ComicCard'
import { CoverImage } from '../../components/reader/CoverImage'
import { ReaderAiChat } from '../../components/reader/ReaderAiChat'
import { useAuth } from '../../hooks/useAuth'
import { comicApi } from '../../services/api/comicApi'
import { categoryApi } from '../../services/api/categoryApi'
import { readingHistoryApi } from '../../services/api/readingHistoryApi'
import { getApiErrorMessage } from '../../services/api/apiClient'
import type { Category, ComicSummary } from '../../types/comic'
import type { ReadingHistory } from '../../types/reader'
import { formatDate } from '../../utils/media'

export function HomePage() {
  const { isAuthenticated, session } = useAuth()
  const location = useLocation()
  const locationState = location.state
  const registrationEmail = locationState
    && typeof locationState === 'object'
    && 'registrationEmail' in locationState
    && typeof locationState.registrationEmail === 'string'
    ? locationState.registrationEmail
    : ''
  const userId = session?.userId ?? null
  const [comics, setComics] = useState<ComicSummary[]>([])
  const [popularComics, setPopularComics] = useState<ComicSummary[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [selectedPopularCategoryId, setSelectedPopularCategoryId] = useState<number | null>(null)
  const [history, setHistory] = useState<ReadingHistory[]>([])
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
  const popularRequestVersionRef = useRef(0)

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
    comicApi.search({
      page: 0,
      size: 6,
      sortBy: 'ratingAvg',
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
  }, [retry, selectedPopularCategoryId])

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

  const visibleHistory = session && historyOwnerId === session.userId ? history : []
  const visibleHistoryError = session && historyError?.userId === session.userId
    ? historyError.message
    : ''

  const selectPopularCategory = (categoryId: number | null) => {
    if (selectedPopularCategoryId === categoryId) return
    popularRequestVersionRef.current += 1
    setSelectedPopularCategoryId(categoryId)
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
    if (popularLoading || !hasMorePopular || loadingPopularRef.current) return
    loadingPopularRef.current = true
    setLoadingMorePopular(true)
    setPopularLoadMoreError('')
    const categoryId = selectedPopularCategoryId
    const requestVersion = popularRequestVersionRef.current
    try {
      const result = await comicApi.search({
        page: nextPopularPage,
        size: 6,
        sortBy: 'ratingAvg',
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
  }, [hasMorePopular, nextPopularPage, popularLoading, selectedPopularCategoryId])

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
    setRetry((value) => value + 1)
  }

  return (
    <main className="reader-content">
      {registrationEmail && (
        <p className="inline-notice" role="status">
          Đăng ký thành công. Tài khoản của bạn đã sẵn sàng.
          {' '}<Link to="/login">Đăng nhập</Link> để sử dụng các tính năng cá nhân.
        </p>
      )}
      <section className="home-hero">
        <div className="home-hero-copy">
          <div className="hero-tags">
            <span className="hero-tag">MANGA</span>
            <span className="hero-tag">WEBTOON</span>
            <span className="hero-tag">MANHWA</span>
          </div>
          <h1>Mỗi trang truyện, một thế giới mới</h1>
          <p>
            Khám phá truyện mới cập nhật, tìm câu chuyện hợp gu và bắt đầu hành trình đọc của bạn trên ComicHub.
          </p>
          <div className="featured-actions">
            <Link className="button button-primary" to="/updates">
              Đọc truyện ngay <span aria-hidden="true">→</span>
            </Link>
            <Link className="button button-secondary" to="/search">Khám phá truyện</Link>
          </div>
        </div>
      </section>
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
                  <div aria-label="Lọc truyện theo thể loại" className="category-pills home-category-pills" role="group">
                    <button
                      aria-pressed={selectedPopularCategoryId === null}
                      className={`category-pill ${selectedPopularCategoryId === null ? 'is-selected' : ''}`}
                      onClick={() => selectPopularCategory(null)}
                      type="button"
                    >
                      Tất cả
                    </button>
                    {categories.slice(0, 7).map((category) => (
                      <button
                        aria-pressed={selectedPopularCategoryId === category.id}
                        className={`category-pill ${selectedPopularCategoryId === category.id ? 'is-selected' : ''}`}
                        key={category.id}
                        onClick={() => selectPopularCategory(category.id)}
                        type="button"
                      >
                        {category.name}
                      </button>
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
      )}
    </main>
  )
}
