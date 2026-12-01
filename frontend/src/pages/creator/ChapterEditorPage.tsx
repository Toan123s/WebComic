import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ErrorMessage } from '../../components/common/ErrorMessage'
import { Loading } from '../../components/common/Loading'
import { getApiErrorMessage } from '../../services/api/apiClient'
import { chapterApi } from '../../services/api/chapterApi'
import { creatorApi, type ChapterWriteRequest } from '../../services/api/creatorApi'
import type { Chapter } from '../../types/chapter'
import type { ComicSummary } from '../../types/comic'
import { CreatorEmptyState, CreatorNotice, CreatorPage, CreatorPanel } from './CreatorComponents'
import './CreatorStudio.css'

export function ChapterEditorPage() {
  const { comicId: rawComicId, chapterId: rawChapterId } = useParams()
  const [searchParams] = useSearchParams()
  const queryComicId = searchParams.get('comicId')
  const routeComicId = rawComicId
    ? Number(rawComicId)
    : queryComicId ? Number(queryComicId) : null
  const [selectedComicId, setSelectedComicId] = useState('')
  const comicId = routeComicId ?? (selectedComicId ? Number(selectedComicId) : null)
  const chapterId = rawChapterId ? Number(rawChapterId) : null
  const isEditing = chapterId !== null
  const hasValidIds = (comicId === null || (Number.isSafeInteger(comicId) && comicId > 0))
    && (chapterId === null || (Number.isSafeInteger(chapterId) && chapterId > 0))
  const navigate = useNavigate()
  const [ownedComics, setOwnedComics] = useState<ComicSummary[]>([])
  const [loadingComics, setLoadingComics] = useState(!isEditing && routeComicId === null)
  const [chapter, setChapter] = useState<Chapter | null>(null)
  const [number, setNumber] = useState('')
  const [title, setTitle] = useState('')
  const [loading, setLoading] = useState(isEditing)
  const [saving, setSaving] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (chapterId !== null || routeComicId !== null) return
    let active = true
    creatorApi.listMyComics()
      .then((items) => {
        if (active) setOwnedComics(items)
      })
      .catch((requestError: unknown) => {
        if (active) setError(getApiErrorMessage(requestError))
      })
      .finally(() => {
        if (active) setLoadingComics(false)
      })
    return () => { active = false }
  }, [chapterId, routeComicId])

  useEffect(() => {
    if (!hasValidIds || chapterId === null) return

    let active = true
    chapterApi.getById(chapterId)
      .then((item) => {
        if (!active) return
        setChapter(item)
        setNumber(String(item.chapterNumber))
        setTitle(item.title ?? '')
      })
      .catch((requestError: unknown) => {
        if (active) setError(getApiErrorMessage(requestError))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [chapterId, comicId, hasValidIds])

  const saveChapter = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (chapter && !['DRAFT', 'REJECTED'].includes(chapter.status)) return
    if (comicId === null && chapterId === null) {
      setError('Cần chọn một truyện trước khi tạo chương.')
      return
    }
    const parsedNumber = Number(number)
    if (!Number.isFinite(parsedNumber) || parsedNumber <= 0 || !Number.isInteger(parsedNumber * 10)) {
      setError('Số chương phải lớn hơn 0 và tối đa có một chữ số thập phân.')
      return
    }
    const request: ChapterWriteRequest = {
      chapterNumber: parsedNumber,
      title: title.trim(),
    }
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const saved = chapterId === null
        ? await creatorApi.createChapter(comicId!, request)
        : await creatorApi.updateChapter(chapterId, request)
      setChapter(saved)
      navigate(`/studio/chapters/${saved.id}/pages`)
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  const submitForReview = async () => {
    if (!chapter || chapter.pageCount < 1) return
    setSubmitting(true)
    setError('')
    setNotice('')
    try {
      const updated = await creatorApi.submitChapter(chapter.id)
      setChapter(updated)
      setNotice('Chương đã được gửi để kiểm duyệt.')
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setSubmitting(false)
    }
  }

  if (!hasValidIds) {
    return (
      <CreatorPage eyebrow="Creator Studio" title="Chỉnh sửa chương">
        <ErrorMessage message="Đường dẫn chương không hợp lệ." />
      </CreatorPage>
    )
  }

  return (
    <CreatorPage
      actions={comicId && (
        <Link className="creator-button" to={`/studio/comics/${comicId}/edit`}>Quay lại truyện</Link>
      )}
      description="Lưu thông tin chương trước, sau đó thêm các trang ảnh theo thứ tự."
      eyebrow="Creator Studio"
      title={isEditing ? 'Chỉnh sửa chương' : 'Tạo chương mới'}
    >
      {loading ? (
        <Loading label="Đang tải chương..." />
      ) : error && !chapter && isEditing ? (
        <ErrorMessage message={error} />
      ) : (
        <CreatorPanel heading="Thông tin chương">
          {error && <CreatorNotice tone="error">{error}</CreatorNotice>}
          {notice && <CreatorNotice tone="success">{notice}</CreatorNotice>}
          {chapter && (
            <CreatorNotice>
              Trạng thái hiện tại: {chapter.status}. Số trang đã lưu: {chapter.pageCount}.
            </CreatorNotice>
          )}
          {!isEditing && routeComicId === null && (
            <label className="creator-field">
              <span>Truyện</span>
              <select
                disabled={loadingComics || ownedComics.length === 0}
                onChange={(event) => setSelectedComicId(event.target.value)}
                required
                value={comicId ?? ''}
              >
                <option value="">
                  {loadingComics ? 'Đang tải truyện...' : 'Chọn truyện'}
                </option>
                {ownedComics.map((comic) => (
                  <option key={comic.id} value={comic.id}>{comic.title}</option>
                ))}
              </select>
            </label>
          )}
          {error && !chapter && !isEditing && <CreatorNotice tone="error">{error}</CreatorNotice>}
          {!isEditing && !loadingComics && !error && routeComicId === null && ownedComics.length === 0 ? (
            <CreatorEmptyState
              actionLabel="Tạo truyện"
              actionTo="/studio/comics/new"
              description="Tạo một truyện trước khi thêm chương."
              title="Chưa có truyện để chọn"
            />
          ) : chapter && !['DRAFT', 'REJECTED'].includes(chapter.status) ? (
            <>
              <CreatorNotice>
                Chỉ chương ở trạng thái nháp hoặc bị từ chối có thể được chỉnh sửa tại đây.
              </CreatorNotice>
              {chapter.status === 'PUBLISHED' && (
                <Link
                  className="creator-button"
                  to={`/studio/chapters/${chapter.id}/revisions`}
                >
                  Quản lý bản sửa đã xuất bản
                </Link>
              )}
            </>
          ) : (
            <form className="creator-form" onSubmit={(event) => void saveChapter(event)}>
              <div className="creator-form__grid">
                <label className="creator-field">
                  <span>Số chương</span>
                  <input
                    inputMode="decimal"
                    max="99999.9"
                    min="0.1"
                    onChange={(event) => setNumber(event.target.value)}
                    required
                    step="0.1"
                    type="number"
                    value={number}
                  />
                </label>
                <label className="creator-field">
                  <span>Tiêu đề (không bắt buộc)</span>
                  <input
                    maxLength={200}
                    onChange={(event) => setTitle(event.target.value)}
                    value={title}
                  />
                </label>
              </div>
              <div className="creator-form__footer">
                {chapter && chapter.pageCount > 0
                  && ['DRAFT', 'REJECTED'].includes(chapter.status) && (
                    <button
                      className="creator-button"
                      disabled={submitting}
                      onClick={() => void submitForReview()}
                      type="button"
                    >
                      {submitting ? 'Đang gửi...' : 'Gửi kiểm duyệt'}
                    </button>
                  )}
                {chapter && (
                  <Link className="creator-button" to={`/studio/chapters/${chapter.id}/pages`}>
                    Quản lý trang ảnh
                  </Link>
                )}
                <button
                  className="creator-button creator-button--primary"
                  disabled={saving || (!isEditing && !comicId)}
                  type="submit"
                >
                  {saving ? 'Đang lưu...' : isEditing ? 'Lưu chương' : 'Tạo chương và thêm trang'}
                </button>
              </div>
            </form>
          )}
        </CreatorPanel>
      )}
    </CreatorPage>
  )
}
