import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { EmptyState } from '../../components/common/EmptyState'
import { ErrorMessage } from '../../components/common/ErrorMessage'
import { Loading } from '../../components/common/Loading'
import { ComicCard } from '../../components/reader/ComicCard'
import { MangaDexCard } from '../../components/reader/MangaDexCard'
import { categoryApi } from '../../services/api/categoryApi'
import { comicApi } from '../../services/api/comicApi'
import { mangaDexApi } from '../../services/api/mangaDexApi'
import { getApiErrorMessage } from '../../services/api/apiClient'
import type { Category, ComicPage, ComicSummary, PublicationStatus } from '../../types/comic'
import type { MangaDexManga } from '../../types/mangadex'
import {
  findLocalCategoryIdForAniListGenre,
  matchesMangaDexGenre,
  WAKA_GENRE_OPTIONS,
} from '../../utils/wakaCatalog'

const pageSize = 12

function SearchFilters({
  keyword,
  categoryId,
  aniListGenre,
  publicationStatus,
  categories,
  onGenreChange,
  onSearch,
  onFilter,
}: {
  keyword: string
  categoryId: string
  aniListGenre: string
  publicationStatus: string
  categories: Category[]
  onGenreChange: (value: string) => void
  onSearch: (keyword: string) => void
  onFilter: (key: 'publicationStatus', value: string) => void
}) {
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    onSearch(String(formData.get('keyword') ?? '').trim())
  }

  return (
    <form className="filter-panel" key={keyword} onSubmit={submit}>
      <label className="filter-search">
        <span>Từ khóa</span>
        <input
          defaultValue={keyword}
          maxLength={100}
          name="keyword"
          placeholder="Tên truyện hoặc tác giả..."
          type="search"
        />
      </label>
      <label>
        <span>Thể loại</span>
        <select
          onChange={(event) => onGenreChange(event.target.value)}
          value={aniListGenre ? `anilist:${aniListGenre}` : categoryId ? `local:${categoryId}` : ''}
        >
          <option value="">Tất cả thể loại</option>
          <optgroup label="ComicHub">
            {categories.map((category) => (
              <option key={category.id} value={`local:${category.id}`}>{category.name}</option>
            ))}
          </optgroup>
          <optgroup label="AniList">
            {WAKA_GENRE_OPTIONS.map((genre) => (
              <option key={genre.aniListGenre} value={`anilist:${genre.aniListGenre}`}>
                {genre.label}
              </option>
            ))}
          </optgroup>
        </select>
      </label>
      <label>
        <span>Trạng thái</span>
        <select
          onChange={(event) => onFilter('publicationStatus', event.target.value)}
          value={publicationStatus}
        >
          <option value="">Tất cả trạng thái</option>
          <option value="ONGOING">Đang tiến hành</option>
          <option value="COMPLETED">Đã hoàn thành</option>
          <option value="HIATUS">Tạm ngưng</option>
        </select>
      </label>
      <button className="button button-primary filter-submit">Tìm truyện</button>
    </form>
  )
}

