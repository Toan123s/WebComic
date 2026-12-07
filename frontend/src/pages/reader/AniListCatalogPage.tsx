import { useEffect, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { EmptyState } from '../../components/common/EmptyState'
import { ErrorMessage } from '../../components/common/ErrorMessage'
import { Loading } from '../../components/common/Loading'
import { AniListCard } from '../../components/reader/AniListCard'
import { aniListApi } from '../../services/api/aniListApi'
import { getApiErrorMessage } from '../../services/api/apiClient'
import type { AniListSearchResponse, AniListSort } from '../../types/anilist'
import {
  ANILIST_GENRE_LABELS,
  WAKA_GENRE_OPTIONS,
  WAKA_RANKING_TABS,
} from '../../utils/wakaCatalog'

export function AniListCatalogPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const search = searchParams.get('search')?.trim() ?? ''
  const genre = searchParams.get('genre')?.trim() ?? ''
  const status = searchParams.get('status')?.trim() ?? ''
  const sortParam = searchParams.get('sort')?.trim() ?? ''
  const activeSort: AniListSort = WAKA_RANKING_TABS.some((t) => t.sort === sortParam)
    ? (sortParam as AniListSort)
    : (search ? 'SEARCH_MATCH' : 'TRENDING_DESC')
  const pageValue = Number(searchParams.get('page') ?? 1)
  const page = Number.isSafeInteger(pageValue) && pageValue > 0 ? pageValue : 1

  const [result, setResult] = useState<AniListSearchResponse | null>(null)
  const [loadedKey, setLoadedKey] = useState('')
  const [loadError, setLoadError] = useState<{ key: string; message: string } | null>(null)
  const [retry, setRetry] = useState(0)
  const requestKey = JSON.stringify({ search, genre, status, activeSort, page, retry })
  const loading = loadedKey !== requestKey
  const error = loadError?.key === requestKey ? loadError.message : ''

  useEffect(() => {
    let active = true
    aniListApi.query({
      search: search || undefined,
      genre: genre || undefined,
      status: status || undefined,
      sort: activeSort,
      page,
      perPage: 24,
    })
      .then((response) => {
        if (active) {
          setResult(response)
          setLoadError(null)
          setLoadedKey(requestKey)
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          setResult(null)
          setLoadError({ key: requestKey, message: getApiErrorMessage(requestError) })
          setLoadedKey(requestKey)
        }
      })
    return () => { active = false }
  }, [activeSort, genre, page, requestKey, search, status])

  const updateParams = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams)
    Object.entries(updates).forEach(([key, value]) => {
      if (value) next.set(key, value)
      else next.delete(key)
    })
    next.delete('page')
    setSearchParams(next)
  }

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const normalized = String(formData.get('search') ?? '').trim()
    updateParams({
      search: normalized || null,
      sort: normalized ? 'SEARCH_MATCH' : (sortParam || null),
    })
  }

  const changePage = (nextPage: number) => {
    const next = new URLSearchParams(searchParams)
    if (nextPage > 1) next.set('page', String(nextPage))
    else next.delete('page')
    setSearchParams(next)
  }

  const activeGenreLabel = genre ? (ANILIST_GENRE_LABELS[genre] ?? genre) : ''

  return (
    <main className="reader-content anilist-page">
      <section className="page-intro">
        <div>
          <span className="eyebrow">KHO TRUYỆN &amp; XẾP HẠNG ANILIST</span>
          <h1>Khám phá manga</h1>
          <p>Lọc theo thể loại, xếp hạng thịnh hành và mở chi tiết để đọc chương từ MangaDex ngay trên ComicHub.</p>
        </div>
      </section>

      <form className="anilist-search-form waka-catalog-filters" key={`${search}-${status}`} onSubmit={submitSearch}>
        <label>
          <span>Từ khóa</span>
          <input
            autoComplete="off"
            defaultValue={search}
            maxLength={100}
            name="search"
            placeholder="Nhập tên manga..."
            type="search"
          />
        </label>
        <label>
          <span>Trạng thái</span>
          <select
            onChange={(event) => updateParams({ status: event.target.value || null })}
            value={status}
          >
            <option value="">Tất cả trạng thái</option>
            <option value="RELEASING">Đang phát hành</option>
            <option value="FINISHED">Đã hoàn thành</option>
            <option value="HIATUS">Tạm ngưng</option>
          </select>
        </label>
        <button className="button button-primary" type="submit">Tìm manga</button>
      </form>

      <div aria-label="Phân loại thể loại" className="category-pills home-category-pills" role="group">
        <button
          aria-pressed={!genre}
          className={`category-pill ${!genre ? 'is-selected' : ''}`}
          onClick={() => updateParams({ genre: null })}
          type="button"
        >
          Tất cả thể loại
        </button>
        {WAKA_GENRE_OPTIONS.map((option) => (
          <button
            aria-pressed={genre === option.aniListGenre}
            className={`category-pill ${genre === option.aniListGenre ? 'is-selected' : ''}`}
            key={option.aniListGenre}
            onClick={() => updateParams({ genre: option.aniListGenre })}
            type="button"
          >
            {option.label}
          </button>
        ))}
      </div>

      <section className="reader-section anilist-results">
        <div className="section-heading waka-ranking-heading">
          <div>
            <span className="eyebrow">
              {search
                ? `KẾT QUẢ CHO “${search}”`
                : activeGenreLabel
                  ? `THỂ LOẠI: ${activeGenreLabel.toUpperCase()}`
                  : 'BẢNG XẾP HẠNG ANILIST'}
            </span>
            <h2>{loading ? 'Đang tải...' : `${result?.items.length ?? 0} manga trên trang này`}</h2>
          </div>
          <div className="waka-ranking-header-right">
            <div aria-label="Sắp xếp" className="waka-ranking-tabs" role="tablist">
              {WAKA_RANKING_TABS.map((tab) => (
                <button
                  aria-selected={activeSort === tab.sort}
                  className={`waka-ranking-tab ${activeSort === tab.sort ? 'is-active' : ''}`}
                  key={tab.sort}
                  onClick={() => updateParams({ sort: tab.sort })}
                  role="tab"
                  type="button"
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <a href="https://anilist.co/" rel="noreferrer" target="_blank">Nguồn: AniList ↗</a>
          </div>
        </div>

        {loading ? (
          <Loading label="Đang tải dữ liệu từ AniList..." />
        ) : error ? (
          <ErrorMessage message={error} onRetry={() => setRetry((value) => value + 1)} />
        ) : !result?.items.length ? (
          <EmptyState
            actionLabel="Xóa bộ lọc"
            actionTo="/anilist"
            description="Hãy thử một từ khóa hoặc thể loại khác."
            title="Không tìm thấy manga"
          />
        ) : (
          <>
            <div className="comic-grid anilist-grid">
              {result.items.map((media) => <AniListCard key={media.id} media={media} />)}
            </div>
            <div className="anilist-pagination">
              <button
                className="button button-secondary"
                disabled={page <= 1 || loading}
                onClick={() => changePage(page - 1)}
                type="button"
              >
                ← Trang trước
              </button>
              <span>Trang {result.currentPage}</span>
              <button
                className="button button-secondary"
                disabled={!result.hasNextPage || loading}
                onClick={() => changePage(page + 1)}
                type="button"
              >
                Trang tiếp →
              </button>
            </div>
          </>
        )}
      </section>
    </main>
  )
}
