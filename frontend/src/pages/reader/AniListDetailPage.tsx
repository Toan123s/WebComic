import { useEffect, useState, type ReactNode } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ErrorMessage } from '../../components/common/ErrorMessage'
import { Loading } from '../../components/common/Loading'
import { AniListSocialPanel } from '../../components/reader/AniListSocialPanel'
import { CoverImage } from '../../components/reader/CoverImage'
import { aniListApi } from '../../services/api/aniListApi'
import { chapterApi } from '../../services/api/chapterApi'
import { comicApi } from '../../services/api/comicApi'
import { mangaDexApi } from '../../services/api/mangaDexApi'
import { getApiErrorMessage } from '../../services/api/apiClient'
import type { AniListMedia } from '../../types/anilist'
import type { Chapter } from '../../types/chapter'
import type { ComicSummary } from '../../types/comic'
import type { MangaDexChapter, MangaDexManga, MangaDexReaderContext } from '../../types/mangadex'
import { formatCount, formatDate } from '../../utils/media'
import {
  ANILIST_GENRE_LABELS,
  formatAniListRelativeTime,
  formatAniListScore,
} from '../../utils/wakaCatalog'
import {
  findAniListMangaMatches,
  findUniqueLocalComicMatch,
} from '../../utils/aniListChapterMatching'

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

type ChapterSourceResult =
  | { id: number; source: 'comichub'; comic: ComicSummary; chapters: Chapter[] }
  | { id: number; source: 'mangadex'; manga: MangaDexManga; chapters: MangaDexChapter[] }
  | { id: number; source: 'not-found' }
  | { id: number; source: 'error'; message: string }

type AniListChapterEntry = {
  id: string
  source: 'comichub' | 'mangadex'
  number: string
  title: string
  pages: number
  publishedAt: string | null
  externalUrl: string | null
  language?: string
  mangaDexChapter?: MangaDexChapter
}

async function findLocalComic(media: AniListMedia): Promise<ComicSummary | null> {
  const titles = [...new Set(
    [media.title, media.nativeTitle, ...(media.synonyms ?? [])]
      .filter((title): title is string => Boolean(title?.trim()))
      .map((title) => title.trim()),
  )].slice(0, 5)
  const results = await Promise.all(titles.map((keyword) => comicApi.search({
    keyword,
    page: 0,
    size: 20,
  })))
  return findUniqueLocalComicMatch(media, results.flatMap((result) => result.content))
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
  if (chapter.pages > 0) {
    return (
      <Link className={className} state={readerContext ?? undefined} to={`/mangadex/read/${chapter.id}`}>
        {children}
      </Link>
    )
  }
  if (chapter.externalUrl) {
    return <a className={className} href={chapter.externalUrl} rel="noreferrer" target="_blank">{children}</a>
  }
  return <div className={`${className} is-unavailable`}>{children}</div>
}

function AniListChapterLink({
  chapter,
  className,
  children,
  readerContext,
}: {
  chapter: AniListChapterEntry
  className: string
  children: ReactNode
  readerContext: MangaDexReaderContext | null
}) {
  if (chapter.source === 'comichub') {
    return <Link className={className} to={`/read/${chapter.id}`}>{children}</Link>
  }
  if (chapter.mangaDexChapter) {
    return (
      <MangaDexChapterLink
        chapter={chapter.mangaDexChapter}
        className={className}
        readerContext={readerContext}
      >
        {children}
      </MangaDexChapterLink>
    )
  }
  return <div className={`${className} is-unavailable`}>{children}</div>
}