export function SearchPage() {
  const location = useLocation()
  const isUpdatesPage = location.pathname === '/updates'
  const [searchParams, setSearchParams] = useSearchParams()
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const keyword = searchParams.get('keyword') ?? ''
  const categoryId = searchParams.get('categoryId') ?? ''
  const aniListGenre = searchParams.get('aniListGenre') ?? ''
  const publicationStatus = searchParams.get('publicationStatus') ?? ''
  const parsedPage = Number(searchParams.get('page') ?? 0)
  const page = Number.isSafeInteger(parsedPage) && parsedPage >= 0 ? parsedPage : 0
  const [categories, setCategories] = useState<Category[]>([])
  const [results, setResults] = useState<ComicPage<ComicSummary> | null>(null)
  const [mangaDexResults, setMangaDexResults] = useState<MangaDexManga[]>([])
  const [mangaDexPage, setMangaDexPage] = useState(1)
  const [mangaDexHasMoreState, setMangaDexHasMoreState] = useState(false)
  const [mangaDexLoadedKey, setMangaDexLoadedKey] = useState('')
  const [mangaDexLoadingMoreKey, setMangaDexLoadingMoreKey] = useState('')
  const [mangaDexError, setMangaDexError] = useState('')
  const [mangaDexLoadMoreError, setMangaDexLoadMoreError] = useState('')
  const [error, setError] = useState('')
  const [loadMoreError, setLoadMoreError] = useState('')
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [nextPage, setNextPage] = useState(page + 1)
  const [categoryError, setCategoryError] = useState('')
  const [retry, setRetry] = useState(0)
  const sentinel = useRef<HTMLDivElement>(null)
  const loadingMoreRef = useRef<string | null>(null)
  const parsedCategoryId = Number(categoryId)
  const validCategoryId = Number.isSafeInteger(parsedCategoryId) && parsedCategoryId > 0
    ? parsedCategoryId
    : undefined
  const mangaDexStatus = publicationStatus === 'ONGOING'
    || publicationStatus === 'COMPLETED'
    || publicationStatus === 'HIATUS'
    ? publicationStatus.toLowerCase()
    : undefined
  const mangaDexRequestKey = JSON.stringify({
    keyword,
    status: mangaDexStatus,
    retry,
    enabled: !isUpdatesPage,
  })
  const mangaDexLoaded = mangaDexLoadedKey === mangaDexRequestKey
  const mangaDexLoading = !isUpdatesPage && !mangaDexLoaded
  const mangaDexHasMore = mangaDexLoaded && mangaDexHasMoreState
  const mangaDexLoadingMore = mangaDexLoadingMoreKey === mangaDexRequestKey
  const visibleMangaDexResults = mangaDexLoaded ? mangaDexResults : []
  const mappedLocalCategoryId = aniListGenre
    ? findLocalCategoryIdForAniListGenre(aniListGenre, categories)
    : null
  const effectiveCategoryId = aniListGenre ? mappedLocalCategoryId ?? undefined : validCategoryId
  const showLocalResults = !aniListGenre || mappedLocalCategoryId !== null
  const requestKey = JSON.stringify({
    keyword,
    categoryId: effectiveCategoryId,
    publicationStatus,
    page,
    retry,
    enabled: showLocalResults,
  })
  const [loadedKey, setLoadedKey] = useState('')
  const loading = showLocalResults && loadedKey !== requestKey
  const requestKeyRef = useRef(requestKey)
  const mangaDexRequestKeyRef = useRef(mangaDexRequestKey)

  useEffect(() => {
    requestKeyRef.current = requestKey
  }, [requestKey])

  useEffect(() => {
    mangaDexRequestKeyRef.current = mangaDexRequestKey
  }, [mangaDexRequestKey])

  useEffect(() => {
    let active = true
    categoryApi.list()
      .then((items) => {
        if (active) setCategories(items)
      })
      .catch((requestError: unknown) => {
        if (active) setCategoryError(getApiErrorMessage(requestError))
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true
    if (!showLocalResults) {
      return () => { active = false }
    }
    const selectedStatus: PublicationStatus | undefined =
      publicationStatus === 'ONGOING'
        || publicationStatus === 'COMPLETED'
        || publicationStatus === 'HIATUS'
        ? publicationStatus
        : undefined
    comicApi.search({
      keyword: keyword || undefined,
      categoryId: effectiveCategoryId,
      publicationStatus: selectedStatus,
      page,
      size: pageSize,
    })
      .then((response) => {
        if (active) {
          setResults(response)
          setNextPage(response.page + 1)
          setHasMore(response.page + 1 < response.totalPages)
          setLoadMoreError('')
          setError('')
          setLoadedKey(requestKey)
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(getApiErrorMessage(requestError))
          setLoadedKey(requestKey)
        }
      })
    return () => {
      active = false
    }
  }, [keyword, effectiveCategoryId, publicationStatus, page, retry, requestKey, showLocalResults])

  useEffect(() => {
    let active = true
    if (isUpdatesPage) {
      return () => { active = false }
    }

    mangaDexApi.catalog({
      keyword: keyword || undefined,
      status: mangaDexStatus,
      sort: keyword ? 'relevance' : 'latestUploadedChapter',
      page: 0,
      size: pageSize,
    })
      .then((catalog) => {
        if (active) {
          setMangaDexResults(catalog.items)
          setMangaDexPage(catalog.currentPage + 1)
          setMangaDexHasMoreState(catalog.hasNextPage)
          setMangaDexError('')
          setMangaDexLoadMoreError('')
          setMangaDexLoadedKey(mangaDexRequestKey)
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          setMangaDexResults([])
          setMangaDexHasMoreState(false)
          setMangaDexError(getApiErrorMessage(requestError))
          setMangaDexLoadedKey(mangaDexRequestKey)
        }
      })
    return () => { active = false }
  }, [isUpdatesPage, keyword, mangaDexRequestKey, mangaDexStatus])

  const updateParams = (next: Record<string, string>) => {
    const updated = new URLSearchParams(searchParams)
    Object.entries(next).forEach(([key, value]) => {
      if (value) updated.set(key, value)
      else updated.delete(key)
    })
    updated.set('page', '0')
    setSearchParams(updated)
  }

  const updateGenreSelection = (value: string) => {
    if (value.startsWith('local:')) {
      updateParams({ categoryId: value.slice('local:'.length), aniListGenre: '' })
    } else if (value.startsWith('anilist:')) {
      updateParams({ categoryId: '', aniListGenre: value.slice('anilist:'.length) })
    } else {
      updateParams({ categoryId: '', aniListGenre: '' })
    }
  }

  const loadNextPage = useCallback(async () => {
    if (!showLocalResults || !hasMore || loadingMoreRef.current === requestKey) return
    loadingMoreRef.current = requestKey
    setLoadingMore(true)
    setLoadMoreError('')
    const selectedStatus: PublicationStatus | undefined =
      publicationStatus === 'ONGOING'
        || publicationStatus === 'COMPLETED'
        || publicationStatus === 'HIATUS'
        ? publicationStatus
        : undefined
    try {
      const response = await comicApi.search({
        keyword: keyword || undefined,
        categoryId: effectiveCategoryId,
        publicationStatus: selectedStatus,
        page: nextPage,
        size: pageSize,
      })
      if (requestKeyRef.current !== requestKey) return
      setResults((current) => {
        if (!current) return response
        const existingIds = new Set(current.content.map((comic) => comic.id))
        return {
          ...response,
          content: [...current.content, ...response.content.filter((comic) => !existingIds.has(comic.id))],
        }
      })
      setNextPage(response.page + 1)
      setHasMore(response.page + 1 < response.totalPages)
    } catch (requestError) {
      if (requestKeyRef.current !== requestKey) return
      setHasMore(false)
      setLoadMoreError(getApiErrorMessage(requestError))
    } finally {
      if (loadingMoreRef.current === requestKey) {
        loadingMoreRef.current = null
        setLoadingMore(false)
      }
    }
  }, [
    effectiveCategoryId,
    hasMore,
    keyword,
    nextPage,
    publicationStatus,
    requestKey,
    showLocalResults,
    setHasMore,
    setLoadMoreError,
    setLoadingMore,
    setNextPage,
    setResults,
  ])

  const loadMoreMangaDex = useCallback(async () => {
    if (isUpdatesPage || !mangaDexHasMore || mangaDexLoadingMore) return
    const requestKeyForPage = mangaDexRequestKey
    setMangaDexLoadingMoreKey(requestKeyForPage)
    setMangaDexLoadMoreError('')
    try {
      const catalog = await mangaDexApi.catalog({
        keyword: keyword || undefined,
        status: mangaDexStatus,
        sort: keyword ? 'relevance' : 'latestUploadedChapter',
        page: mangaDexPage,
        size: pageSize,
      })
      if (mangaDexRequestKeyRef.current !== requestKeyForPage) return
      setMangaDexResults((current) => {
        const existingIds = new Set(current.map((manga) => manga.id))
        return [...current, ...catalog.items.filter((manga) => !existingIds.has(manga.id))]
      })
      setMangaDexPage(catalog.currentPage + 1)
      setMangaDexHasMoreState(catalog.hasNextPage)
    } catch (requestError: unknown) {
      if (mangaDexRequestKeyRef.current === requestKeyForPage) {
        setMangaDexLoadMoreError(getApiErrorMessage(requestError))
      }
    } finally {
      if (mangaDexRequestKeyRef.current === requestKeyForPage) setMangaDexLoadingMoreKey('')
    }
  }, [
    isUpdatesPage,
    keyword,
    mangaDexHasMore,
    mangaDexLoadingMore,
    mangaDexPage,
    mangaDexRequestKey,
    mangaDexStatus,
  ])

  useEffect(() => {
    const element = sentinel.current
    if (!element || !hasMore || loadingMore || !('IntersectionObserver' in window)) return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) void loadNextPage()
    }, { rootMargin: '250px' })
    observer.observe(element)
    return () => observer.disconnect()
  }, [hasMore, loadNextPage, loadingMore])

  const selectedLocalCategory = categories.find((category) => category.id === validCategoryId)
  const matchingMangaDexResults = visibleMangaDexResults.filter((manga) => matchesMangaDexGenre(
    manga.genres,
    aniListGenre || null,
    selectedLocalCategory,
  ))

  return (
    <main className={`reader-content search-page ${isUpdatesPage ? 'updates-page' : ''}`}>
      <div className={`page-intro ${isUpdatesPage ? 'updates-intro' : ''}`}>
        <div>
          <span className="eyebrow">{isUpdatesPage ? '● CẬP NHẬT TRUYỆN' : 'KHO TRUYỆN COMICHUB'}</span>
          <h1>{isUpdatesPage ? 'Truyện mới cập nhật' : <>Tìm câu chuyện<br /><span>tiếp theo của bạn.</span></>}</h1>
          <p>{isUpdatesPage
            ? 'Theo dõi truyện công khai đã xuất bản trên ComicHub.'
            : 'Tìm truyện ComicHub hoặc khám phá manga có chapter khả dụng trên MangaDex.'}</p>
        </div>
        {isUpdatesPage && (
          <div className="updates-summary"><strong>{results?.totalElements ?? '—'}</strong><span>truyện ComicHub</span></div>
        )}
        {!isUpdatesPage && <div className="intro-decoration" aria-hidden="true"><span>✦</span><i /><b /></div>}
      </div>

      {isUpdatesPage && (
        <div className="updates-toolbar">
          <nav aria-label="Bộ lọc cập nhật" className="updates-tabs">
            <Link className={!publicationStatus ? 'is-selected' : ''} to="/updates">Tất cả</Link>
            <Link to="/reader/bookmarks">Truyện đã lưu</Link>
            <button disabled title="Backend chưa cung cấp bộ lọc chương mới">Mới ra chương</button>
            <button
              className={publicationStatus === 'COMPLETED' ? 'is-selected' : ''}
              onClick={() => updateParams({ publicationStatus: 'COMPLETED' })}
              type="button"
            >
              Hoàn thành
            </button>
          </nav>
          <div className="updates-view-toggle" aria-label="Kiểu hiển thị">
            <button aria-label="Hiển thị dạng lưới" className={viewMode === 'grid' ? 'is-selected' : ''} onClick={() => setViewMode('grid')} type="button">▦</button>
            <button aria-label="Hiển thị dạng danh sách" className={viewMode === 'list' ? 'is-selected' : ''} onClick={() => setViewMode('list')} type="button">☷</button>
          </div>
        </div>
      )}

      <SearchFilters
        aniListGenre={aniListGenre}
        categoryId={categoryId}
        categories={categories}
        keyword={keyword}
        onGenreChange={updateGenreSelection}
        onFilter={(key, value) => updateParams({ [key]: value })}
        onSearch={(value) => updateParams({ keyword: value })}
        publicationStatus={publicationStatus}
      />

      {categoryError && <p className="inline-notice" role="status">Không tải được danh sách thể loại: {categoryError}</p>}

      {showLocalResults && (
        <section className="reader-section search-results-section">
          <div className="section-heading">
            <div>
              <span className="eyebrow">
                {keyword ? `COMICHUB · KẾT QUẢ CHO “${keyword}”` : 'DANH SÁCH TRUYỆN COMICHUB'}
              </span>
              <h2>{loading ? 'Đang tìm kiếm...' : `${results?.totalElements ?? 0} truyện ComicHub`}</h2>
            </div>
            <Link className="section-link" to={isUpdatesPage ? '/' : '/updates'}>
              {isUpdatesPage ? 'Trang chủ' : 'Truyện mới cập nhật'} <span aria-hidden="true">→</span>
            </Link>
          </div>
          {loading ? (
            <Loading label="Đang tìm truyện trên ComicHub..." />
          ) : error ? (
            <ErrorMessage message={error} onRetry={() => setRetry((value) => value + 1)} />
          ) : !results?.content.length ? (
            <EmptyState
              actionLabel="Xóa bộ lọc"
              actionTo="/search"
              description="Hãy thử từ khóa khác hoặc bỏ bớt bộ lọc."
              title="Chưa tìm thấy truyện ComicHub phù hợp"
            />
          ) : (
            <>
              <div className={`comic-grid ${isUpdatesPage ? 'updates-grid' : ''} ${viewMode === 'list' ? 'is-list' : ''}`}>
                {results.content.map((comic) => <ComicCard comic={comic} key={comic.id} />)}
              </div>
              <div aria-hidden="true" ref={sentinel} />
              {loadMoreError ? (
                <p className="inline-notice" role="status">
                  {loadMoreError}{' '}
                  <button className="text-button" onClick={() => { setHasMore(true); setLoadMoreError('') }} type="button">Thử lại</button>
                </p>
              ) : loadingMore ? <Loading label="Đang tải thêm truyện..." /> : null}
              {hasMore && !loadingMore && (
                <button className="button button-secondary" onClick={() => void loadNextPage()} type="button">
                  Tải thêm truyện ComicHub
                </button>
              )}
            </>
          )}
        </section>
      )}

      {!isUpdatesPage && (
        <section className="reader-section search-results-section">
          <div className="section-heading">
            <div>
              <span className="eyebrow">
                {aniListGenre
                  ? `MANGADEX · ${WAKA_GENRE_OPTIONS.find((genre) => genre.aniListGenre === aniListGenre)?.label ?? aniListGenre}`
                  : categoryId
                    ? `MANGADEX · ${selectedLocalCategory?.name ?? 'THEO THỂ LOẠI'}`
                    : 'MANGADEX · CHAPTER KHẢ DỤNG'}
              </span>
              <h2>
                {mangaDexLoading
                  ? 'Đang tìm manga...'
                  : `${matchingMangaDexResults.length} manga có chương`}
              </h2>
            </div>
            <a className="section-link" href="https://mangadex.org/" rel="noreferrer" target="_blank">
              Nguồn MangaDex <span aria-hidden="true">↗</span>
            </a>
          </div>
          <p className="field-hint">
            Manga có chương khả dụng từ MangaDex được lọc cùng từ khóa, thể loại và trạng thái bạn đã chọn.
          </p>
          {mangaDexLoading ? (
            <Loading label="Đang tải manga theo bộ lọc..." />
          ) : mangaDexError ? (
            <ErrorMessage message={mangaDexError} onRetry={() => setRetry((value) => value + 1)} />
          ) : matchingMangaDexResults.length === 0 ? (
            <>
              <p className="mangadex-empty-state">
                Không có manga MangaDex phù hợp trong trang dữ liệu đã tải.
                {mangaDexHasMore && (
                  <>
                    {' '}
                    <button className="text-button" onClick={() => void loadMoreMangaDex()} type="button">
                      Tải thêm để tìm
                    </button>
                  </>
                )}
              </p>
              {mangaDexLoadMoreError && (
                <p className="form-error" role="alert">
                  {mangaDexLoadMoreError}{' '}
                  <button className="text-button" onClick={() => void loadMoreMangaDex()} type="button">
                    Thử lại
                  </button>
                </p>
              )}
            </>
          ) : (
            <>
              <div className="comic-grid anilist-grid">
                {matchingMangaDexResults.map((manga) => (
                  <MangaDexCard className="anilist-card" key={`search-mangadex-${manga.id}`} manga={manga} />
                ))}
              </div>
              {mangaDexLoadMoreError && (
                <p className="inline-notice" role="status">
                  {mangaDexLoadMoreError}{' '}
                  <button className="text-button" onClick={() => void loadMoreMangaDex()} type="button">
                    Thử lại
                  </button>
                </p>
              )}
              {mangaDexHasMore && (
                <button
                  className="button button-secondary"
                  disabled={mangaDexLoadingMore}
                  onClick={() => void loadMoreMangaDex()}
                  type="button"
                >
                  {mangaDexLoadingMore ? 'Đang tải...' : 'Tải thêm manga có chương'}
                </button>
              )}
            </>
          )}
        </section>
      )}
    </main>
  )
}
