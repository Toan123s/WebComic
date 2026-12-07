import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { EmptyState } from '../../components/common/EmptyState'
import { ErrorMessage } from '../../components/common/ErrorMessage'
import { Loading } from '../../components/common/Loading'
import { CoverImage } from '../../components/reader/CoverImage'
import { ComicSocialPanel } from '../../components/reader/ComicSocialPanel'
import { useAuth } from '../../hooks/useAuth'
import { bookmarkApi } from '../../services/api/bookmarkApi'
import { chapterApi } from '../../services/api/chapterApi'
import { comicApi } from '../../services/api/comicApi'
import { getApiErrorMessage } from '../../services/api/apiClient'
import type { Category, Comic, ComicSummary } from '../../types/comic'
import type { Chapter } from '../../types/chapter'
import type { Bookmark } from '../../types/reader'
import { formatCount, formatDate } from '../../utils/media'

const publicationLabels: Record<string, string> = {
  ONGOING: 'Đang tiến hành',
  COMPLETED: 'Đã hoàn thành',
  HIATUS: 'Tạm ngưng',
}

const badgeTones: Record<string, { label: string; tone: string }> = {
  COMPLETED: { label: 'HOÀN THÀNH', tone: 'is-free' },
  ONGOING: { label: 'ĐANG RA', tone: 'is-ongoing' },
  HIATUS: { label: 'TẠM NGƯNG', tone: 'is-member' },
}

