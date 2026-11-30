import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ErrorMessage } from '../../components/common/ErrorMessage'
import { Loading } from '../../components/common/Loading'
import { chapterApi } from '../../services/api/chapterApi'
import { getApiErrorMessage } from '../../services/api/apiClient'
import { creatorApi } from '../../services/api/creatorApi'
import type { Chapter, ChapterPage } from '../../types/chapter'
import { CreatorEmptyState, CreatorNotice, CreatorPage, CreatorPanel } from './CreatorComponents'
import './CreatorStudio.css'

const allowedImageTypes = new Set(['image/jpeg', 'image/png', 'image/webp'])

export function ChapterPagesPage() {
  const { chapterId: rawChapterId } = useParams()
  const chapterId = Number(rawChapterId)
  const validChapterId = Number.isSafeInteger(chapterId) && chapterId > 0
  const [chapter, setChapter] = useState<Chapter | null>(null)
  const [pages, setPages] = useState<ChapterPage[]>([])
  const [selectedFiles, setSelectedFiles] = useState<File[]>([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [deletingPageId, setDeletingPageId] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [fileError, setFileError] = useState('')
  const canEditPages = chapter !== null && ['DRAFT', 'REJECTED'].includes(chapter.status)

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
    setSelectedFiles((current) => [...current, ...items])
    setNotice('')
  }

  const moveFile = (index: number, direction: -1 | 1) => {
    setSelectedFiles((current) => {
      const target = index + direction
      if (target < 0 || target >= current.length) return current
      const reordered = [...current]
      ;[reordered[index], reordered[target]] = [reordered[target], reordered[index]]
      return reordered
    })
  }

  const uploadFiles = async () => {
    if (!selectedFiles.length) return
    setUploading(true)
    setError('')
    setNotice('')
    try {
      await creatorApi.uploadChapterPages(chapterId, selectedFiles)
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
                    {selectedFiles.map((file, index) => (
                      <li key={`${file.name}-${file.lastModified}-${index}`}>
                        <span className="creator-file-list__order">{index + 1}.</span>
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
                          onClick={() => setSelectedFiles((current) => current.filter((_, itemIndex) => itemIndex !== index))}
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
                      disabled={uploading}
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
            description={`${pages.length} trang đã được API xác nhận lưu.`}
            heading="Trang đã lưu"
          >
            {pages.length === 0 ? (
              <CreatorEmptyState
                description="Chưa có trang ảnh được lưu cho chương này. Chọn ảnh phía trên để bắt đầu."
                title="Chưa có trang ảnh"
              />
            ) : (
              <div className="creator-page-grid">
                {pages.map((page) => (
                  <article className="creator-page-card" key={page.id}>
                    <img alt={`Trang ${page.pageNumber}`} src={chapterApi.imageUrl(page.imageUrl)} />
                    <div className="creator-page-card__caption">
                      <span>Trang {page.pageNumber}</span>
                      {canEditPages && (
                        <button
                          aria-label={`Xóa trang ${page.pageNumber}`}
                          className="creator-button creator-button--danger"
                          disabled={deletingPageId === page.id}
                          onClick={() => void deletePage(page)}
                          type="button"
                        >
                          {deletingPageId === page.id ? 'Đang xóa...' : 'Xóa'}
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </CreatorPanel>
        </>
      ) : (
        <CreatorEmptyState
          description="Không thể hiển thị trang ảnh khi chưa tải được thông tin chương."
          title="Không có thông tin chương"
        />
      )}
    </CreatorPage>
  )
}
