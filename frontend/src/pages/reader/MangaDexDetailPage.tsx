import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ErrorMessage } from '../../components/common/ErrorMessage'
import { Loading } from '../../components/common/Loading'
import { AniListLibraryActions } from '../../components/reader/AniListLibraryActions'
import { AniListSocialPanel } from '../../components/reader/AniListSocialPanel'
import { CoverImage } from '../../components/reader/CoverImage'
import { aniListApi } from '../../services/api/aniListApi'
import { mangaDexApi } from '../../services/api/mangaDexApi'
import { getApiErrorMessage } from '../../services/api/apiClient'
import type { AniListMedia } from '../../types/anilist'
import type { MangaDexChapter, MangaDexManga, MangaDexReaderContext } from '../../types/mangadex'
import { formatDate } from '../../utils/media'

const publicationLabels: Record<string, string> = {
  ongoing: 'Đang tiến hành',
  completed: 'Đã hoàn thành',
  hiatus: 'Tạm ngưng',
  cancelled: 'Đã hủy',
}

function MangaDexChapterLink({
  chapter,
  context,
  className,
  children,
}: {
  chapter: MangaDexChapter
  context: MangaDexReaderContext
  className: string
  children: ReactNode
}) {
  if (chapter.pages > 0) {
    return (
      <Link
        className={className}
        state={context}
        to={`/mangadex/read/${chapter.id}`}
      >
        {children}
      </Link>
    )
  }
  if (chapter.externalUrl) {
    return (
      <a className={className} href={chapter.externalUrl} rel="noreferrer" target="_blank">
        {children}
      </a>
    )
  }
  return <div className={`${className} is-unavailable`}>{children}</div>
}

function MangaDexChapterRows({
  chapters,
  context,
}: {
  chapters: MangaDexChapter[]
  context: MangaDexReaderContext
}) {
  return (
    <div className="chapter-list">
      {chapters.map((chapter) => (
        <MangaDexChapterLink
          chapter={chapter}
          className="chapter-row mangadex-chapter-row"
          context={context}
          key={chapter.id}
        >
          <span className="chapter-row-number">
            {chapter.chapter ? `Chương ${chapter.chapter}` : 'Chương ngoài số'}
          </span>
          <span className="chapter-row-title">
            {chapter.title || 'Không có tiêu đề riêng'}
          </span>
          <span className="chapter-row-pages">
            {chapter.pages > 0 ? `${chapter.pages} trang` : 'Nguồn ngoài'}
          </span>
          <span className="chapter-row-date">{formatDate(chapter.publishAt)}</span>
          <span className="waka-chapter-read-pill">
            {chapter.pages > 0 ? 'ĐỌC NGAY' : 'MỞ NGUỒN ↗'}
          </span>
        </MangaDexChapterLink>
      ))}
    </div>
  )
}