export function AniListDetailPage() {
  const { mediaId: rawId } = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const id = Number(rawId)
  const validId = Number.isSafeInteger(id) && id > 0
  const [loadResult, setLoadResult] = useState<{
    id: number
    media: AniListMedia | null
    error: string
  } | null>(null)
  const [shareNotice, setShareNotice] = useState('')
  const [shareError, setShareError] = useState('')
  const [chapterSourceResult, setChapterSourceResult] = useState<ChapterSourceResult | null>(null)
  const loading = validId && loadResult?.id !== id
  const media = loadResult?.id === id ? loadResult.media : null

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
    if (!validId || !media) return () => { active = false }
    const loadChapters = async () => {
      const localComic = await findLocalComic(media)
      if (localComic) {
        const chapters = (await chapterApi.listByComic(localComic.id))
          .filter((chapter) => chapter.status === 'PUBLISHED')
          .sort((left, right) => left.chapterNumber - right.chapterNumber)
        if (chapters.length > 0) {
          if (active) setChapterSourceResult({
            id,
            source: 'comichub',
            comic: localComic,
            chapters,
          })
          return
        }
      }

      const candidates = await mangaDexApi.searchManga(
        media.title,
        media.nativeTitle ?? undefined,
        media.synonyms,
      )
      const mangaMatches = findAniListMangaMatches(media, candidates)
      if (mangaMatches.length === 0) {
        if (active) setChapterSourceResult({
          id,
          source: 'not-found',
        })
        return
      }

      let firstMatch: { manga: MangaDexManga; chapters: MangaDexChapter[] } | null = null
      let chapterLoadFailed = false
      let chapterLoadError: unknown
      for (const manga of mangaMatches.slice(0, 8)) {
        try {
          if (!firstMatch) firstMatch = { manga, chapters: [] }
          if (manga.aniListId !== media.id) {
            const latestChapters = await mangaDexApi.listLatestChapters(manga.id, 'all', 1)
            if (!latestChapters.some((chapter) => chapter.pages > 0 || chapter.externalUrl)) continue
          }

          const chapters = await mangaDexApi.listChapters(manga.id, 'all')
          if (chapters.some((chapter) => chapter.pages > 0 || chapter.externalUrl)) {
            if (active) setChapterSourceResult({
              id,
              source: 'mangadex',
              manga,
              chapters,
            })
            return
          }
          if (chapters.length > 0) firstMatch = { manga, chapters }
        } catch (requestError: unknown) {
          if (!chapterLoadFailed) chapterLoadError = requestError
          chapterLoadFailed = true
        }
      }

      if (chapterLoadFailed) throw chapterLoadError
      if (!firstMatch) {
        if (active) setChapterSourceResult({ id, source: 'not-found' })
        return
      }
      if (active) setChapterSourceResult({
        id,
        source: 'mangadex',
        manga: firstMatch.manga,
        chapters: firstMatch.chapters,
      })
    }
    loadChapters().catch((requestError: unknown) => {
      if (active) {
        setChapterSourceResult({
          id,
          source: 'error',
          message: getApiErrorMessage(requestError),
        })
      }
    })
    return () => { active = false }
  }, [id, media, validId])

  if (!validId) {
    return <main className="reader-content"><ErrorMessage message="Mã manga AniList không hợp lệ." /></main>
  }
  if (loading) {
    return <main className="reader-content"><Loading label="Đang tải thông tin manga..." /></main>
  }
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

  const currentSource = chapterSourceResult?.id === id ? chapterSourceResult : null
  const chaptersLoaded = currentSource?.source === 'comichub' || currentSource?.source === 'mangadex'
  const sourceNotFound = currentSource?.source === 'not-found'
  const mangaDexManga = currentSource?.source === 'mangadex' ? currentSource.manga : null
  const availableLanguages = currentSource?.source === 'mangadex'
    ? [...new Set(currentSource.chapters.map((chapter) => chapter.language).filter(Boolean))]
    : []
  const requestedLanguage = searchParams.get('lang') ?? ''
  const preferredLanguage = ['vi', 'en', 'pt-br'].find((candidate) => availableLanguages.includes(candidate))
    ?? availableLanguages[0]
    ?? 'all'
  const selectedLanguage = currentSource?.source === 'comichub'
    ? 'all'
    : requestedLanguage === 'all' || availableLanguages.includes(requestedLanguage)
      ? requestedLanguage
      : preferredLanguage
  const allChapterEntries: AniListChapterEntry[] = currentSource?.source === 'comichub'
    ? currentSource.chapters.map((chapter) => ({
        id: String(chapter.id),
        source: 'comichub',
        number: `Chương ${chapter.chapterNumber}`,
        title: chapter.title || `Chương ${chapter.chapterNumber}`,
        pages: chapter.pageCount,
        publishedAt: chapter.publishedAt,
        externalUrl: null,
      }))
    : currentSource?.source === 'mangadex'
      ? currentSource.chapters.map((chapter) => ({
          id: chapter.id,
          source: 'mangadex',
          number: chapter.chapter ? `Chương ${chapter.chapter}` : 'Chương ngoài số',
          title: chapter.title || 'Chưa có tên chương',
          pages: chapter.pages,
          publishedAt: chapter.publishAt,
          externalUrl: chapter.externalUrl,
          language: chapter.language,
          mangaDexChapter: chapter,
        }))
      : []
  const chaptersAscending = selectedLanguage === 'all'
    ? allChapterEntries
    : allChapterEntries.filter((chapter) => chapter.language === selectedLanguage)
  const chaptersDescending = [...chaptersAscending].reverse()
  const readableChapters = chaptersAscending.filter((chapter) => chapter.pages > 0 || chapter.externalUrl)
  const firstChapter = readableChapters[0] ?? null
  const latestChapter = readableChapters[readableChapters.length - 1] ?? null
  const readerContext: MangaDexReaderContext | null = mangaDexManga
    ? {
        mediaId: id,
        mangaId: mangaDexManga.id,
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
        <Link to="/search">Tìm truyện</Link>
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
                    {chaptersLoaded
                      ? `${chaptersAscending.length} chương`
                      : sourceNotFound
                        ? 'Chưa có dữ liệu chương'
                        : currentSource?.source === 'error'
                          ? 'Không tải được'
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
                  <AniListChapterLink
                    chapter={latestChapter}
                    className="button button-primary waka-read-cta"
                    readerContext={readerContext}
                  >
                    <span aria-hidden="true">📖</span> Đọc chương mới nhất
                  </AniListChapterLink>
                ) : (
                  <button className="button button-primary waka-read-cta" disabled type="button">
                    {currentSource?.source === 'error'
                      ? 'Không tải được chương'
                      : sourceNotFound
                        ? 'Chưa có chương từ nguồn đọc'
                        : 'Đang tải chương...'}
                  </button>
                )}
                {firstChapter && (
                  <AniListChapterLink
                    chapter={firstChapter}
                    className="button button-secondary"
                    readerContext={readerContext}
                  >
                    Đọc từ đầu
                  </AniListChapterLink>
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
                  Danh sách chương ({chaptersLoaded ? chaptersAscending.length : '...'})
                  {selectedLanguage !== 'all' && ` · ${languageLabels[selectedLanguage] ?? selectedLanguage}`}
                </h2>
              </div>
              <span className="chapter-count">
                {chaptersLoaded
                  ? `${chaptersAscending.length} chương`
                  : sourceNotFound
                    ? 'Chưa có dữ liệu'
                    : currentSource?.source === 'error'
                      ? 'Lỗi tải dữ liệu'
                      : 'Đang tải...'}
              </span>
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
            {!currentSource ? (
              <Loading label="Đang dò chương trong ComicHub và MangaDex..." />
            ) : currentSource.source === 'error' ? (
              <ErrorMessage message={currentSource.message} />
            ) : currentSource.source === 'not-found' ? (
              <div className="mangadex-empty-state">
                <p>
                  AniList không cung cấp danh sách chương. ComicHub đã dò tên chính, tên gốc và bí danh
                  trong truyện local lẫn MangaDex, bao gồm cả liên kết AniList trên MangaDex, nhưng chưa tìm thấy bản khớp có chương.
                </p>
              </div>
            ) : chaptersDescending.length === 0 ? (
              <p className="mangadex-empty-state">
                {currentSource.source === 'comichub'
                  ? 'Đã tìm thấy truyện trong ComicHub nhưng chưa có chương nào được xuất bản.'
                  : 'Đã tìm thấy bản truyện trên MangaDex nhưng nguồn chưa cung cấp chương nào.'}
              </p>
            ) : (
              <div className="chapter-list">
                {chaptersDescending.map((chapter) => (
                  <AniListChapterLink
                    chapter={chapter}
                    className="chapter-row"
                    key={chapter.id}
                    readerContext={readerContext}
                  >
                    <span className="chapter-row-number">{chapter.number}</span>
                    <span className="chapter-row-title">{chapter.title}</span>
                    <span className="chapter-row-pages">
                      {chapter.pages > 0
                        ? `${chapter.pages} trang`
                        : chapter.externalUrl
                          ? 'Nguồn ngoài'
                          : 'Chưa có ảnh'}
                    </span>
                    <span className="chapter-row-date">{formatDate(chapter.publishedAt)}</span>
                    <span className="waka-chapter-read-pill">
                      {chapter.pages > 0
                        ? 'ĐỌC NGAY'
                        : chapter.externalUrl
                          ? 'MỞ NGUỒN ↗'
                          : 'CHƯA CÓ TRANG'}
                    </span>
                  </AniListChapterLink>
                ))}
              </div>
            )}
            {chaptersLoaded && (
              <p className="mangadex-attribution">
                {currentSource.source === 'comichub'
                  ? `Danh sách chương do ComicHub cung cấp từ truyện “${currentSource.comic.title}”.`
                  : 'Danh sách chương do MangaDex cung cấp. Chương có ảnh sẽ mở trong ComicHub; chương chỉ có liên kết ngoài được ghi rõ tại từng dòng.'}
              </p>
            )}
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
              <strong>{chaptersLoaded ? chaptersAscending.length : '...'}</strong>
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
              <strong>
                {currentSource?.source === 'comichub'
                  ? `ComicHub · ${currentSource.comic.title}`
                  : currentSource?.source === 'mangadex'
                    ? 'MangaDex API · đọc trong ComicHub'
                    : sourceNotFound
                      ? 'Chưa tìm thấy nguồn chương'
                      : currentSource?.source === 'error'
                        ? 'Lỗi tải dữ liệu'
                        : 'Đang kiểm tra...'}
              </strong>
            </div>
            {mangaDexManga && (
              <>
                <div className="detail-metric">
                  <span>Trạng thái MangaDex</span>
                  <strong>{mangaDexManga.status || 'Chưa cập nhật'}</strong>
                </div>
                {mangaDexManga.scanlationGroups.length > 0 && (
                  <div className="detail-metric">
                    <span>Nhóm dịch</span>
                    <strong>{mangaDexManga.scanlationGroups.join(', ')}</strong>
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
