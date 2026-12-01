import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ErrorMessage } from '../../components/common/ErrorMessage'
import { Loading } from '../../components/common/Loading'
import { chapterApi } from '../../services/api/chapterApi'
import { getApiErrorMessage } from '../../services/api/apiClient'
import { creatorApi } from '../../services/api/creatorApi'
import type { Chapter } from '../../types/chapter'
import type { ChapterRevision } from '../../types/chapter'
import { formatDate } from '../../utils/media'
import { CreatorEmptyState, CreatorNotice, CreatorPage, CreatorStatus } from './CreatorComponents'
import './CreatorStudio.css'

export function ChapterRevisionsPage() {
  const { chapterId: rawChapterId } = useParams()
  const chapterId = Number(rawChapterId)
  const validChapterId = Number.isSafeInteger(chapterId) && chapterId > 0
  const navigate = useNavigate()
  const [chapter, setChapter] = useState<Chapter | null>(null)
  const [revisions, setRevisions] = useState<ChapterRevision[]>([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState('')

  const loadRevisions = useCallback(async () => {
    if (!validChapterId) {
      setError('Đường dẫn chapter không hợp lệ.')
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const [chapterData, revisionData] = await Promise.all([
        chapterApi.getById(chapterId),
        creatorApi.listChapterRevisions(chapterId),
      ])
      setChapter(chapterData)
      setRevisions(revisionData)
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }, [chapterId, validChapterId])

  useEffect(() => {
    void Promise.resolve().then(loadRevisions)
  }, [loadRevisions])

  const createRevision = async () => {
    setCreating(true)
    setError('')
    try {
      const revision = await creatorApi.createChapterRevision(chapterId)
      navigate(`/studio/chapters/${chapterId}/revisions/${revision.id}`)
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setCreating(false)
    }
  }

  const activeRevisionExists = revisions.some(
    (revision) => revision.status === 'DRAFT' || revision.status === 'PENDING',
  )

  return (
    <CreatorPage
      actions={chapter && (
        <Link className="creator-button" to={`/studio/chapters/${chapter.id}/edit`}>
          Quay lại chapter
        </Link>
      )}
      description="Tạo bản chỉnh sửa riêng cho chapter đã xuất bản; bản đang đọc chỉ đổi sau khi được duyệt."
      eyebrow="Creator Studio"
      title={chapter ? `Lịch sử bản sửa · Chương ${chapter.chapterNumber}` : 'Lịch sử bản sửa'}
    >
      {loading ? (
        <Loading label="Đang tải lịch sử bản sửa..." />
      ) : error && !chapter ? (
        <ErrorMessage message={error} onRetry={() => void loadRevisions()} />
      ) : chapter ? (
        <>
          {error && <CreatorNotice tone="error">{error}</CreatorNotice>}
          {chapter.status !== 'PUBLISHED' && (
            <CreatorNotice>
              Chỉ chapter đã xuất bản mới tạo được bản sửa. Trạng thái hiện tại: {chapter.status}.
            </CreatorNotice>
          )}
          {chapter.status === 'PUBLISHED' && (
            <div className="creator-form__footer">
              <button
                className="creator-button creator-button--primary"
                disabled={creating || activeRevisionExists}
                onClick={() => void createRevision()}
                type="button"
              >
                {creating ? 'Đang tạo bản sửa...' : 'Tạo bản sửa mới'}
              </button>
              {activeRevisionExists && (
                <small>Đã có bản sửa đang chỉnh sửa hoặc chờ duyệt.</small>
              )}
            </div>
          )}
          <section className="creator-panel">
            <div className="creator-panel__heading">
              <h2>Các bản sửa</h2>
              <p>Bản PUBLISHED hiện tại được giữ nguyên cho tới khi moderator duyệt bản mới.</p>
            </div>
            {revisions.length === 0 ? (
              <CreatorEmptyState
                description="Chưa có bản sửa nào cho chapter này."
                title="Chưa có lịch sử bản sửa"
              />
            ) : (
              <div className="creator-list">
                {revisions.map((revision) => (
                  <article className="creator-row" key={revision.id}>
                    <div className="creator-row__body">
                      <h3 className="creator-row__title">
                        Chương {revision.chapterNumber}{revision.title ? ` · ${revision.title}` : ''}
                      </h3>
                      <div className="creator-row__meta">
                        <CreatorStatus value={revision.status} />
                        <span>{revision.pages.length} trang</span>
                        <span>
                          {revision.status === 'DRAFT' ? 'Tạo lúc' : 'Gửi lúc'}{' '}
                          {formatDate(revision.submittedAt)}
                        </span>
                      </div>
                      {revision.rejectReason && (
                        <p className="creator-help">Lý do từ chối: {revision.rejectReason}</p>
                      )}
                    </div>
                    {revision.status === 'DRAFT' && (
                      <div className="creator-row__actions">
                        <Link
                          className="creator-button creator-button--primary"
                          to={`/studio/chapters/${chapter.id}/revisions/${revision.id}`}
                        >
                          Tiếp tục chỉnh sửa
                        </Link>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      ) : (
        <ErrorMessage message="Không tải được thông tin chapter." />
      )}
    </CreatorPage>
  )
}