export function MangaDexDetailPage() {
  const { mangaId = '' } = useParams()
  const [chapterPanelOpen, setChapterPanelOpen] = useState(false)
  const [descriptionExpanded, setDescriptionExpanded] = useState(false)
  const [shareNotice, setShareNotice] = useState('')
  const [shareError, setShareError] = useState('')
  const openPanelButton = useRef<HTMLButtonElement>(null)
  const closePanelButton = useRef<HTMLButtonElement>(null)
  const [result, setResult] = useState<{
    id: string
    manga: MangaDexManga | null
    chapters: MangaDexChapter[]
    firstChapter: MangaDexChapter | null
    chapterError: string
    error: string
  } | null>(null)
  const [allChaptersResult, setAllChaptersResult] = useState<{
    id: string
    chapters: MangaDexChapter[]
    error: string
  } | null>(null)
  const [aniListDetails, setAniListDetails] = useState<{
    id: number
    media: AniListMedia
  } | null>(null)
  const mangaAniListId = result?.id === mangaId ? result.manga?.aniListId ?? null : null
  const loading = result?.id !== mangaId

  useEffect(() => {
    let active = true
    if (!mangaAniListId) return () => { active = false }
    aniListApi.getById(mangaAniListId)
      .then((media) => {
        if (active) setAniListDetails({ id: mangaAniListId, media })
      })
      .catch((requestError: unknown) => {
        if (active) {
          console.warn('AniList cover fallback unavailable:', getApiErrorMessage(requestError))
        }
      })
    return () => { active = false }
  }, [mangaAniListId])

  useEffect(() => {
    if (!chapterPanelOpen) return
    const previousOverflow = document.body.style.overflow
    const trigger = openPanelButton.current
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setChapterPanelOpen(false)
    }
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', closeOnEscape)
    closePanelButton.current?.focus()
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', closeOnEscape)
      if (trigger?.isConnected) trigger.focus()
    }
  }, [chapterPanelOpen])

  useEffect(() => {
    let active = true
    if (!mangaId) return () => { active = false }
    const previewPromise = Promise.all([
      mangaDexApi.listLatestChapters(mangaId, 'all', 5),
      mangaDexApi.listFirstChapters(mangaId, 'all').catch(() => []),
    ])
      .then(([chapters, firstChapters]) => ({
        chapters,
        firstChapter: firstChapters[0] ?? null,
        error: '',
      }))
      .catch((requestError: unknown) => ({
        chapters: [],
        firstChapter: null,
        error: getApiErrorMessage(requestError),
      }))
    Promise.all([
      mangaDexApi.getManga(mangaId),
      previewPromise,
    ])
      .then(([manga, preview]) => {
        if (active) setResult({
          id: mangaId,
          manga,
          chapters: preview.chapters,
          firstChapter: preview.firstChapter,
          chapterError: preview.error,
          error: '',
        })
      })
      .catch((requestError: unknown) => {
        if (active) setResult({
          id: mangaId,
          manga: null,
          chapters: [],
          firstChapter: null,
          chapterError: '',
          error: getApiErrorMessage(requestError),
        })
      })
    return () => { active = false }
  }, [mangaId])

  useEffect(() => {
    if (!chapterPanelOpen || !mangaId || allChaptersResult?.id === mangaId) return
    let active = true
    mangaDexApi.listChapters(mangaId, 'all')
      .then((chapters) => {
        if (active) {
          setAllChaptersResult({
            id: mangaId,
            chapters: chapters.filter((chapter) => chapter.pages > 0 || chapter.externalUrl),
            error: '',
          })
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          setAllChaptersResult({
            id: mangaId,
            chapters: [],
            error: getApiErrorMessage(requestError),
          })
        }
      })
    return () => { active = false }
  }, [allChaptersResult?.id, chapterPanelOpen, mangaId])

  if (loading) {
    return <main className="reader-content"><Loading label="Đang tải truyện và danh sách chương từ MangaDex..." /></main>
  }
  if (!result?.manga || result.error) {
    return (
      <main className="reader-content">
        <ErrorMessage
          message={result?.error || 'Không tìm thấy truyện trên MangaDex.'}
          onRetry={() => window.location.reload()}
        />
      </main>
    )
  }

  const { manga, chapters, chapterError, firstChapter } = result
  const readableChapters = chapters.filter((chapter) => chapter.pages > 0 || chapter.externalUrl)
  const newestFirstChapters = [...readableChapters].sort((left, right) => {
    const leftDate = Date.parse(left.publishAt ?? '')
    const rightDate = Date.parse(right.publishAt ?? '')
    return (Number.isFinite(rightDate) ? rightDate : 0) - (Number.isFinite(leftDate) ? leftDate : 0)
  })
  const latestChapter = newestFirstChapters[0] ?? null
  const previewChapters = newestFirstChapters.slice(0, 4)
  const allChapters = allChaptersResult?.id === mangaId ? allChaptersResult : null
  const allChaptersLoading = chapterPanelOpen && !allChapters
  const allChaptersNewestFirst = [...(allChapters?.chapters ?? [])].sort((left, right) => {
    const leftDate = Date.parse(left.publishAt ?? '')
    const rightDate = Date.parse(right.publishAt ?? '')
    return (Number.isFinite(rightDate) ? rightDate : 0) - (Number.isFinite(leftDate) ? leftDate : 0)
  })
  const linkedAniList = aniListDetails?.id === manga.aniListId ? aniListDetails.media : null
  const fallbackCoverUrl = linkedAniList?.coverUrl ?? undefined
  const fullDescription = manga.description?.trim()
    || linkedAniList?.description?.trim()
    || 'MangaDex chưa có phần giới thiệu cho bộ truyện này.'
  const isLongDescription = fullDescription.length > 220
  const creatorNames = [...manga.authors, ...manga.artists]
  const alternativeTitles = manga.altTitles
    .filter((title) => title !== manga.title)
    .slice(0, 6)
  const communityScore = linkedAniList?.averageScore
  const context: MangaDexReaderContext = {
    mangaId: manga.id,
    mangaTitle: manga.title,
    language: 'all',
    detailPath: `/mangadex/${manga.id}`,
  }

  const shareManga = async () => {
    setShareNotice('')
    setShareError('')
    const url = window.location.href
    try {
      if (navigator.share) {
        await navigator.share({ title: manga.title, text: fullDescription, url })
        setShareNotice('Đã chia sẻ truyện.')
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url)
        setShareNotice('Đã sao chép liên kết truyện.')
      } else {
        setShareError('Trình duyệt không hỗ trợ chia sẻ. Hãy sao chép URL trên thanh địa chỉ.')
      }
    } catch (requestError) {
      if (requestError instanceof DOMException && requestError.name === 'AbortError') return
      setShareError('Không thể chia sẻ liên kết. Hãy sao chép URL trên thanh địa chỉ.')
    }
  }

  return (
    <main className="reader-content comic-detail-page waka-detail-page anilist-detail-page">
      <div aria-hidden="true" className="waka-detail-glow" />
      <nav aria-label="Breadcrumb" className="waka-breadcrumb">
        <Link to="/">Trang chủ</Link>
        <span aria-hidden="true">›</span>
        <Link to="/#mangadex">Manga có chương</Link>
        <span aria-hidden="true">›</span>
        <span>{manga.title}</span>
      </nav>

      <div className="comic-detail-layout">
        <div className="comic-detail-main">
          <section className="comic-detail-hero waka-detail-hero anilist-detail-hero">
            <div className="detail-cover-wrap waka-detail-cover">
              <CoverImage
                className="detail-cover"
                fallbackSrc={fallbackCoverUrl}
                loading="eager"
                src={manga.coverUrl}
                title={manga.title}
              />
              {communityScore !== null && communityScore !== undefined && (
                <span className="detail-cover-rating">★ {(communityScore / 10).toFixed(1)}</span>
              )}
              <span aria-hidden="true" className="book-border" />
              <span className="comic-status-tag is-ongoing">
                {publicationLabels[manga.status] ?? 'MANGADEX'}
              </span>
            </div>
            <div className="detail-copy waka-detail-copy">
              <h1>{manga.title}</h1>
              {manga.nativeTitle !== manga.title && <p className="detail-subtitle">{manga.nativeTitle}</p>}
              <div className="waka-detail-rating-row">
                <strong>{communityScore ? (communityScore / 10).toFixed(1) : '—'}</strong>
                <span aria-hidden="true" className="waka-stars">★★★★★</span>
                <span>· Điểm AniList</span>
              </div>
              <div className="waka-trend-pill">
                <span className="waka-trend-badge">MangaDex</span>
                <span>Truyện có chapter khả dụng</span>
              </div>
              <div className="detail-creator-stats waka-detail-meta-grid">
                <div>
                  <span>Tác giả / họa sĩ</span>
                  <strong>{creatorNames.length ? creatorNames.join(', ') : 'Chưa cập nhật'}</strong>
                </div>
                <div>
                  <span>Thể loại</span>
                  <strong>{manga.genres.length ? manga.genres.join(', ') : 'Chưa cập nhật'}</strong>
                </div>
                <div>
                  <span>Chương mới nhất</span>
                  <strong>{latestChapter?.chapter ? `Chương ${latestChapter.chapter}` : 'Chưa có'}</strong>
                </div>
                <div>
                  <span>Cập nhật</span>
                  <strong>{formatDate(manga.updatedAt)}</strong>
                </div>
              </div>
              <div className="waka-detail-divider" />
              <div className="detail-actions waka-detail-actions">
                {latestChapter ? (
                  <MangaDexChapterLink
                    chapter={latestChapter}
                    className="button button-primary waka-read-cta"
                    context={context}
                  >
                    <span aria-hidden="true">📖</span> Đọc chương mới nhất
                  </MangaDexChapterLink>
                ) : (
                  <button className="button button-primary waka-read-cta" disabled type="button">
                    Chưa có chapter khả dụng
                  </button>
                )}
                {firstChapter && (
                  <MangaDexChapterLink chapter={firstChapter} className="button button-secondary" context={context}>
                    Đọc từ đầu
                  </MangaDexChapterLink>
                )}
                <a
                  className="button button-secondary"
                  href={`https://mangadex.org/title/${manga.id}`}
                  rel="noreferrer"
                  target="_blank"
                >
                  MangaDex ↗
                </a>
                {manga.aniListId !== null && (
                  <AniListLibraryActions
                    coverUrl={fallbackCoverUrl ?? manga.coverUrl}
                    inline
                    mediaId={manga.aniListId}
                    returnPath={`/mangadex/${manga.id}`}
                    title={manga.title}
                  />
                )}
                <button className="button button-secondary" onClick={() => void shareManga()} type="button">
                  Chia sẻ
                </button>
              </div>
              {manga.aniListId === null && (
                <p className="mangadex-attribution">
                  Chưa thể lưu hoặc theo dõi truyện này vì MangaDex chưa có liên kết AniList.
                </p>
              )}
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
                <p className="mangadex-attribution">
                  Chapter và nội dung đọc do MangaDex cung cấp. ComicHub không lưu bản sao ảnh chương.
                </p>
              </div>
            </div>
          </section>

          <section className="chapter-list-section detail-panel">
            <div className="section-heading">
              <div><h2>Danh sách chương</h2></div>
              {readableChapters.length > 4 && (
                <button
                  aria-haspopup="dialog"
                  className="button button-secondary"
                  ref={openPanelButton}
                  onClick={() => setChapterPanelOpen(true)}
                  type="button"
                >
                  Xem tất cả chương
                </button>
              )}
            </div>
            {chapterError ? (
              <ErrorMessage
                message={chapterError}
                onRetry={() => window.location.reload()}
              />
            ) : readableChapters.length === 0 ? (
              <p className="mangadex-empty-state">MangaDex hiện không trả về chapter nào có nội dung đọc được.</p>
            ) : (
              <>
                <p className="mangadex-chapter-note">
                  Một số chương không có tiêu đề riêng trên MangaDex; khi đó tên chương được hiển thị theo số chương.
                </p>
                <MangaDexChapterRows chapters={previewChapters} context={context} />
              </>
            )}
            <p className="mangadex-attribution">
              Nguồn: <a href="https://mangadex.org/" rel="noreferrer" target="_blank">MangaDex</a>.
              {' '}Nhóm dịch: {Array.from(new Set(readableChapters.flatMap((chapter) => chapter.scanlationGroups))).join(', ') || 'MangaDex'}
            </p>
          </section>
          {manga.aniListId !== null ? (
            <AniListSocialPanel
              coverUrl={fallbackCoverUrl ?? manga.coverUrl}
              mediaId={manga.aniListId}
              returnPath={`/mangadex/${manga.id}`}
              showLibraryActions={false}
              title={manga.title}
            />
          ) : (
            <section className="detail-panel">
              <div className="section-heading"><div><h2>Tương tác với truyện</h2></div></div>
              <p className="mangadex-empty-state">
                Manga này chưa có liên kết AniList nên ComicHub chưa thể bình luận hoặc đánh giá.
                Bạn vẫn có thể mở trang MangaDex để xem thông tin từ nguồn.
              </p>
            </section>
          )}
          {chapterPanelOpen && (
            <div
              className="mangadex-chapter-panel-backdrop"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) setChapterPanelOpen(false)
              }}
            >
              <section
                aria-labelledby="mangadex-chapter-panel-title"
                aria-modal="true"
                className="mangadex-chapter-panel"
                role="dialog"
              >
                <header className="mangadex-chapter-panel-header">
                  <CoverImage
                    className="mangadex-chapter-panel-cover"
                    fallbackSrc={fallbackCoverUrl}
                    loading="eager"
                    src={manga.coverUrl}
                    title={manga.title}
                  />
                  <div>
                    <h2 id="mangadex-chapter-panel-title">{manga.title}</h2>
                    <p>{allChapters?.chapters.length ?? 'Đang tải'} chương · MangaDex</p>
                  </div>
                  <button
                    aria-label="Đóng danh sách chương"
                    className="mangadex-chapter-panel-close"
                    onClick={() => setChapterPanelOpen(false)}
                    ref={closePanelButton}
                    type="button"
                  >
                    ×
                  </button>
                </header>
                <div className="mangadex-chapter-panel-content">
                  {allChaptersLoading ? (
                    <Loading label="Đang tải toàn bộ danh sách chương..." />
                  ) : allChapters?.error ? (
                    <ErrorMessage
                      message={allChapters.error}
                      onRetry={() => setAllChaptersResult(null)}
                    />
                  ) : (
                    <MangaDexChapterRows chapters={allChaptersNewestFirst} context={context} />
                  )}
                </div>
              </section>
            </div>
          )}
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
            <div className="waka-promo-footer">Đọc chương truyện miễn phí trên ComicHub</div>
          </section>

          <section className="detail-side-card">
            <h2>Thông tin truyện</h2>
            <div className="detail-metric"><span>Trạng thái</span><strong>{publicationLabels[manga.status] ?? 'Chưa cập nhật'}</strong></div>
            <div className="detail-metric"><span>Năm phát hành</span><strong>{manga.year > 0 ? manga.year : 'Chưa rõ'}</strong></div>
            <div className="detail-metric"><span>Chương mới nhất</span><strong>{latestChapter?.chapter ? `Chương ${latestChapter.chapter}` : 'Chưa có'}</strong></div>
            <div className="detail-metric"><span>Cập nhật</span><strong>{formatDate(manga.updatedAt)}</strong></div>
          </section>

          <section className="detail-side-card">
            <h2>Tên khác</h2>
            {alternativeTitles.length ? (
              <ul className="mangadex-alt-titles">
                {alternativeTitles.map((title) => (
                  <li key={title}>{title}</li>
                ))}
              </ul>
            ) : (
              <p className="muted-copy">MangaDex chưa cung cấp tên thay thế.</p>
            )}
          </section>

          <section className="detail-side-card">
            <h2>Nguồn truyện</h2>
            <a href={`https://mangadex.org/title/${manga.id}`} rel="noreferrer" target="_blank">
              MangaDex ↗
            </a>
            {manga.aniListId !== null && (
              <a href={`https://anilist.co/manga/${manga.aniListId}`} rel="noreferrer" target="_blank">
                AniList ↗
              </a>
            )}
          </section>
        </aside>
      </div>
    </main>
  )
}
