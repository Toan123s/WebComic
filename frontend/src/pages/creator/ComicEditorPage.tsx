import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ErrorMessage } from '../../components/common/ErrorMessage'
import { Loading } from '../../components/common/Loading'
import { CoverImage } from '../../components/reader/CoverImage'
import { getApiErrorMessage } from '../../services/api/apiClient'
import {
  creatorApi,
  type ComicEditResult,
  type ComicWriteRequest,
} from '../../services/api/creatorApi'
import type { Category, ComicRevision, PublicationStatus } from '../../types/comic'
import { formatDate } from '../../utils/media'
import {
  CreatorNotice,
  CreatorPage,
  CreatorPanel,
  CreatorStatus,
} from './CreatorComponents'
import './CreatorStudio.css'

const publicationOptions: { value: PublicationStatus; label: string }[] = [
  { value: 'ONGOING', label: 'Đang tiến hành' },
  { value: 'COMPLETED', label: 'Đã hoàn thành' },
  { value: 'HIATUS', label: 'Tạm ngưng' },
]

export function ComicEditorPage() {
  const { comicId: rawComicId } = useParams()
  const comicId = rawComicId ? Number(rawComicId) : null
  const isEditing = comicId !== null
  const validComicId = comicId === null || (Number.isSafeInteger(comicId) && comicId > 0)
  const location = useLocation()
  const routeState = location.state as {
    creatorNotice?: string
    creatorError?: string
  } | null
  const routeNotice = routeState?.creatorNotice ?? ''
  const routeError = routeState?.creatorError ?? ''
  const navigate = useNavigate()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [coverUrl, setCoverUrl] = useState('')
  const [coverFile, setCoverFile] = useState<File | null>(null)
  const [coverPreview, setCoverPreview] = useState<string | null>(null)
  const coverFileInputRef = useRef<HTMLInputElement>(null)
  const [publicationStatus, setPublicationStatus] = useState<PublicationStatus>('ONGOING')
  const [moderationStatus, setModerationStatus] = useState('')
  const [rejectReason, setRejectReason] = useState<string | null>(null)
  const [categories, setCategories] = useState<Category[]>([])
  const [revisions, setRevisions] = useState<ComicRevision[]>([])
  const [revisionError, setRevisionError] = useState('')
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<number[]>([])
  const [loading, setLoading] = useState(isEditing)
  const [error, setError] = useState(routeError)
  const [categoriesError, setCategoriesError] = useState('')
  const [saving, setSaving] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [notice, setNotice] = useState(routeNotice)
  const canEditCategories = !isEditing || ['DRAFT', 'REJECTED'].includes(moderationStatus)

  useEffect(() => {
    return () => {
      if (coverPreview) URL.revokeObjectURL(coverPreview)
    }
  }, [coverPreview])

  useEffect(() => {
    if (!validComicId) return
    let active = true
    creatorApi.listCategories()
      .then((items) => {
        if (active) {
          setCategories(items)
          setCategoriesError('')
        }
      })
      .catch((requestError: unknown) => {
        if (active) setCategoriesError(getApiErrorMessage(requestError))
      })

    if (comicId !== null) {
      Promise.all([creatorApi.getComic(comicId), creatorApi.getComicCategories(comicId)])
        .then(([comic, comicCategories]) => {
          if (!active) return
          setTitle(comic.title)
          setDescription(comic.description ?? '')
          setCoverUrl(comic.coverUrl ?? '')
          setPublicationStatus(comic.publicationStatus)
          setModerationStatus(comic.moderationStatus)
          setRejectReason(comic.rejectReason)
          setSelectedCategoryIds(comicCategories.map((category) => category.id))
        })
        .catch((requestError: unknown) => {
          if (active) setError(getApiErrorMessage(requestError))
        })
        .finally(() => {
          if (active) setLoading(false)
        })
      creatorApi.listComicRevisions(comicId)
        .then((items) => {
          if (active) setRevisions(items)
        })
        .catch((requestError: unknown) => {
          if (active) setRevisionError(getApiErrorMessage(requestError))
        })
    }
    return () => { active = false }
  }, [comicId, validComicId])

  const toggleCategory = (categoryId: number) => {
    setSelectedCategoryIds((current) => current.includes(categoryId)
      ? current.filter((id) => id !== categoryId)
      : [...current, categoryId])
  }

  const selectCoverFile = (file: File | null) => {
    setCoverFile(file)
    setCoverPreview(file ? URL.createObjectURL(file) : null)
    if (!file && coverFileInputRef.current) {
      coverFileInputRef.current.value = ''
    }
  }

  const saveComic = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setNotice('')
    setSaving(true)
    const request: ComicWriteRequest = {
      title: title.trim(),
      description: description.trim(),
      coverUrl: coverUrl.trim() || null,
      publicationStatus,
    }
    let savedComicId = comicId
    let hasPendingRevision = false
    let coverUploadError = ''
    try {
      if (comicId === null) {
        const comic = await creatorApi.createComic(request)
        savedComicId = comic.id
        setModerationStatus(comic.moderationStatus)
        setRejectReason(comic.rejectReason)
        if (coverFile) {
          try {
            const result = await creatorApi.uploadComicCover(comic.id, coverFile)
            setCoverUrl(result.comic.coverUrl ?? '')
            selectCoverFile(null)
          } catch (requestError) {
            coverUploadError = `Truyện đã tạo nhưng tải ảnh bìa thất bại: ${getApiErrorMessage(requestError)}`
          }
        }
      } else {
        let result: ComicEditResult
        if (moderationStatus === 'PUBLISHED' && coverFile) {
          result = await creatorApi.uploadComicCover(comicId, coverFile, request)
          selectCoverFile(null)
        } else {
          result = await creatorApi.updateComic(comicId, request)
          if (coverFile) {
            try {
              result = await creatorApi.uploadComicCover(comicId, coverFile)
              selectCoverFile(null)
            } catch (requestError) {
              coverUploadError = `Thông tin truyện đã lưu nhưng tải ảnh bìa thất bại: ${getApiErrorMessage(requestError)}`
            }
          }
        }
        setModerationStatus(result.comic.moderationStatus)
        setRejectReason(result.comic.rejectReason)
        hasPendingRevision = result.pendingRevision !== null
        setCoverUrl(result.pendingRevision?.coverUrl ?? result.comic.coverUrl ?? '')
      }
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
      setSaving(false)
      return
    }

    let categoryMessage = ''
    if (categoriesError) {
      categoryMessage = 'Thông tin truyện đã lưu; danh mục chưa đổi vì không tải được danh sách danh mục.'
    } else if (savedComicId !== null && canEditCategories) {
      try {
        await creatorApi.setComicCategories(savedComicId, selectedCategoryIds)
      } catch (requestError) {
        categoryMessage = `Thông tin truyện đã lưu, nhưng cập nhật danh mục thất bại: ${getApiErrorMessage(requestError)}`
      }
    }

    if (comicId === null && savedComicId !== null) {
      setError(coverUploadError)
      setNotice(categoryMessage || 'Truyện đã được tạo.')
      navigate(`/studio/comics/${savedComicId}/edit`, {
        replace: true,
        state: {
          creatorNotice: categoryMessage || 'Truyện đã được tạo.',
          creatorError: coverUploadError,
        },
      })
      setSaving(false)
      return
    }
    if (comicId !== null) {
      try {
        setRevisions(await creatorApi.listComicRevisions(comicId))
        setRevisionError('')
      } catch (requestError) {
        setRevisionError(getApiErrorMessage(requestError))
      }
    }
    setSaving(false)
    if (coverUploadError) setError(coverUploadError)
    setNotice(categoryMessage || (hasPendingRevision
      ? 'Bản cập nhật đã được gửi để kiểm duyệt.'
      : 'Thay đổi đã được lưu.'))
  }

  const submitComicForReview = async () => {
    if (comicId === null || !['DRAFT', 'REJECTED'].includes(moderationStatus)) return
    setSubmitting(true)
    setError('')
    setNotice('')
    try {
      const submitted = await creatorApi.submitComic(comicId)
      setModerationStatus(submitted.moderationStatus)
      setRejectReason(submitted.rejectReason)
      setNotice('Truyện đã được gửi để kiểm duyệt.')
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setSubmitting(false)
    }
  }

  if (!validComicId) {
    return (
      <CreatorPage eyebrow="Creator Studio" title="Chỉnh sửa truyện">
        <ErrorMessage message="Đường dẫn truyện không hợp lệ." />
      </CreatorPage>
    )
  }

  return (
    <CreatorPage
      actions={<Link className="creator-button" to="/studio/comics">Quay lại truyện</Link>}
      description="Thông tin truyện được lưu qua dịch vụ ComicHub."
      eyebrow="Creator Studio"
      title={isEditing ? 'Chỉnh sửa truyện' : 'Tạo truyện mới'}
    >
      {loading ? (
        <Loading label="Đang tải thông tin truyện..." />
      ) : error && isEditing ? (
        <ErrorMessage message={error} />
      ) : isEditing && moderationStatus === 'PENDING' ? (
        <CreatorNotice>
          Truyện đang chờ kiểm duyệt. Bạn có thể tiếp tục chỉnh sửa sau khi có kết quả.
        </CreatorNotice>
      ) : (
        <>
          <CreatorPanel
            description="Chỉ nhập thông tin bạn muốn lưu. Không có ảnh mẫu hay dữ liệu minh họa."
            heading="Thông tin tác phẩm"
          >
            {error && <CreatorNotice tone="error">{error}</CreatorNotice>}
            {notice && <CreatorNotice tone="success">{notice}</CreatorNotice>}
            {rejectReason && moderationStatus === 'REJECTED' && (
              <CreatorNotice tone="error">Lý do từ chối: {rejectReason}</CreatorNotice>
            )}
            {categoriesError && (
              <CreatorNotice>
                Không tải được danh mục; bạn vẫn có thể lưu thông tin truyện, nhưng danh mục hiện tại sẽ không đổi.
              </CreatorNotice>
            )}
            {!canEditCategories && (
              <CreatorNotice>
                Thể loại không thể thay đổi sau khi truyện đã xuất bản; các thay đổi khác sẽ được gửi kiểm duyệt.
              </CreatorNotice>
            )}
            <form className="creator-form" onSubmit={(event) => void saveComic(event)}>
              <div className="creator-form__grid">
                <label className="creator-field creator-field--wide">
                  <span>Tên truyện</span>
                  <input
                    autoComplete="off"
                    maxLength={200}
                    onChange={(event) => setTitle(event.target.value)}
                    required
                    value={title}
                  />
                </label>
                <label className="creator-field">
                  <span>Trạng thái phát hành</span>
                  <select
                    onChange={(event) => setPublicationStatus(event.target.value as PublicationStatus)}
                    value={publicationStatus}
                  >
                    {publicationOptions.map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                </label>
                <label className="creator-field">
                  <span>Địa chỉ ảnh bìa (không bắt buộc)</span>
                  <input
                    maxLength={500}
                    onChange={(event) => setCoverUrl(event.target.value)}
                    placeholder="Dùng URL hoặc tải ảnh bên dưới"
                    type="url"
                    value={coverUrl}
                  />
                </label>
                <div className="creator-field">
                  <span>Tải ảnh bìa lên</span>
                  <input
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(event) => selectCoverFile(event.target.files?.[0] ?? null)}
                    ref={coverFileInputRef}
                    type="file"
                  />
                  {coverFile && (
                    <button
                      className="creator-button creator-button--danger"
                      disabled={saving}
                      onClick={() => selectCoverFile(null)}
                      type="button"
                    >
                      Xóa ảnh đã chọn
                    </button>
                  )}
                  <small>JPEG, PNG hoặc WebP; tối đa 10 MB.</small>
                </div>
                <div className="creator-field">
                  <span>Xem trước ảnh bìa</span>
                  <CoverImage
                    className="creator-cover-preview"
                    key={coverPreview || coverUrl || 'empty'}
                    src={coverPreview || coverUrl}
                    title={title || 'Ảnh bìa truyện'}
                  />
                </div>
                <label className="creator-field creator-field--wide">
                  <span>Mô tả</span>
                  <textarea
                    onChange={(event) => setDescription(event.target.value)}
                    value={description}
                  />
                </label>
              </div>
              {!categoriesError && (
                <fieldset className="creator-field" disabled={!canEditCategories}>
                  <legend>Thể loại</legend>
                  {categories.length === 0 ? (
                    <p className="creator-help">Hiện chưa có thể loại nào khả dụng.</p>
                  ) : (
                    <div className="creator-checklist">
                      {categories.map((category) => (
                        <label className="creator-check" key={category.id}>
                          <input
                            checked={selectedCategoryIds.includes(category.id)}
                            onChange={() => toggleCategory(category.id)}
                            type="checkbox"
                          />
                          {category.name}
                        </label>
                      ))}
                    </div>
                  )}
                </fieldset>
              )}
              <div className="creator-form__footer">
                {comicId !== null && ['DRAFT', 'REJECTED'].includes(moderationStatus) && (
                  <button
                    className="creator-button"
                    disabled={saving || submitting}
                    onClick={() => void submitComicForReview()}
                    type="button"
                  >
                    {submitting ? 'Đang gửi...' : 'Gửi kiểm duyệt'}
                  </button>
                )}
                <button className="creator-button creator-button--primary" disabled={saving} type="submit">
                  {saving ? 'Đang lưu...' : 'Lưu truyện'}
                </button>
              </div>
            </form>
          </CreatorPanel>
          {isEditing && (
            <CreatorPanel
              description="Trạng thái bản sửa và lý do từ chối được cập nhật từ hệ thống kiểm duyệt."
              heading="Lịch sử bản sửa"
            >
              {revisionError && <CreatorNotice tone="error">{revisionError}</CreatorNotice>}
              {revisions.length === 0 ? (
                <p className="creator-help">Chưa có bản sửa nào được gửi.</p>
              ) : (
                <div className="creator-list">
                  {revisions.map((revision) => (
                    <article className="creator-row" key={revision.id}>
                      <div className="creator-row__body">
                        <h3 className="creator-row__title">{revision.title}</h3>
                        <div className="creator-row__meta">
                          <CreatorStatus value={revision.status} />
                          <span>Gửi lúc {formatDate(revision.submittedAt)}</span>
                        </div>
                        {revision.rejectReason && (
                          <p className="creator-help">Lý do từ chối: {revision.rejectReason}</p>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </CreatorPanel>
          )}
        </>
      )}
    </CreatorPage>
  )
}
