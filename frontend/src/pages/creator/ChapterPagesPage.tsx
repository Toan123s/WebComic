import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ErrorMessage } from '../../components/common/ErrorMessage'
import { Loading } from '../../components/common/Loading'
import { CreatorPageImage } from '../../components/creator/CreatorPageImage'
import { chapterApi } from '../../services/api/chapterApi'
import { getApiErrorMessage } from '../../services/api/apiClient'
import { creatorApi } from '../../services/api/creatorApi'
import type { Chapter, ChapterPage } from '../../types/chapter'
import { CreatorEmptyState, CreatorNotice, CreatorPage, CreatorPanel } from './CreatorComponents'
import './CreatorStudio.css'

const allowedImageTypes = new Set(['image/jpeg', 'image/png', 'image/webp'])

interface SelectedPageFile {
  file: File
  previewUrl: string
}

export function ChapterPagesPage() {
  const { chapterId: rawChapterId } = useParams()
  const chapterId = Number(rawChapterId)
  const validChapterId = Number.isSafeInteger(chapterId) && chapterId > 0
  const [chapter, setChapter] = useState<Chapter | null>(null)
  const [pages, setPages] = useState<ChapterPage[]>([])
  const [selectedFiles, setSelectedFiles] = useState<SelectedPageFile[]>([])
  const selectedFilesRef = useRef<SelectedPageFile[]>([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [savingOrder, setSavingOrder] = useState(false)
  const [orderDirty, setOrderDirty] = useState(false)
  const [deletingPageId, setDeletingPageId] = useState<number | null>(null)
  const [zoomedImage, setZoomedImage] = useState<{ src: string; alt: string } | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [fileError, setFileError] = useState('')
  const closeZoomButtonRef = useRef<HTMLButtonElement>(null)
  const zoomTriggerRef = useRef<HTMLButtonElement | null>(null)
  const canEditPages = chapter !== null && ['DRAFT', 'REJECTED'].includes(chapter.status)

  useEffect(() => () => {
    selectedFilesRef.current.forEach(({ previewUrl }) => URL.revokeObjectURL(previewUrl))
  }, [])

  useEffect(() => {
    if (!zoomedImage) return
    const previousOverflow = document.body.style.overflow
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setZoomedImage(null)
    }
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', closeOnEscape)
    closeZoomButtonRef.current?.focus()
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', closeOnEscape)
      if (zoomTriggerRef.current?.isConnected) zoomTriggerRef.current.focus()
    }
  }, [zoomedImage])

  const loadPages = useCallback(async () => {
    await Promise.resolve()
    if (!validChapterId) {
      setError('Đường dẫn chương không hợp lệ.')
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const [chapterData, pageData] = await Promise.all([
        chapterApi.getById(chapterId),
        creatorApi.getChapterPages(chapterId),
      ])
      setChapter(chapterData)
      setPages([...pageData].sort((left, right) => left.pageNumber - right.pageNumber))
      setOrderDirty(false)
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }, [chapterId, validChapterId])

  useEffect(() => {
    void Promise.resolve().then(loadPages)
  }, [loadPages])

  const selectFiles = (files: FileList | null) => {
    const items = Array.from(files ?? [])
    const unsupported = items.find((file) => !allowedImageTypes.has(file.type))
    if (unsupported) {
      setFileError('Chỉ JPEG, PNG và WebP được chấp nhận. Không có tệp nào được thêm.')
      return
    }
    setFileError('')
    const addedFiles = items.map((file) => ({
      file,
      previewUrl: URL.createObjectURL(file),
    }))
    const next = [...selectedFiles, ...addedFiles]
    selectedFilesRef.current = next
    setSelectedFiles(next)
    setNotice('')
  }

  const moveFile = (index: number, direction: -1 | 1) => {
    const target = index + direction
    if (target < 0 || target >= selectedFiles.length) return
    const reordered = [...selectedFiles]
    ;[reordered[index], reordered[target]] = [reordered[target], reordered[index]]
    selectedFilesRef.current = reordered
    setSelectedFiles(reordered)
  }

  const moveSavedPage = (index: number, direction: -1 | 1) => {
    setPages((current) => {
      const target = index + direction
      if (target < 0 || target >= current.length) return current
      const reordered = [...current]
      ;[reordered[index], reordered[target]] = [reordered[target], reordered[index]]
      return reordered
    })
    setOrderDirty(true)
    setNotice('')
  }

  const savePageOrder = async () => {
    setSavingOrder(true)
    setError('')
    setNotice('')
    try {
      const ordered = await creatorApi.reorderChapterPages(
        chapterId,
        pages.map((page) => page.id),
      )
      setPages(ordered)
      setOrderDirty(false)
      setNotice('Thứ tự trang đã được lưu.')
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setSavingOrder(false)
    }
  }

  const uploadFiles = async () => {
    if (!selectedFiles.length || orderDirty) return
    setUploading(true)
    setError('')
    setNotice('')
    try {
      await creatorApi.uploadChapterPages(
        chapterId,
        selectedFiles.map(({ file }) => file),
      )
      selectedFiles.forEach(({ previewUrl }) => URL.revokeObjectURL(previewUrl))
      selectedFilesRef.current = []
      setSelectedFiles([])
      setNotice('Tải trang lên thành công. Danh sách bên dưới hiển thị các trang đã lưu.')
      await loadPages()
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setUploading(false)
    }
  }

  const deletePage = async (page: ChapterPage) => {
    if (orderDirty) return
    if (!window.confirm(`Xóa trang ${page.pageNumber} khỏi chương này?`)) return
    setDeletingPageId(page.id)
    setError('')
    setNotice('')
    try {
      await creatorApi.deleteChapterPage(page.id)
      await loadPages()
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setDeletingPageId(null)
    }
  }

  return (
    <CreatorPage
      actions={chapter && (
        <Link
          className="creator-button"
          to={`/studio/chapters/${chapter.id}/edit`}
        >
          Chỉnh sửa chương
        </Link>
      )}
      description="Tệp được gửi theo thứ tự hiển thị và chỉ được coi là đã lưu sau khi API xác nhận."
      eyebrow="Creator Studio"
      title={chapter ? `Trang ảnh · Chương ${chapter.chapterNumber}` : 'Quản lý trang ảnh'}
    >
      {loading ? (
        <Loading label="Đang tải chương và trang ảnh..." />
      ) : error && !chapter ? (
        <ErrorMessage message={error} onRetry={() => void loadPages()} />
      ) : chapter ? (
        <>
          {error && <CreatorNotice tone="error">{error}</CreatorNotice>}
          {notice && <CreatorNotice tone="success">{notice}</CreatorNotice>}
          {orderDirty && (
            <CreatorNotice>
              Thứ tự trang đã thay đổi nhưng chưa lưu. Hãy lưu thứ tự trước khi tải thêm hoặc xóa trang.
            </CreatorNotice>
          )}
          {canEditPages ? (
            <CreatorPanel
              description="Các tệp đang chọn chỉ là lựa chọn cục bộ; chúng chưa được tải lên hoặc lưu."
              heading="Tải trang lên"
            >
              {fileError && <CreatorNotice tone="error">{fileError}</CreatorNotice>}
              <label className="creator-field">
                <span>Chọn tệp ảnh</span>
                <input
                  accept="image/jpeg,image/png,image/webp"
                  disabled={uploading}
                  multiple
                  onChange={(event) => {
                    selectFiles(event.target.files)
                    event.target.value = ''
                  }}
                  type="file"
                />
                <small>Định dạng được hỗ trợ: JPEG, PNG, WebP.</small>
              </label>
              {selectedFiles.length > 0 && (
                <>
                  <ol className="creator-file-list" aria-label="Thứ tự tệp sẽ tải lên">
                    {selectedFiles.map(({ file, previewUrl }, index) => (
                      <li key={`${file.name}-${file.lastModified}-${index}`}>
                        <span className="creator-file-list__order">{index + 1}.</span>
                        <button
                          aria-label={`Phóng to xem trước ${file.name}`}
                          className="creator-file-preview"
                          onClick={(event) => {
                            zoomTriggerRef.current = event.currentTarget
                            setZoomedImage({ src: previewUrl, alt: file.name })
                          }}
                          type="button"
                        >
                          <img
                            alt=""
                            className="creator-file-list__preview"
                            src={previewUrl}
                          />
                        </button>
                        <span className="creator-file-list__name">{file.name}</span>
                        <button
                          aria-label={`Chuyển ${file.name} lên`}
                          className="creator-button"
                          disabled={index === 0 || uploading}
                          onClick={() => moveFile(index, -1)}
                          type="button"
                        >
                          ↑
                        </button>
                        <button
                          aria-label={`Chuyển ${file.name} xuống`}
                          className="creator-button"
                          disabled={index === selectedFiles.length - 1 || uploading}
                          onClick={() => moveFile(index, 1)}
                          type="button"
                        >
                          ↓
                        </button>
                        <button
                          aria-label={`Bỏ ${file.name}`}
                          className="creator-button creator-button--danger"
                          disabled={uploading}
                          onClick={() => {
                            URL.revokeObjectURL(selectedFiles[index].previewUrl)
                            const next = selectedFiles.filter((_, itemIndex) => itemIndex !== index)
                            selectedFilesRef.current = next
                            setSelectedFiles(next)
                          }}
                          type="button"
                        >
                          Bỏ
                        </button>
                      </li>
                    ))}
                  </ol>
                  <div className="creator-form__footer">
                    <button
                      className="creator-button creator-button--primary"
                      disabled={uploading || orderDirty}
                      onClick={() => void uploadFiles()}
                      type="button"
                    >
                      {uploading ? 'Đang tải lên...' : `Tải ${selectedFiles.length} trang`}
                    </button>
                  </div>
                </>
              )}
            </CreatorPanel>
          ) : (
            <CreatorNotice>
              Chương này đang ở trạng thái {chapter.status}; trang ảnh chỉ có thể chỉnh sửa ở trạng thái nháp hoặc bị từ chối.
            </CreatorNotice>
          )}

          <CreatorPanel
            description={`${pages.length} trang đã được API xác nhận lưu. Có thể sắp xếp lại trước khi gửi duyệt.`}
            heading="Trang đã lưu"
          >
            {pages.length === 0 ? (
              <CreatorEmptyState
                description="Chưa có trang ảnh được lưu cho chương này. Chọn ảnh phía trên để bắt đầu."
                title="Chưa có trang ảnh"
              />
            ) : (
              <>
                {canEditPages && orderDirty && (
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
                {pages.map((page, index) => (
                  <article className="creator-page-card" key={page.id}>
                    <CreatorPageImage alt={`Trang ${page.pageNumber}`} src={page.imageUrl} />
                    <div className="creator-page-card__caption">
                      <span>Trang {page.pageNumber}</span>
                      {canEditPages && (
                        <div className="creator-page-card__actions">
                          <button
                            aria-label={`Chuyển trang ${page.pageNumber} lên`}
                            className="creator-button"
                            disabled={index === 0 || savingOrder || uploading || deletingPageId !== null}
                            onClick={() => moveSavedPage(index, -1)}
                            type="button"
                          >
                            ↑
                          </button>
                          <button
                            aria-label={`Chuyển trang ${page.pageNumber} xuống`}
                            className="creator-button"
                            disabled={index === pages.length - 1 || savingOrder || uploading || deletingPageId !== null}
                            onClick={() => moveSavedPage(index, 1)}
                            type="button"
                          >
                            ↓
                          </button>
                          <button
                            aria-label={`Xóa trang ${page.pageNumber}`}
                            className="creator-button creator-button--danger"
                            disabled={deletingPageId === page.id || orderDirty || savingOrder || uploading}
                            onClick={() => void deletePage(page)}
                            type="button"
                          >
                            {deletingPageId === page.id ? 'Đang xóa...' : 'Xóa'}
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                ))}
                </div>
              </>
            )}
          </CreatorPanel>
        </>
      ) : (
        <CreatorEmptyState
          description="Không thể hiển thị trang ảnh khi chưa tải được thông tin chương."
          title="Không có thông tin chương"
        />
      )}
      {zoomedImage && (
        <div
          aria-label={`Xem trước ${zoomedImage.alt}`}
          aria-modal="true"
          className="creator-image-lightbox"
          role="dialog"
        >
          <button
            aria-label="Đóng ảnh phóng to"
            className="creator-image-lightbox__close"
            onClick={() => setZoomedImage(null)}
            ref={closeZoomButtonRef}
            type="button"
          >
            ×
          </button>
          <img alt={zoomedImage.alt} src={zoomedImage.src} />
        </div>
      )}
    </CreatorPage>
  )
}