export function ComicDetailPage() {
  const { comicId: rawId } = useParams()
  const comicId = Number(rawId)
  const validId = Number.isSafeInteger(comicId) && comicId > 0
  const { isAuthenticated, session } = useAuth()
  const navigate = useNavigate()
  const [comic, setComic] = useState<Comic | null>(null)
  const [chapters, setChapters] = useState<Chapter[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [recommendations, setRecommendations] = useState<ComicSummary[]>([])
  const [recommendationsOwnerId, setRecommendationsOwnerId] = useState<number | null>(null)
  const [recommendationError, setRecommendationError] = useState('')
  const [recommendationLoadMoreError, setRecommendationLoadMoreError] = useState('')
  const [recommendationNextPage, setRecommendationNextPage] = useState(1)
  const [recommendationsHaveMore, setRecommendationsHaveMore] = useState(false)
  const [loadingMoreRecommendations, setLoadingMoreRecommendations] = useState(false)
  const recommendationSentinel = useRef<HTMLDivElement>(null)
  const loadingRecommendationsRef = useRef(false)
  const [bookmarkState, setBookmarkState] = useState<{
    comicId: number
    userId: number
    bookmark: Bookmark
  } | null>(null)
  const [loadedId, setLoadedId] = useState<number | null>(null)
  const [chaptersLoadedId, setChaptersLoadedId] = useState<number | null>(null)
  const [categoriesLoadedId, setCategoriesLoadedId] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [chapterError, setChapterError] = useState('')
  const [bookmarkError, setBookmarkError] = useState('')
  const [shareNotice, setShareNotice] = useState('')
  const [shareError, setShareError] = useState('')
  const [categoryError, setCategoryError] = useState('')
  const [bookmarkBusy, setBookmarkBusy] = useState(false)
  const [descriptionExpanded, setDescriptionExpanded] = useState(false)
  const loading = validId && loadedId !== comicId
  const chaptersLoading = validId && chaptersLoadedId !== comicId
  const currentChapters = useMemo(
    () => chaptersLoadedId === comicId ? chapters : [],
    [chaptersLoadedId, comicId, chapters],
  )
  const currentCategories = categoriesLoadedId === comicId ? categories : []

  useEffect(() => {
    let active = true
    if (!validId) return () => { active = false }

    comicApi.getById(comicId)
      .then((comicData) => {
        if (!active) return
        setComic(comicData)
        setError('')
        setLoadedId(comicId)
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(getApiErrorMessage(requestError))
          setLoadedId(comicId)
        }
      })

    chapterApi.listByComic(comicId)
      .then((chapterData) => {
        if (!active) return
        setChapters(chapterData.filter((chapter) => chapter.status === 'PUBLISHED'))
        setChapterError('')
        setChaptersLoadedId(comicId)
      })
      .catch((requestError: unknown) => {
        if (active) {
          setChapterError(getApiErrorMessage(requestError))
          setChaptersLoadedId(comicId)
        }
      })

    comicApi.getCategories(comicId)
      .then((items) => {
        if (active) {
          setCategories(items)
          setCategoryError('')
          setCategoriesLoadedId(comicId)
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          setCategoryError(getApiErrorMessage(requestError))
          setCategoriesLoadedId(comicId)
        }
      })

    return () => { active = false }
  }, [comicId, validId])

  useEffect(() => {
    let active = true
    if (!validId) return () => { active = false }
    comicApi.getRecommendations(comicId, 0, 6)
      .then((result) => {
        if (active) {
          setRecommendations(result.content)
          setRecommendationsOwnerId(comicId)
          setRecommendationNextPage(result.page + 1)
          setRecommendationsHaveMore(result.page + 1 < result.totalPages)
          setRecommendationLoadMoreError('')
          setRecommendationError('')
        }
      })
      .catch((requestError: unknown) => {
        if (active) setRecommendationError(getApiErrorMessage(requestError))
      })
    return () => { active = false }
  }, [comicId, validId])

  const loadMoreRecommendations = useCallback(async () => {
    if (
      !validId
      || recommendationsOwnerId !== comicId
      || !recommendationsHaveMore
      || loadingRecommendationsRef.current
    ) return
    loadingRecommendationsRef.current = true
    setLoadingMoreRecommendations(true)
    setRecommendationLoadMoreError('')
    try {
      const result = await comicApi.getRecommendations(comicId, recommendationNextPage, 6)
      setRecommendations((current) => {
        const existingIds = new Set(current.map((item) => item.id))
        return [...current, ...result.content.filter((item) => !existingIds.has(item.id))]
      })
      setRecommendationNextPage(result.page + 1)
      setRecommendationsHaveMore(result.page + 1 < result.totalPages)
    } catch (requestError) {
      setRecommendationsHaveMore(false)
      setRecommendationLoadMoreError(getApiErrorMessage(requestError))
    } finally {
      loadingRecommendationsRef.current = false
      setLoadingMoreRecommendations(false)
    }
  }, [comicId, recommendationNextPage, recommendationsHaveMore, recommendationsOwnerId, validId])

  useEffect(() => {
    const element = recommendationSentinel.current
    if (
      !element
      || !recommendationsHaveMore
      || loadingMoreRecommendations
      || !('IntersectionObserver' in window)
    ) return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) void loadMoreRecommendations()
    }, { rootMargin: '200px' })
    observer.observe(element)
    return () => observer.disconnect()
  }, [loadMoreRecommendations, loadingMoreRecommendations, recommendationsHaveMore])

  useEffect(() => {
    let active = true
    if (isAuthenticated && validId && session) {
      bookmarkApi.list()
        .then((items) => {
          if (active) {
            const found = items.find((item) => item.comicId === comicId)
            setBookmarkState(found
              ? { comicId, userId: session.userId, bookmark: found }
              : null)
            setBookmarkError('')
          }
        })
        .catch((requestError: unknown) => {
          if (active) setBookmarkError(getApiErrorMessage(requestError))
        })
    }
    return () => { active = false }
  }, [comicId, isAuthenticated, session, validId])

  const bookmark = isAuthenticated && session
    && bookmarkState?.comicId === comicId
    && bookmarkState.userId === session.userId
    ? bookmarkState.bookmark
    : null
  const latestChapter = useMemo(
    () => currentChapters.reduce<Chapter | null>(
      (latest, chapter) => !latest || chapter.chapterNumber > latest.chapterNumber ? chapter : latest,
      null,
    ),
    [currentChapters],
  )
  const firstChapter = useMemo(
    () => currentChapters.reduce<Chapter | null>(
      (first, chapter) => !first || chapter.chapterNumber < first.chapterNumber ? chapter : first,
      null,
    ),
    [currentChapters],
  )
  const orderedChapters = useMemo(
    () => [...currentChapters].sort((left, right) => right.chapterNumber - left.chapterNumber),
    [currentChapters],
  )

  const toggleBookmark = async () => {
    if (!isAuthenticated || !session) {
      navigate('/login', { state: { from: { pathname: `/comics/${comicId}` } } })
      return
    }
    setBookmarkBusy(true)
    setBookmarkError('')
    try {
      if (bookmark) {
        await bookmarkApi.remove(bookmark.id)
        setBookmarkState(null)
      } else {
        const added = await bookmarkApi.add(comicId)
        setBookmarkState({
          comicId,
          userId: session.userId,
          bookmark: added,
        })
      }
    } catch (requestError) {
      setBookmarkError(getApiErrorMessage(requestError))
    } finally {
      setBookmarkBusy(false)
    }
  }

  const shareComic = async (comicToShare: Comic) => {
    setShareNotice('')
    setShareError('')
    const url = window.location.href

    try {
      if (navigator.share) {
        await navigator.share({
          title: comicToShare.title,
          text: comicToShare.description || `Đọc "${comicToShare.title}" trên ComicHub.`,
          url,
        })
        setShareNotice('Đã chia sẻ truyện.')
        return
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url)
        setShareNotice('Đã sao chép liên kết truyện.')
        return
      }
      setShareError('Trình duyệt không hỗ trợ chia sẻ liên kết. Hãy sao chép URL trên thanh địa chỉ.')
    } catch (shareError) {
      if (shareError instanceof DOMException && shareError.name === 'AbortError') return
      setShareError('Không thể chia sẻ liên kết. Hãy sao chép URL trên thanh địa chỉ.')
    }
  }

  if (!validId) return <main className="reader-content"><ErrorMessage message="Đường dẫn truyện không hợp lệ." /></main>
  if (loading) return <main className="reader-content"><Loading label="Đang mở thông tin truyện..." /></main>
  if (error || !comic) {
    return <main className="reader-content"><ErrorMessage message={error || 'Không tìm thấy truyện.'} onRetry={() => window.location.reload()} /></main>
  }

  const badge = badgeTones[comic.publicationStatus] ?? {
    label: comic.publicationStatus,
    tone: 'is-ongoing',
  }
  const fullDescription = comic.description?.trim() || 'Tác giả chưa thêm phần giới thiệu cho bộ truyện này.'
  const isLongDescription = fullDescription.length > 220

  return (
    <main className="reader-content comic-detail-page waka-detail-page">
      <div aria-hidden="true" className="waka-detail-glow" />
      <nav aria-label="Breadcrumb" className="waka-breadcrumb">
        <Link to="/">Trang chủ</Link>
        <span aria-hidden="true">›</span>
        <span>{comic.title}</span>
      </nav>

      <div className="comic-detail-layout">
        <div className="comic-detail-main">
          <section className="comic-detail-hero waka-detail-hero">
            <div className="detail-cover-wrap waka-detail-cover">
              <CoverImage className="detail-cover" src={comic.coverUrl} title={comic.title} />
              <span aria-hidden="true" className="book-border" />
              <span className={`comic-status-tag ${badge.tone}`}>{badge.label}</span>
              <span className="detail-cover-rating">★ {comic.ratingAvg?.toFixed(1) ?? '—'}</span>
            </div>

            <div className="detail-copy waka-detail-copy">
              <h1>{comic.title}</h1>
              <div className="waka-detail-rating-row">
                <strong>{comic.ratingAvg?.toFixed(1) ?? '—'}</strong>
                <span aria-hidden="true" className="waka-stars">★★★★★</span>
                <span>· {formatCount(comic.ratingCount)} đánh giá</span>
              </div>

              <div className="waka-trend-pill">
                <span className="waka-trend-badge">{publicationLabels[comic.publicationStatus] ?? comic.publicationStatus}</span>
                <span>{formatCount(comic.viewCount)} lượt đọc trên ComicHub</span>
              </div>

              <div className="detail-creator-stats waka-detail-meta-grid">
                <div>
                  <span>Tác giả</span>
                  <strong>{comic.authorName || 'Tác giả ẩn danh'}</strong>
                </div>
                <div>
                  <span>Thể loại</span>
                  <strong>
                    {currentCategories.length
                      ? currentCategories.map((c) => c.name).join(', ')
                      : categoriesLoadedId === comicId && categoryError
                        ? 'Không tải được'
                        : 'Đang cập nhật'}
                  </strong>
                </div>
                <div>
                  <span>Số chương</span>
                  <strong>{chaptersLoading ? 'Đang tải...' : `${currentChapters.length} chương`}</strong>
                </div>
                <div>
                  <span>Cập nhật</span>
                  <strong>{formatDate(comic.updatedAt)}</strong>
                </div>
              </div>

              <div className="waka-detail-divider" />

              <div className="detail-actions waka-detail-actions">
                {latestChapter ? (
                  <Link className="button button-primary waka-read-cta" to={`/read/${latestChapter.id}`}>
                    <span aria-hidden="true">📖</span> Đọc chương mới nhất
                  </Link>
                ) : (
                  <button className="button button-primary waka-read-cta" disabled type="button">
                    {chaptersLoading ? 'Đang tải chương...' : chapterError ? 'Không tải được chương' : 'Chưa có chương công khai'}
                  </button>
                )}
                {firstChapter && (
                  <Link className="button button-secondary" to={`/read/${firstChapter.id}`}>Đọc từ đầu</Link>
                )}
                <button
                  aria-label={bookmark ? 'Bỏ lưu khỏi tủ truyện' : 'Thêm vào tủ truyện'}
                  aria-pressed={bookmark !== null}
                  className={`waka-circle-action ${bookmark ? 'is-saved' : ''}`}
                  disabled={bookmarkBusy}
                  onClick={toggleBookmark}
                  title={bookmark ? 'Bỏ lưu' : 'Thêm vào tủ truyện'}
                  type="button"
                >
                  {bookmark ? '♥' : '♡'}
                </button>
                <button
                  aria-label="Chia sẻ truyện"
                  className="waka-circle-action"
                  onClick={() => void shareComic(comic)}
                  title="Chia sẻ truyện"
                  type="button"
                >
                  ↗
                </button>
              </div>
              {bookmarkError && <p className="form-error" role="alert">{bookmarkError}</p>}
              {shareError && <p className="form-error" role="alert">{shareError}</p>}
              {shareNotice && <p className="form-success" role="status">{shareNotice}</p>}

              <div className="waka-detail-synopsis">
                <p className={descriptionExpanded ? '' : 'is-clamped'}>{fullDescription}</p>
                {isLongDescription && (
                  <button
                    className="text-button waka-expand-link"
                    onClick={() => setDescriptionExpanded((expanded) => !expanded)}
                    type="button"
                  >
                    {descriptionExpanded ? 'Thu gọn' : '... Xem thêm'}
                  </button>
                )}
              </div>
            </div>
          </section>

          <section className="chapter-list-section detail-panel">
            <div className="section-heading">
              <div><h2>Danh sách chương ({chaptersLoading ? '...' : currentChapters.length})</h2></div>
              <span className="chapter-count">
                {chaptersLoading ? 'Đang tải...' : `${currentChapters.length} chương`}
              </span>
            </div>
            {chaptersLoading ? (
              <Loading label="Đang tải danh sách chương..." />
            ) : chapterError ? (
              <p className="form-error" role="alert">Không tải được danh sách chương: {chapterError}</p>
            ) : currentChapters.length ? (
              <div className="chapter-list">
                {orderedChapters.map((chapter) => (
                  <Link className="chapter-row" key={chapter.id} to={`/read/${chapter.id}`}>
                    <span className="chapter-row-number">Chương {chapter.chapterNumber}</span>
                    <span className="chapter-row-title">{chapter.title || `Chương ${chapter.chapterNumber}`}</span>
                    <span className="chapter-row-pages">{chapter.pageCount} trang</span>
                    <span className="chapter-row-date">{formatDate(chapter.publishedAt)}</span>
                    <span className="waka-chapter-read-pill">ĐỌC NGAY</span>
                  </Link>
                ))}
              </div>
            ) : (
              <EmptyState description="Các chương sẽ xuất hiện ở đây sau khi được xuất bản." title="Chưa có chương công khai" />
            )}
          </section>

          <ComicSocialPanel comicId={comicId} comicTitle={comic.title} />
        </div>

        <aside className="comic-detail-sidebar">
          <section className="waka-promo-card">
            <div className="waka-promo-header">ƯU ĐÃI HỘI VIÊN</div>
            <div className="waka-promo-inner">
              <div>
                <strong>GÓI COMICHUB AI</strong>
                <small>Gợi ý truyện theo gu cùng AI</small>
              </div>
              <Link className="button button-primary button-small" to="/plans">XEM NGAY</Link>
            </div>
            <div className="waka-promo-footer">Đọc toàn bộ chương truyện hoàn toàn miễn phí</div>
          </section>

          <section className="detail-side-card">
            <h2>Thông số tương tác</h2>
            <div className="detail-metric"><span>Lượt xem</span><strong>{formatCount(comic.viewCount)}</strong></div>
            <div className="detail-metric"><span>Đánh giá</span><strong>★ {comic.ratingAvg?.toFixed(1) ?? '—'} / 5</strong></div>
            <div className="detail-metric"><span>Số chương</span><strong>{chapters.length}</strong></div>
            <div className="detail-metric"><span>Cập nhật</span><strong>{formatDate(comic.updatedAt)}</strong></div>
          </section>

          <section className="detail-side-card">
            <div className="section-heading"><div><h2>Có thể bạn thích</h2></div></div>
            {recommendationsOwnerId !== comicId && recommendationError ? (
              <p className="muted-copy">{recommendationError}</p>
            ) : recommendationsOwnerId !== comicId ? (
              <Loading label="Đang tải truyện gợi ý..." />
            ) : recommendations.length ? recommendations.map((item) => (
              <Link className="recommendation-row" key={item.id} to={`/comics/${item.id}`}>
                <CoverImage src={item.coverUrl} title={item.title} />
                <span><strong>{item.title}</strong><small>★ {item.ratingAvg?.toFixed(1) ?? '—'} · {formatCount(item.viewCount)} lượt xem</small></span>
              </Link>
            )) : <p className="muted-copy">{recommendationError || 'Chưa có truyện gợi ý.'}</p>}
            <div aria-hidden="true" ref={recommendationSentinel} />
            {recommendationLoadMoreError ? (
              <p className="field-hint" role="status">
                {recommendationLoadMoreError}{' '}
                <button className="text-button" onClick={() => { setRecommendationsHaveMore(true); setRecommendationLoadMoreError('') }} type="button">Thử lại</button>
              </p>
            ) : loadingMoreRecommendations ? <Loading label="Đang tải thêm truyện gợi ý..." /> : null}
          </section>
        </aside>
      </div>
    </main>
  )
}
