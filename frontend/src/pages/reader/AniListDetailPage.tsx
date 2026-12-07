import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import axios from 'axios'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ErrorMessage } from '../../components/common/ErrorMessage'
import { Loading } from '../../components/common/Loading'
import { AniListSocialPanel } from '../../components/reader/AniListSocialPanel'
import { CoverImage } from '../../components/reader/CoverImage'
import { aniListApi } from '../../services/api/aniListApi'
import { mangaDexApi } from '../../services/api/mangaDexApi'
import { getApiErrorMessage } from '../../services/api/apiClient'
import type { AniListMedia } from '../../types/anilist'
import type { MangaDexChapter, MangaDexManga, MangaDexReaderContext } from '../../types/mangadex'
import { formatCount, formatDate } from '../../utils/media'
import {
  ANILIST_GENRE_LABELS,
  formatAniListRelativeTime,
  formatAniListScore,
} from '../../utils/wakaCatalog'

const statusLabels: Record<string, string> = {
  FINISHED: 'Đã hoàn thành',
  RELEASING: 'Đang phát hành',
  NOT_YET_RELEASED: 'Sắp phát hành',
  CANCELLED: 'Đã hủy',
  HIATUS: 'Tạm ngưng',
}

const statusTones: Record<string, string> = {
  FINISHED: 'is-free',
  RELEASING: 'is-ongoing',
  NOT_YET_RELEASED: 'is-member',
  CANCELLED: 'is-member',
  HIATUS: 'is-member',
}

const languageLabels: Record<string, string> = {
  vi: 'Tiếng Việt',
  en: 'English',
  'pt-br': 'Português',
  ja: '日本語',
  zh: '中文',
  'zh-hk': '繁體中文',
  ko: '한국어',
}

function MangaDexChapterLink({
  chapter,
  className,
  children,
  readerContext,
}: {
  chapter: MangaDexChapter
  className: string
  children: ReactNode
  readerContext: MangaDexReaderContext | null
}) {
  if (chapter.pages <= 0) {
    return <span className={className}>{children}</span>
  }
  return (
    <Link className={className} state={readerContext ?? undefined} to={`/mangadex/read/${chapter.id}`}>
      {children}
    </Link>
  )
}

