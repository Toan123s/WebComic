import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ErrorMessage } from '../../components/common/ErrorMessage'
import { Loading } from '../../components/common/Loading'
import { getApiErrorMessage } from '../../services/api/apiClient'
import { creatorApi, type ComicWriteRequest } from '../../services/api/creatorApi'
import type { Category, PublicationStatus } from '../../types/comic'
import {
  CreatorNotice,
  CreatorPage,
  CreatorPanel,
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
  const routeNotice = (location.state as { creatorNotice?: string } | null)?.creatorNotice ?? ''
  const navigate = useNavigate()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [coverUrl, setCoverUrl] = useState('')
  const [publicationStatus, setPublicationStatus] = useState<PublicationStatus>('ONGOING')
  const [moderationStatus, setModerationStatus] = useState('')
  const [rejectReason, setRejectReason] = useState<string | null>(null)
  const [categories, setCategories] = useState<Category[]>([])
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<number[]>([])
  const [loading, setLoading] = useState(isEditing)
  const [error, setError] = useState('')
  const [categoriesError, setCategoriesError] = useState('')
  const [saving, setSaving] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [notice, setNotice] = useState(routeNotice)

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
    }
    return () => { active = false }
  }, [comicId, validComicId])

  const toggleCategory = (categoryId: number) => {
    setSelectedCategoryIds((current) => current.includes(categoryId)
      ? current.filter((id) => id !== categoryId)
      : [...current, categoryId])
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
    try {
      if (comicId === null) {
        const comic = await creatorApi.createComic(request)
        savedComicId = comic.id
        setModerationStatus(comic.moderationStatus)
        setRejectReason(comic.rejectReason)
      } else {
        const result = await creatorApi.updateComic(comicId, request)
        setModerationStatus(result.comic.moderationStatus)
        setRejectReason(result.comic.rejectReason)
        hasPendingRevision = result.pendingRevision !== null
      }
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
      setSaving(false)
      return
    }

    let categoryMessage = ''
    if (categoriesError) {
      categoryMessage = 'Thông tin truyện đã lưu; danh mục chưa đổi vì không tải được danh sách danh mục.'
    } else if (savedComicId !== null) {
      try {
        await creatorApi.setComicCategories(savedComicId, selectedCategoryIds)
      } catch (requestError) {
        categoryMessage = `Thông tin truyện đã lưu, nhưng cập nhật danh mục thất bại: ${getApiErrorMessage(requestError)}`
      }
    }

    if (comicId === null && savedComicId !== null) {
      navigate(`/studio/comics/${savedComicId}/edit`, {
        replace: true,
        state: { creatorNotice: categoryMessage || 'Truyện đã được tạo.' },
      })
      setSaving(false)
      return
    }
    setSaving(false)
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
                  placeholder="Để trống nếu chưa có ảnh bìa"
                  type="url"
                  value={coverUrl}
                />
              </label>
              <label className="creator-field creator-field--wide">
                <span>Mô tả</span>
                <textarea
                  onChange={(event) => setDescription(event.target.value)}
                  value={description}
                />
              </label>
            </div>
            {!categoriesError && (
              <fieldset className="creator-field">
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
      )}
    </CreatorPage>
  )
}
