import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ErrorMessage } from '../../components/common/ErrorMessage'
import { Loading } from '../../components/common/Loading'
import { CreatorPageImage } from '../../components/creator/CreatorPageImage'
import { getApiErrorMessage } from '../../services/api/apiClient'
import { creatorApi } from '../../services/api/creatorApi'
import type { ChapterRevision } from '../../types/chapter'
import { CreatorNotice, CreatorPage, CreatorPanel, CreatorStatus } from './CreatorComponents'
import './CreatorStudio.css'

const allowedImageTypes = new Set(['image/jpeg', 'image/png', 'image/webp'])

export function ChapterRevisionEditorPage() {
  const { chapterId: rawChapterId, revisionId: rawRevisionId } = useParams()
  const chapterId = Number(rawChapterId)
  const revisionId = Number(rawRevisionId)
  const validIds = Number.isSafeInteger(chapterId) && chapterId > 0
    && Number.isSafeInteger(revisionId) && revisionId > 0
  const navigate = useNavigate()
  const [revision, setRevision] = useState<ChapterRevision | null>(null)
  const [chapterNumber, setChapterNumber] = useState('')
  const [title, setTitle] = useState('')
  const [selectedFiles, setSelectedFiles] = useState<File[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [savingOrder, setSavingOrder] = useState(false)
  const [orderDirty, setOrderDirty] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deletingPageId, setDeletingPageId] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [fileError, setFileError] = useState('')
  const isDraft = revision?.status === 'DRAFT'

  const loadRevision = useCallback(async () => {
    if (!validIds) {
      setError('Đường dẫn bản sửa không hợp lệ.')
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const revisions = await creatorApi.listChapterRevisions(chapterId)
      const found = revisions.find((item) => item.id === revisionId)
      if (!found) {
        setRevision(null)
        setError('Không tìm thấy bản sửa của chapter này.')
        return
      }
      setRevision(found)
      setChapterNumber(String(found.chapterNumber))
      setTitle(found.title ?? '')
      setOrderDirty(false)
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }, [chapterId, revisionId, validIds])

  useEffect(() => {
    void Promise.resolve().then(loadRevision)
  }, [loadRevision])

  const saveMetadata = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!revision || !isDraft) return
    const parsedNumber = Number(chapterNumber)
    if (!Number.isFinite(parsedNumber) || parsedNumber <= 0 || !Number.isInteger(parsedNumber * 10)) {
      setError('Số chapter phải lớn hơn 0 và tối đa có một chữ số thập phân.')
      return
    }
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const updated = await creatorApi.updateChapterRevision(revision.id, {
        chapterNumber: parsedNumber,
        title: title.trim() || null,
      })
      setRevision(updated)
      setNotice('Thông tin bản sửa đã được lưu.')
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  const selectFiles = (files: FileList | null) => {
    const items = Array.from(files ?? [])
    const unsupported = items.find((file) => !allowedImageTypes.has(file.type))
    if (unsupported) {
      setFileError('Chỉ JPEG, PNG và WebP được chấp nhận. Không có tệp nào được thêm.')
      return
    }
    setFileError('')
    setSelectedFiles((current) => [...current, ...items])
  }

  const uploadFiles = async () => {
    if (!revision || !selectedFiles.length || orderDirty) return
    setUploading(true)
    setError('')
    setNotice('')
    try {
      await creatorApi.uploadChapterRevisionPages(revision.id, selectedFiles)
      setSelectedFiles([])
      setNotice('Trang mới đã được thêm vào bản sửa.')
      await loadRevision()
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setUploading(false)
    }
  }

  const movePage = (index: number, direction: -1 | 1) => {
    setRevision((current) => {
      if (!current) return current
      const target = index + direction
      if (target < 0 || target >= current.pages.length) return current
      const pages = [...current.pages]
      ;[pages[index], pages[target]] = [pages[target], pages[index]]
      return { ...current, pages }
    })
    setOrderDirty(true)
    setNotice('')
  }

  const savePageOrder = async () => {
    if (!revision) return
    setSavingOrder(true)
    setError('')
    setNotice('')
    try {
      const pages = await creatorApi.reorderChapterRevisionPages(
        revision.id,
        revision.pages.map((page) => page.id),
      )
      setRevision((current) => current ? { ...current, pages } : current)
      setOrderDirty(false)
      setNotice('Thứ tự trang trong bản sửa đã được lưu.')
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setSavingOrder(false)
    }
  }

  const deletePage = async (pageId: number) => {
    if (!revision || orderDirty || !window.confirm('Xóa trang này khỏi bản sửa?')) return
    setDeletingPageId(pageId)
    setError('')
    setNotice('')
    try {
      await creatorApi.deleteChapterRevisionPage(pageId)
      await loadRevision()
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setDeletingPageId(null)
    }
  }

  const submitRevision = async () => {
    if (!revision || orderDirty || selectedFiles.length) return
    if (!window.confirm('Gửi bản sửa này để kiểm duyệt? Bản đang xuất bản vẫn được giữ nguyên cho tới khi được duyệt.')) {
      return
    }
    setSubmitting(true)
    setError('')
    setNotice('')
    try {
      const updated = await creatorApi.submitChapterRevision(revision.id)
      setRevision(updated)
      setNotice('Bản sửa đã được gửi để kiểm duyệt.')
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setSubmitting(false)
    }
  }

  const deleteRevision = async () => {
    if (!revision || !window.confirm('Xóa bản nháp này? Bản chapter đang xuất bản sẽ không bị thay đổi.')) {
      return
    }
    setDeleting(true)
    setError('')
    try {
      await creatorApi.deleteChapterRevision(revision.id)
      navigate(`/studio/chapters/${chapterId}/revisions`)
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
      setDeleting(false)
    }
  }

  return (
    <CreatorPage
      actions={
        <Link className="creator-button" to={`/studio/chapters/${chapterId}/revisions`}>
          Lịch sử bản sửa
        </Link>
      }
      description="Bản đang xuất bản không đổi trong khi bạn chỉnh sửa; thay đổi chỉ áp dụng sau khi duyệt."
      eyebrow="Creator Studio"
      title={revision ? `Chỉnh sửa bản sửa · Chương ${revision.chapterNumber}` : 'Chỉnh sửa bản sửa'}
    >
      {loading ? (
        <Loading label="Đang tải bản sửa..." />
      ) : error && !revision ? (
        <ErrorMessage message={error} onRetry={() => void loadRevision()} />
      ) : revision ? (
        <>
          {error && <CreatorNotice tone="error">{error}</CreatorNotice>}
          {notice && <CreatorNotice tone="success">{notice}</CreatorNotice>}
          <CreatorPanel
            description="Bản gốc đã xuất bản sẽ tiếp tục được độc giả xem."
            heading="Trạng thái kiểm duyệt"
          >
            <div className="creator-row__meta">
              <CreatorStatus value={revision.status} />
              <span>{revision.pages.length} trang trong bản sửa</span>
            </div>
            {revision.rejectReason && (
              <CreatorNotice tone="error">Lý do từ chối: {revision.rejectReason}</CreatorNotice>
            )}
          </CreatorPanel>

          {isDraft ? (
            <>
              <CreatorPanel heading="Thông tin chapter">
                <form className="creator-form" onSubmit={(event) => void saveMetadata(event)}>
                  <div className="creator-form__grid">
                    <label className="creator-field">
                      <span>Số chương</span>
                      <input
                        inputMode="decimal"
                        max="99999.9"
                        min="0.1"
                        onChange={(event) => setChapterNumber(event.target.value)}
                        required
                        step="0.1"
                        type="number"
                        value={chapterNumber}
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
                    <button className="creator-button" disabled={saving} type="submit">
                      {saving ? 'Đang lưu...' : 'Lưu thông tin'}
                    </button>
                    <button
                      className="creator-button creator-button--danger"
                      disabled={deleting}
                      onClick={() => void deleteRevision()}
                      type="button"
                    >
                      {deleting ? 'Đang xóa...' : 'Xóa bản nháp'}
                    </button>
                  </div>
                </form>
              </CreatorPanel>

              <CreatorPanel
                description="Ảnh mới được thêm theo thứ tự đã chọn; ảnh snapshot gốc vẫn thuộc bản xuất bản."
                heading="Trang của bản sửa"
              >
                {fileError && <CreatorNotice tone="error">{fileError}</CreatorNotice>}
                <label className="creator-field">
                  <span>Thêm trang ảnh</span>
                  <input
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={(event) => {
                      selectFiles(event.target.files)
                      event.target.value = ''
                    }}
                    type="file"
                  />
                </label>
                {selectedFiles.length > 0 && (
                  <div className="creator-form__footer">
                    <span>{selectedFiles.length} tệp đã chọn</span>
                    <button
                      className="creator-button creator-button--primary"
                      disabled={uploading || orderDirty}
                      onClick={() => void uploadFiles()}
                      type="button"
                    >
                      {uploading ? 'Đang tải lên...' : 'Tải trang lên'}
                    </button>
                    <button
                      className="creator-button"
                      disabled={uploading}
                      onClick={() => setSelectedFiles([])}
                      type="button"
                    >
                      Bỏ tệp đã chọn
                    </button>
                  </div>
                )}
                {orderDirty && (
                  <CreatorNotice>
                    Thứ tự trang chưa lưu. Hãy lưu thứ tự trước khi tải thêm, xóa hoặc gửi duyệt.
                  </CreatorNotice>
                )}
                {revision.pages.length === 0 ? (
                  <p className="creator-help">Bản sửa cần có ít nhất một trang trước khi gửi duyệt.</p>
                ) : (
                  <>
                    {orderDirty && (
                      <div className="creator-form__footer">
                        <button
                          className="creator-button creator-button--primary"
                          disabled={savingOrder || uploading || deletingPageId !== null}
                          onClick={() => void savePageOrder()}
                          type="button"
                        >
                          {savingOrder ? 'Đang lưu thứ tự...' : 'Lưu thứ tự trang'}
                        </button>
                      </div>
                    )}
                    <div className="creator-page-grid">
                      {revision.pages.map((page, index) => (
                        <article className="creator-page-card" key={page.id}>
                          <CreatorPageImage
                            alt={`Trang ${page.pageNumber} trong bản sửa`}
                            src={page.imageUrl}
                          />
                          <div className="creator-page-card__caption">
                            <span>Trang {page.pageNumber}</span>
                            <div className="creator-page-card__actions">
                              <button
                                aria-label={`Chuyển trang ${page.pageNumber} lên`}
                                className="creator-button"
                                disabled={index === 0 || savingOrder || uploading || deletingPageId !== null}
                                onClick={() => movePage(index, -1)}
                                type="button"
                              >
                                ↑
                              </button>
                              <button
                                aria-label={`Chuyển trang ${page.pageNumber} xuống`}
                                className="creator-button"
                                disabled={index === revision.pages.length - 1 || savingOrder || uploading || deletingPageId !== null}
                                onClick={() => movePage(index, 1)}
                                type="button"
                              >
                                ↓
                              </button>
                              <button
                                aria-label={`Xóa trang ${page.pageNumber} khỏi bản sửa`}
                                className="creator-button creator-button--danger"
                                disabled={deletingPageId === page.id || orderDirty || savingOrder || uploading}
                                onClick={() => void deletePage(page.id)}
                                type="button"
                              >
                                {deletingPageId === page.id ? 'Đang xóa...' : 'Xóa'}
                              </button>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  </>
                )}
                <div className="creator-form__footer">
                  <button
                    className="creator-button creator-button--primary"
                    disabled={submitting || orderDirty || selectedFiles.length > 0 || revision.pages.length === 0}
                    onClick={() => void submitRevision()}
                    type="button"
                  >
                    {submitting ? 'Đang gửi...' : 'Gửi bản sửa để duyệt'}
                  </button>
                </div>
              </CreatorPanel>
            </>
          ) : (
            <CreatorNotice>
              Bản sửa đang ở trạng thái {revision.status}; hiện không thể chỉnh sửa.
            </CreatorNotice>
          )}
        </>
      ) : (
        <ErrorMessage message="Không tải được bản sửa." />
      )}
    </CreatorPage>
  )
}