export function AniListDetailPage() {
  const { mediaId: rawId } = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const id = Number(rawId)
  const validId = Number.isSafeInteger(id) && id > 0
  const selectedMangaDexId = searchParams.get('md') ?? ''
  const manualMangaDexQuery = searchParams.get('mdq') ?? ''
  const [loadResult, setLoadResult] = useState<{
    id: number
    media: AniListMedia | null
    error: string
  } | null>(null)
  const [shareNotice, setShareNotice] = useState('')
  const [shareError, setShareError] = useState('')
  const [mangaSearchInput, setMangaSearchInput] = useState<{ id: number; value: string } | null>(null)
  const [mangaDexResult, setMangaDexResult] = useState<{
    id: number
    manga: MangaDexManga | null
    chapters: MangaDexChapter[]
    candidates: MangaDexManga[]
    notFound: boolean
    error: string
  } | null>(null)
  const loading = validId && loadResult?.id !== id

  useEffect(() => {
    let active = true
    if (!validId) return () => { active = false }
    aniListApi.getById(id)
      .then((result) => {
        if (active) {
          setLoadResult({ id, media: result, error: '' })
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          setLoadResult({
            id,
            media: null,
            error: getApiErrorMessage(requestError),
          })
        }
      })
    return () => { active = false }
  }, [id, validId])

  useEffect(() => {
    let active = true
    if (!validId) return () => { active = false }
    const loadMangaDex = async () => {
      const media = await aniListApi.getById(id)
      if (selectedMangaDexId === 'search') {
        const query = manualMangaDexQuery || media.title
        const candidates = await mangaDexApi.searchManga(
          query,
          manualMangaDexQuery ? undefined : media.nativeTitle ?? undefined,
        )
        if (active) setMangaDexResult({
          id,
          manga: null,
          chapters: [],
          candidates,
          notFound: candidates.length === 0,
          error: '',
        })
        return
      }

      let manga: MangaDexManga
      if (selectedMangaDexId) {
        manga = await mangaDexApi.getManga(selectedMangaDexId)
      } else {
        try {
          manga = await mangaDexApi.findManga(media.title, media.nativeTitle ?? undefined)
        } catch (requestError) {
          const noExactMatch = axios.isAxiosError(requestError)
            && requestError.response?.status === 404
          if (!noExactMatch) throw requestError
          const candidates = await mangaDexApi.searchManga(
            media.title,
            media.nativeTitle ?? undefined,
          )
          if (active) setMangaDexResult({
            id,
            manga: null,
            chapters: [],
            candidates,
            notFound: candidates.length === 0,
            error: '',
          })
          return
        }
      }
      const allChapters = await mangaDexApi.listChapters(manga.id, 'all')
      if (active) setMangaDexResult({
        id,
        manga,
        chapters: allChapters,
        candidates: [],
        notFound: false,
        error: '',
      })
    }
    loadMangaDex().catch((requestError: unknown) => {
      const noExactMatch = axios.isAxiosError(requestError) && requestError.response?.status === 404
      if (active) {
        setMangaDexResult({
          id,
          manga: null,
          chapters: [],
          candidates: [],
          notFound: noExactMatch,
          error: noExactMatch ? '' : getApiErrorMessage(requestError),
        })
      }
    })
    return () => { active = false }
  }, [id, manualMangaDexQuery, selectedMangaDexId, validId])

  if (!validId) {
    return <main className="reader-content"><ErrorMessage message="Mã manga AniList không hợp lệ." /></main>
  }
  if (loading) {
    return <main className="reader-content"><Loading label="Đang tải thông tin manga..." /></main>
  }
  const media = loadResult?.id === id ? loadResult.media : null
  const error = loadResult?.id === id ? loadResult.error : ''
  if (error || !media) {
    return (
      <main className="reader-content">
        <ErrorMessage
          message={error || 'Không tìm thấy manga trên AniList.'}
          onRetry={() => window.location.reload()}
        />
      </main>
    )
  }

  const currentMangaDex = mangaDexResult?.id === id ? mangaDexResult : null
  const allChapters = currentMangaDex?.chapters ?? []
  const readableChapters = allChapters.filter((chapter) => chapter.pages > 0)
  const availableLanguages = [...new Set(readableChapters.map((chapter) => chapter.language).filter(Boolean))]
  const requestedLanguage = searchParams.get('lang') ?? ''
  const preferredLanguage = ['vi', 'en', 'pt-br'].find((candidate) => availableLanguages.includes(candidate))
    ?? availableLanguages[0]
    ?? 'all'
  const selectedLanguage = requestedLanguage === 'all' || availableLanguages.includes(requestedLanguage)
    ? requestedLanguage
    : preferredLanguage
  const mangaSearchText = mangaSearchInput?.id === id
    ? mangaSearchInput.value
    : manualMangaDexQuery || media.title
  const chaptersAscending = selectedLanguage === 'all'
    ? readableChapters
    : readableChapters.filter((chapter) => chapter.language === selectedLanguage)
  const chaptersDescending = [...chaptersAscending].reverse()
  const firstChapter = chaptersAscending[0] ?? null
  const latestChapter = chaptersAscending[chaptersAscending.length - 1] ?? null
  const readerContext: MangaDexReaderContext | null = currentMangaDex?.manga
    ? {
        mediaId: id,
        mangaId: currentMangaDex.manga.id,
        mangaTitle: media.title,
        language: selectedLanguage,
      }
    : null
  const badgeLabel = statusLabels[media.status ?? ''] ?? 'Manga'
  const badgeTone = statusTones[media.status ?? ''] ?? 'is-ongoing'
  const genreLabel = media.genres
    .map((genre) => ANILIST_GENRE_LABELS[genre] ?? genre)
    .join(', ')

  const changeLanguage = (language: string) => {
    const next = new URLSearchParams(searchParams)
    next.set('lang', language)
    setSearchParams(next)
  }

  const selectMangaDex = (mangaId: string) => {
    const next = new URLSearchParams(searchParams)
    next.set('md', mangaId)
    next.delete('lang')
    next.delete('mdq')
    setSearchParams(next)
  }

  const searchOtherMangaDexMatches = () => {
    setMangaSearchInput(null)
    const next = new URLSearchParams(searchParams)
    next.set('md', 'search')
    next.delete('mdq')
    setSearchParams(next)
  }

  const submitMangaDexSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const query = mangaSearchText.trim()
    if (!query) return
    const next = new URLSearchParams(searchParams)
    next.set('md', 'search')
    next.set('mdq', query)
    setSearchParams(next)
  }

  const shareManga = async () => {
    setShareNotice('')
    setShareError('')
    try {
      if (navigator.share) {
        await navigator.share({ title: media.title, url: window.location.href })
        setShareNotice('Đã chia sẻ manga.')
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(window.location.href)
        setShareNotice('Đã sao chép liên kết manga.')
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
        <Link to="/anilist">AniList</Link>
        <span aria-hidden="true">›</span>
        <span>{media.title}</span>
      </nav>

      <div className="comic-detail-layout">
        <div className="comic-detail-main">
          <section className="comic-detail-hero waka-detail-hero anilist-detail-hero">
            <div className="detail-cover-wrap waka-detail-cover">
              <CoverImage className="detail-cover" src={media.coverUrl} title={media.title} />
              <span aria-hidden="true" className="book-border" />
              <span className={`comic-status-tag ${badgeTone}`}>{badgeLabel}</span>
              <span className="detail-cover-rating">★ {formatAniListScore(media.averageScore)}</span>
            </div>

            <div className="detail-copy waka-detail-copy">
              <h1>{media.title}</h1>
              {media.nativeTitle && media.nativeTitle !== media.title && (
                <p className="detail-subtitle">{media.nativeTitle}</p>
              )}
              <div className="waka-detail-rating-row">
                <strong>{formatAniListScore(media.averageScore)}</strong>
                <span aria-hidden="true" className="waka-stars">★★★★★</span>
                <span>· Điểm AniList</span>
              </div>

              <div className="waka-trend-pill">
                <span className="waka-trend-badge">{badgeLabel}</span>
                <span>{formatCount(media.popularity)} lượt theo dõi trên AniList</span>
              </div>

              <div className="detail-creator-stats waka-detail-meta-grid">
                <div>
                  <span>Tác giả</span>
                  <strong>{media.authors.join(', ') || 'Chưa có thông tin'}</strong>
                </div>
                <div>
                  <span>Thể loại</span>
                  <strong>{genreLabel || 'Đang cập nhật'}</strong>
                </div>
                <div>
                  <span>Số chương đọc được</span>
                  <strong>
                    {currentMangaDex?.manga
                      ? `${chaptersAscending.length} chương`
                      : currentMangaDex
                        ? 'Chưa chọn bản truyện'
                        : 'Đang tải...'}
                  </strong>
                </div>
                <div>
                  <span>Năm phát hành</span>
                  <strong>{media.releaseYear ?? 'Chưa cập nhật'}</strong>
                </div>
              </div>

              <div className="waka-detail-divider" />

              <div className="detail-actions waka-detail-actions">
                {latestChapter ? (
                  <MangaDexChapterLink
                    chapter={latestChapter}
                    className="button button-primary waka-read-cta"
                    readerContext={readerContext}
                  >
                    <span aria-hidden="true">📖</span> Đọc chương mới nhất
                  </MangaDexChapterLink>
                ) : (
                  <button className="button button-primary waka-read-cta" disabled type="button">
                    {!currentMangaDex
                      ? 'Đang tải chương...'
                      : currentMangaDex.manga
                        ? 'Chưa có trang ảnh để đọc'
                        : 'Chọn bản truyện để đọc'}
                  </button>
                )}
                {firstChapter && (
                  <MangaDexChapterLink
                    chapter={firstChapter}
                    className="button button-secondary"
                    readerContext={readerContext}
                  >
                    Đọc từ đầu
                  </MangaDexChapterLink>
                )}
                <button className="button button-secondary" onClick={() => void shareManga()} type="button">
                  Chia sẻ
                </button>
              </div>
              {shareError && <p className="form-error" role="alert">{shareError}</p>}
              {shareNotice && <p className="form-success" role="status">{shareNotice}</p>}

              <div className="waka-detail-synopsis">
                <p>{media.description || 'AniList chưa có phần mô tả cho manga này.'}</p>
              </div>
            </div>
          </section>

          <section className="chapter-list-section detail-panel">
            <div className="section-heading">
              <div>
                <h2>
                  Chương đọc trong ComicHub ({currentMangaDex?.manga ? chaptersAscending.length : '...'})
                  {selectedLanguage !== 'all' && ` · ${languageLabels[selectedLanguage] ?? selectedLanguage}`}
                </h2>
              </div>
              <span className="chapter-count">
                {currentMangaDex?.manga
                  ? `${chaptersAscending.length} chương`
                  : currentMangaDex
                    ? 'Chưa chọn bản truyện'
                    : 'Đang tải...'}
              </span>
              {currentMangaDex?.manga && (
                <button className="text-button" onClick={searchOtherMangaDexMatches} type="button">
                  Đổi bản truyện
                </button>
              )}
              {availableLanguages.length > 1 && (
                <label className="mangadex-language-picker">
                  <span className="sr-only">Ngôn ngữ chương</span>
                  <select onChange={(event) => changeLanguage(event.target.value)} value={selectedLanguage}>
                    <option value="all">Tất cả ngôn ngữ</option>
                    {availableLanguages.map((language) => (
                      <option key={language} value={language}>
                        {languageLabels[language] ?? language}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            {!currentMangaDex ? (
              <Loading label="Đang đối chiếu truyện trên MangaDex..." />
            ) : currentMangaDex.error ? (
              <ErrorMessage message={currentMangaDex.error} />
            ) : !currentMangaDex.manga ? (
              <div className="mangadex-empty-state">
                <p>
                  {currentMangaDex.candidates.length > 0
                    ? 'Chọn đúng bản truyện bên dưới. Chương có trang ảnh công khai sẽ mở ngay trong ComicHub.'
                    : 'Chưa tìm thấy kết quả phù hợp. Hãy thử tên tiếng Anh, tên gốc hoặc tên khác của manga.'}
                </p>
                <form className="mangadex-search-form" onSubmit={submitMangaDexSearch}>
                  <input
                    aria-label="Tên manga tìm trên MangaDex"
                    onChange={(event) => setMangaSearchInput({ id, value: event.target.value })}
                    placeholder="Nhập tên manga"
                    value={mangaSearchText}
                  />
                  <button className="button button-primary" type="submit">Tìm bản truyện</button>
                </form>
                {currentMangaDex.candidates.length > 0 && (
                  <div className="mangadex-match-list">
                    {currentMangaDex.candidates.map((candidate) => (
                      <article className="mangadex-match-card" key={candidate.id}>
                        <CoverImage
                          className="mangadex-match-cover"
                          src={candidate.coverUrl}
                          title={candidate.title}
                        />
                        <div className="mangadex-match-copy">
                          <strong>{candidate.title}</strong>
                          {candidate.nativeTitle !== candidate.title && (
                            <span>{candidate.nativeTitle}</span>
                          )}
                          <small>
                            {candidate.year ? `${candidate.year} · ` : ''}
                            {candidate.status || 'Trạng thái chưa rõ'}
                          </small>
                        </div>
                        <button
                          className="button button-secondary"
                          onClick={() => selectMangaDex(candidate.id)}
                          type="button"
                        >
                          Chọn để đọc ở đây
                        </button>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            ) : chaptersDescending.length === 0 ? (
              <p className="mangadex-empty-state">
                Đã tìm thấy manga, nhưng MangaDex hiện không cung cấp trang ảnh công khai cho chương nào để đọc trong ComicHub.
              </p>
            ) : (
              <div className="chapter-list">
                {chaptersDescending.map((chapter) => (
                  <MangaDexChapterLink
                    chapter={chapter}
                    className="chapter-row"
                    key={chapter.id}
                    readerContext={readerContext}
                  >
                    <span className="chapter-row-number">
                      {chapter.chapter ? `Chương ${chapter.chapter}` : 'Chương ngoài số'}
                    </span>
                    <span className="chapter-row-title">{chapter.title || 'Chưa có tên chương'}</span>
                    <span className="chapter-row-pages">
                      {chapter.pages} trang
                    </span>
                    <span className="chapter-row-date">{formatDate(chapter.publishAt)}</span>
                    <span className="waka-chapter-read-pill">ĐỌC NGAY</span>
                  </MangaDexChapterLink>
                ))}
              </div>
            )}
            <p className="mangadex-attribution">
              Thông tin truyện lấy từ AniList. Chương có trang ảnh công khai từ MangaDex được đọc trực tiếp trong ComicHub.
            </p>
          </section>
          <AniListSocialPanel
            coverUrl={media.coverUrl}
            mediaId={media.id}
            title={media.title}
          />
        </div>

        <aside className="comic-detail-sidebar">
          <section className="detail-side-card">
            <h2>Đọc miễn phí</h2>
            <p className="muted-copy">
              Chương có trang ảnh công khai sẽ mở ngay trong trình đọc ComicHub, không chuyển sang AniList. Không cần gói thành viên.
            </p>
          </section>

          <section className="detail-side-card">
            <h2>Thông số truyện</h2>
            <div className="detail-metric">
              <span>Điểm AniList</span>
              <strong>★ {formatAniListScore(media.averageScore)} / 5</strong>
            </div>
            <div className="detail-metric">
              <span>Lượt theo dõi</span>
              <strong>{formatCount(media.popularity)}</strong>
            </div>
            <div className="detail-metric">
              <span>Số chương đọc được</span>
              <strong>{currentMangaDex?.manga ? chaptersAscending.length : '...'}</strong>
            </div>
            <div className="detail-metric">
              <span>Cập nhật</span>
              <strong>{formatAniListRelativeTime(media.updatedAt)}</strong>
            </div>
          </section>

          <section className="detail-side-card">
            <h2>Nguồn dữ liệu</h2>
            <div className="detail-metric">
              <span>Thông tin truyện</span>
              {media.sourceUrl ? (
                <a href={media.sourceUrl} rel="noreferrer" target="_blank">AniList ↗</a>
              ) : <strong>AniList</strong>}
            </div>
            <div className="detail-metric">
              <span>Chương đọc</span>
              {currentMangaDex?.manga ? (
                <strong>MangaDex API · đọc trong ComicHub</strong>
              ) : <strong>{currentMangaDex?.notFound ? 'Chưa tìm thấy' : 'Đang kiểm tra...'}</strong>}
            </div>
            {currentMangaDex?.manga && (
              <>
                <div className="detail-metric">
                  <span>Trạng thái MangaDex</span>
                  <strong>{currentMangaDex.manga.status || 'Chưa cập nhật'}</strong>
                </div>
                {currentMangaDex.manga.scanlationGroups.length > 0 && (
                  <div className="detail-metric">
                    <span>Nhóm dịch</span>
                    <strong>{currentMangaDex.manga.scanlationGroups.join(', ')}</strong>
                  </div>
                )}
              </>
            )}
          </section>
        </aside>
      </div>
    </main>
  )
}
