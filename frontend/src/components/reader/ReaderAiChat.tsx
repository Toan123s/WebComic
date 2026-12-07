import axios from 'axios'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { getApiErrorMessage } from '../../services/api/apiClient'
import { chapterApi } from '../../services/api/chapterApi'
import { creatorAiApi } from '../../services/api/creatorAiApi'
import { creatorApi } from '../../services/api/creatorApi'
import { readerAiApi } from '../../services/api/readerAiApi'
import { ReaderAiBotIcon } from './ReaderAiBotIcon'
import type { AniListMedia } from '../../types/anilist'
import type { Chapter } from '../../types/chapter'
import type { ComicSummary } from '../../types/comic'
import type {
  ReaderAiConversation,
  ReaderAiMessage,
} from '../../types/reader-ai'
import { formatAniListScore } from '../../utils/wakaCatalog'
import './ReaderAiChat.css'

interface ChatEntry extends ReaderAiMessage {
  recommendations?: ComicSummary[]
  aniListRecommendations?: AniListMedia[]
}

const catalogSuggestions = [
  'Tìm truyện fantasy đã xuất bản có bối cảnh thế giới rộng để tham khảo.',
  'Gợi ý truyện có nhân vật chính phát triển qua nhiều thử thách.',
  'Tìm truyện trinh thám có nhịp kể lôi cuốn trong catalog.',
]

const descriptionReviewSuggestion =
  'Review mô tả truyện này giúp mình: nêu điểm mạnh, điểm chưa rõ và đề xuất chỉnh sửa cụ thể.'
const chapterReviewSuggestion =
  'Review chương này giúp mình: nhận xét mạch truyện, nhịp kể, nhân vật và những điểm nên cải thiện.'

const QUICK_PROMPTS = [
  'Gợi ý truyện nổi bật',
  'Tìm truyện hài hước',
  'Truyện tình cảm nhẹ nhàng',
]

export function ReaderAiChat({
  mode = 'reader',
  variant = 'card',
  onClose,
  onRequireLogin,
}: {
  mode?: 'reader' | 'creator'
  variant?: 'card' | 'popup'
  onClose?: () => void
  onRequireLogin?: () => void
}) {
  const isCreatorMode = mode === 'creator'
  const { isAuthenticated, session } = useAuth()
  const location = useLocation()
  const userId = session?.userId ?? null
  const [messages, setMessages] = useState<ChatEntry[]>([])
  const [conversations, setConversations] = useState<ReaderAiConversation[]>([])
  const [ownedComics, setOwnedComics] = useState<ComicSummary[]>([])
  const [ownedComicsLoadedForUserId, setOwnedComicsLoadedForUserId] = useState<number | null>(null)
  const [chapters, setChapters] = useState<Chapter[]>([])
  const [chaptersLoadedForComicId, setChaptersLoadedForComicId] = useState<number | null>(null)
  const [selectedComicId, setSelectedComicId] = useState<number | null>(null)
  const [selectedChapterId, setSelectedChapterId] = useState<number | null>(null)
  const [conversationId, setConversationId] = useState<number | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [requiresPlan, setRequiresPlan] = useState(false)
  const [sending, setSending] = useState(false)
  const [loadedForUserId, setLoadedForUserId] = useState<number | null>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const isHistoryReady = userId !== null && loadedForUserId === userId
  const currentOwnedComics = ownedComicsLoadedForUserId === userId ? ownedComics : []
  const selectedComic = currentOwnedComics.find((comic) => comic.id === selectedComicId)
  const activeComicId = selectedComic?.id ?? null
  const currentChapters = chaptersLoadedForComicId === activeComicId ? chapters : []
  const selectedChapter = currentChapters.find((chapter) => chapter.id === selectedChapterId)
  const loadingComics = isCreatorMode && userId !== null
    && ownedComicsLoadedForUserId !== userId
  const loadingChapters = activeComicId !== null
    && chaptersLoadedForComicId !== activeComicId

  useEffect(() => {
    let active = true
    if (!isCreatorMode || userId === null) return () => { active = false }

    creatorApi.listMyComics()
      .then((items) => {
        if (active) {
          setOwnedComics(items)
          setOwnedComicsLoadedForUserId(userId)
          setSelectedComicId(null)
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          setOwnedComics([])
          setOwnedComicsLoadedForUserId(userId)
          setError(getApiErrorMessage(requestError))
        }
      })

    return () => { active = false }
  }, [isCreatorMode, userId])

  useEffect(() => {
    let active = true
    if (!isCreatorMode || activeComicId === null) {
      return () => { active = false }
    }

    chapterApi.listByComic(activeComicId)
      .then((items) => {
        if (active) {
          setChapters(items)
          setChaptersLoadedForComicId(activeComicId)
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          setChapters([])
          setChaptersLoadedForComicId(activeComicId)
          setError(getApiErrorMessage(requestError))
        }
      })

    return () => { active = false }
  }, [activeComicId, isCreatorMode])

  useEffect(() => {
    let active = true
    if (userId === null) return () => { active = false }

    readerAiApi.getConversations()
      .then((items) => {
        if (!active) return
        setConversations(items)
        setConversationId(items[0]?.id ?? null)
        setMessages([])
        setLoadedForUserId(userId)
      })
      .catch((requestError: unknown) => {
        if (active) setError(getApiErrorMessage(requestError))
      })

    return () => { active = false }
  }, [userId])

  useEffect(() => {
    let active = true
    if (
      conversationId === null
      || userId === null
      || loadedForUserId !== userId
    ) {
      return () => { active = false }
    }

    readerAiApi.getMessages(conversationId)
      .then((items) => {
        if (!active) return
        setMessages(items.map(({
          role,
          content,
          recommendations,
          aniListRecommendations,
        }) => ({
          role,
          content,
          recommendations,
          aniListRecommendations,
        })))
      })
      .catch((requestError: unknown) => {
        if (active) setError(getApiErrorMessage(requestError))
      })

    return () => { active = false }
  }, [conversationId, loadedForUserId, userId])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages.length, sending])

  const sendMessageContent = async (rawContent: string) => {
    const content = rawContent.trim()
    if (!content || sending || !isAuthenticated || !isHistoryReady) return

    setError('')
    setRequiresPlan(false)
    setMessage('')
    setMessages((current) => [...current, { role: 'USER', content }])
    setSending(true)
    try {
      const response = isCreatorMode && activeComicId !== null
        ? await creatorAiApi.chat(
          content,
          conversationId,
          activeComicId,
          selectedChapterId,
        )
        : await readerAiApi.chat(content, conversationId)
      setConversationId(response.conversationId)
      setConversations((current) => {
        const existing = current.find((item) => item.id === response.conversationId)
        const updated: ReaderAiConversation = {
          id: response.conversationId,
          title: existing?.title ?? content.slice(0, 120),
          createdAt: existing?.createdAt ?? new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }
        return [updated, ...current.filter((item) => item.id !== updated.id)]
      })
      setMessages((current) => [
        ...current,
        {
          role: 'ASSISTANT',
          content: response.reply,
          recommendations: response.recommendations,
          aniListRecommendations: response.aniListRecommendations,
        },
      ])
    } catch (requestError) {
      const status = axios.isAxiosError(requestError)
        ? requestError.response?.status
        : undefined
      if (status === 402) {
        setRequiresPlan(true)
        setError(isCreatorMode && activeComicId !== null
          ? 'Cần gói Creator đang hoạt động để review truyện. Nếu bạn vừa thanh toán, hãy kiểm tra lịch sử giao dịch trước khi thử lại.'
          : isCreatorMode
            ? 'Chưa tìm thấy gói ComicHub AI hoặc Creator đang hoạt động. Nếu bạn vừa thanh toán, hãy kiểm tra lịch sử giao dịch trước khi thử thanh toán lại.'
          : 'Chưa tìm thấy gói ComicHub AI hoặc Creator đang hoạt động. Nếu bạn vừa thanh toán, hãy kiểm tra lịch sử giao dịch trước khi thử thanh toán lại.')
      } else if (
        status === 405
        || (status === 404 && !(isCreatorMode && activeComicId !== null))
      ) {
        setError(
          'Backend đang chạy phiên bản chưa có API chat AI. Hãy khởi động lại backend rồi thử lại.',
        )
      } else {
        setError(getApiErrorMessage(requestError))
      }
      setMessages((current) => current.slice(0, -1))
      setMessage(content)
    } finally {
      setSending(false)
    }
  }

  const submitMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    await sendMessageContent(message)
  }

  const startNewConversation = async () => {
    setError('')
    if (isCreatorMode && activeComicId !== null) {
      setMessages([])
      setConversationId(null)
      setMessage('')
      return
    }

    try {
      const conversation = await readerAiApi.createConversation()
      setConversations((current) => [
        conversation,
        ...current.filter((item) => item.id !== conversation.id),
      ])
      setMessages([])
      setConversationId(conversation.id)
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    }
  }

  const removeConversation = async () => {
    if (conversationId === null || sending) return
    if (!window.confirm('Xóa cuộc trò chuyện này và toàn bộ tin nhắn?')) return

    const deletedId = conversationId
    try {
      await readerAiApi.deleteConversation(deletedId)
      const remaining = conversations.filter((item) => item.id !== deletedId)
      setConversations(remaining)
      setMessages([])
      setConversationId(remaining[0]?.id ?? null)
      if (isCreatorMode) {
        setSelectedComicId(null)
        setSelectedChapterId(null)
      }
      setError('')
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    }
  }

  return (
    <section className={isCreatorMode
      ? 'creator-ai-card'
      : `home-side-card assistant-card reader-ai-card ${
        variant === 'popup' ? 'reader-ai-card--popup' : ''
      }`}
    >
      {isCreatorMode ? (
        <div className="creator-ai-card__heading">
          <span aria-hidden="true">✦</span>
          <div>
            <p>CREATOR STUDIO · REVIEW TÁC PHẨM</p>
            <h2>ComicHub Creator AI</h2>
            <small>Review mô tả/chương của bạn hoặc tìm tác phẩm tham khảo.</small>
          </div>
        </div>
      ) : (
        <div className={`reader-ai-header ${variant === 'popup' ? 'reader-ai-header--popup' : ''}`}>
          {variant === 'popup' ? (
            <div className="reader-ai-popup-brand">
              <ReaderAiBotIcon />
              <div>
                <strong>Trợ lý ComicHub AI</strong>
              </div>
            </div>
          ) : (
            <div className="side-card-heading">
              <span className="side-card-icon" aria-hidden="true">✦</span>
              <div>
                <strong>ComicHub AI</strong>
                <small>Trợ lý gợi ý truyện thông minh</small>
              </div>
            </div>
          )}
          {variant === 'popup' && (
            <div className="reader-ai-header-actions">
              <button
                aria-label="Bắt đầu cuộc trò chuyện mới"
                className="reader-ai-header-action"
                disabled={sending || !isAuthenticated || !isHistoryReady}
                onClick={startNewConversation}
                title="Cuộc trò chuyện mới"
                type="button"
              >
                <svg aria-hidden="true" fill="none" viewBox="0 0 24 24">
                  <path
                    d="M20 11a8 8 0 1 0 1.4 4.7M20 4v7h-7"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.8"
                  />
                </svg>
              </button>
              {onClose && (
                <button
                  aria-label="Thu gọn Trợ lý ComicHub AI"
                  className="reader-ai-close reader-ai-close--popup"
                  onClick={onClose}
                  type="button"
                >
                  <svg aria-hidden="true" fill="none" viewBox="0 0 24 24">
                    <path
                      d="m6 9 6 6 6-6"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                    />
                  </svg>
                </button>
              )}
            </div>
          )}
          {variant !== 'popup' && onClose && (
            <button
              aria-label="Đóng Trợ lý ComicHub AI"
              className="reader-ai-close"
              onClick={onClose}
              type="button"
            >
              ×
            </button>
          )}
        </div>
      )}
      {!isAuthenticated ? (
        <div className={isCreatorMode ? 'creator-ai-login' : 'reader-ai-login'}>
          {variant === 'popup' && <ReaderAiBotIcon className="reader-ai-bot-icon--welcome" />}
          {variant === 'popup' && <h2 className="reader-ai-popup-greeting">Xin chào!</h2>}
          <p>
            {isCreatorMode
              ? 'Đăng nhập tài khoản Creator để review mô tả và nội dung truyện của bạn.'
              : variant === 'popup'
                ? 'Mình có thể giúp bạn khám phá những bộ truyện hợp gu. Chọn gợi ý bên dưới để bắt đầu.'
                : 'Đăng nhập để trò chuyện và nhận gợi ý truyện phù hợp gu đọc của bạn.'}
          </p>
          {variant === 'popup' && (
            <div aria-label="Gợi ý câu hỏi" className="reader-ai-quick-prompts">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  className="reader-ai-quick-chip"
                  key={prompt}
                  onClick={() => onRequireLogin?.()}
                  type="button"
                >
                  {prompt}
                </button>
              ))}
            </div>
          )}
          {onRequireLogin ? (
            <button
              className="button button-primary button-full"
              onClick={onRequireLogin}
              type="button"
            >
              Đăng nhập để bắt đầu
            </button>
          ) : (
            <Link
              className="button button-primary button-full"
              state={{ from: { pathname: location.pathname } }}
              to="/login"
            >
              Đăng nhập để bắt đầu
            </Link>
          )}
        </div>
      ) : (
        <>
          {isCreatorMode && (
            <div className="creator-ai-context">
              <label htmlFor="creator-ai-comic">Chọn phạm vi</label>
              <select
                disabled={loadingComics || sending}
                id="creator-ai-comic"
                onChange={(event) => {
                  const nextComicId = event.target.value ? Number(event.target.value) : null
                  setSelectedComicId(nextComicId)
                  setSelectedChapterId(null)
                  setChapters([])
                  setChaptersLoadedForComicId(null)
                  setConversationId(null)
                  setMessages([])
                  setMessage('')
                  setError('')
                }}
                value={selectedComicId ?? ''}
              >
                <option value="">
                  {loadingComics ? 'Đang tải truyện của bạn...' : 'Tìm truyện đã xuất bản trên ComicHub'}
                </option>
                {currentOwnedComics.map((comic) => (
                  <option key={comic.id} value={comic.id}>{comic.title}</option>
                ))}
              </select>
              {activeComicId !== null && (
                <>
                  <label htmlFor="creator-ai-chapter">Nội dung để review</label>
                  <select
                    disabled={loadingChapters || sending}
                    id="creator-ai-chapter"
                    onChange={(event) => {
                      setSelectedChapterId(event.target.value ? Number(event.target.value) : null)
                      setConversationId(null)
                      setMessages([])
                      setMessage('')
                      setError('')
                    }}
                    value={selectedChapterId ?? ''}
                  >
                    <option value="">Mô tả truyện</option>
                    {currentChapters.map((chapter) => (
                      <option
                        disabled={chapter.pageCount === 0}
                        key={chapter.id}
                        value={chapter.id}
                      >
                        Chương {chapter.chapterNumber}{chapter.title ? ` · ${chapter.title}` : ''}
                        {chapter.pageCount === 0 ? ' (chưa có trang)' : ''}
                      </option>
                    ))}
                  </select>
                  <small className="creator-ai-context__note">
                    {selectedChapterId === null
                      ? 'AI sẽ phân tích phần mô tả hiện tại của truyện.'
                      : 'AI đọc tối đa 8 trang tiêu biểu; chương dài sẽ được lấy mẫu rải đều.'}
                  </small>
                </>
              )}
            </div>
          )}
          <div className="reader-ai-conversation-controls">
            <label
              className="sr-only"
              htmlFor={`${mode}-ai-conversation-${variant}`}
            >
              Cuộc trò chuyện
            </label>
            <select
              id={`${mode}-ai-conversation-${variant}`}
              onChange={(event) => {
                setMessages([])
                setConversationId(event.target.value ? Number(event.target.value) : null)
                if (isCreatorMode) {
                  setSelectedComicId(null)
                  setSelectedChapterId(null)
                }
              }}
              value={isHistoryReady ? conversationId ?? '' : ''}
            >
              <option value="">Cuộc trò chuyện mới</option>
              {(isHistoryReady ? conversations : []).map((conversation) => (
                <option key={conversation.id} value={conversation.id}>
                  {conversation.title}
                </option>
              ))}
            </select>
            {variant !== 'popup' && (
              <button disabled={sending || !isHistoryReady} onClick={startNewConversation} type="button">
                Mới
              </button>
            )}
            <button
              disabled={conversationId === null || sending || !isHistoryReady}
              onClick={removeConversation}
              type="button"
            >
              Xóa
            </button>
          </div>

          <div aria-live="polite" aria-busy={sending} className="reader-ai-messages" role="log">
            {!isHistoryReady && (
              <p className="reader-ai-pending" role="status">Đang tải lịch sử...</p>
            )}
            {isHistoryReady && messages.length === 0 && (isCreatorMode ? (
              <>
                <p className="reader-ai-empty">
                  {activeComicId === null
                    ? 'Tìm cảm hứng từ truyện đã xuất bản, hoặc chọn tác phẩm của bạn ở trên để AI review mô tả hay một chương.'
                    : selectedChapterId === null
                      ? 'Hỏi về điểm mạnh, phần chưa rõ hoặc cách cải thiện mô tả của truyện đã chọn.'
                      : 'Yêu cầu review nội dung chương đã chọn; AI sẽ phân tích các trang mẫu và nêu giới hạn phạm vi.'}
                </p>
                <div aria-label="Gợi ý câu hỏi sáng tác" className="creator-ai-starters">
                  {(activeComicId === null
                    ? catalogSuggestions
                    : selectedChapterId === null
                      ? [descriptionReviewSuggestion]
                      : [chapterReviewSuggestion]
                  ).map((suggestion) => (
                    <button
                      key={suggestion}
                      onClick={() => setMessage(suggestion)}
                      type="button"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <div className={`reader-ai-welcome ${variant === 'popup' ? 'reader-ai-welcome--popup' : ''}`}>
                {variant === 'popup' && <ReaderAiBotIcon className="reader-ai-bot-icon--welcome" />}
                {variant === 'popup' && <h2 className="reader-ai-popup-greeting">Xin chào!</h2>}
                <p className="reader-ai-empty">
                  {variant === 'popup'
                    ? 'Hãy chọn một gợi ý hoặc cho mình biết bạn muốn đọc thể loại nào.'
                    : 'Chào bạn! Hãy nhập thể loại, nội dung yêu thích hoặc chọn nhanh bên dưới để AI gợi ý truyện cho bạn.'}
                </p>
                <div className="reader-ai-quick-prompts">
                  {QUICK_PROMPTS.map((prompt) => (
                    <button
                      className="reader-ai-quick-chip"
                      disabled={sending}
                      key={prompt}
                      onClick={() => void sendMessageContent(prompt)}
                      type="button"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            {(isHistoryReady ? messages : []).map((entry, index) => (
              <div className={`reader-ai-message reader-ai-message--${entry.role.toLowerCase()}`} key={`${index}-${entry.role}`}>
                <p>{entry.content}</p>
                {entry.recommendations && entry.recommendations.length > 0 && (
                  <ul className="reader-ai-recommendations">
                    {entry.recommendations.map((comic) => (
                      <li key={comic.id}>
                        <Link onClick={onClose} to={`/comics/${comic.id}`}>
                          <strong>{comic.title}</strong>
                          <span>{comic.authorName || 'Tác giả ComicHub'}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
                {entry.aniListRecommendations && entry.aniListRecommendations.length > 0 && (
                  <ul className="reader-ai-recommendations">
                    {entry.aniListRecommendations.map((media) => {
                      const hasScore = media.averageScore !== null && media.averageScore > 0
                      const scoreText = hasScore ? formatAniListScore(media.averageScore) : ''
                      const metaParts = [
                        media.authors[0] || 'AniList',
                        media.genres.slice(0, 2).join(' · '),
                        scoreText ? `★ ${scoreText}` : '',
                      ].filter(Boolean)
                      return (
                        <li key={`anilist-${media.id}`}>
                          <Link
                            className="reader-ai-recommendation--media"
                            onClick={onClose}
                            to={`/anilist/${media.id}`}
                          >
                            {media.coverUrl && (
                              <img
                                alt={media.title}
                                className="reader-ai-recommendation-thumb"
                                loading="lazy"
                                src={media.coverUrl}
                              />
                            )}
                            <span className="reader-ai-recommendation-meta">
                              <strong>{media.title}</strong>
                              <span>{metaParts.join(' • ')}</span>
                            </span>
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            ))}
            {sending && (
              <p className="reader-ai-pending" role="status">
                {isCreatorMode && activeComicId !== null
                  ? selectedChapter
                    ? `Đang đọc tối đa 8 trang tiêu biểu của chương ${selectedChapter.chapterNumber}...`
                    : `Đang phân tích mô tả “${selectedComic?.title ?? 'truyện đã chọn'}”...`
                  : isCreatorMode
                    ? 'Đang tìm truyện tham khảo...'
                    : 'Đang tìm gợi ý...'}
              </p>
            )}
            <div ref={messagesEndRef} />
          </div>

          {error && <p className="reader-ai-error" role="alert">{error}</p>}
          {requiresPlan && (
            <Link
              className="button button-secondary button-full"
              onClick={isCreatorMode ? undefined : onClose}
              to={isCreatorMode ? '/creator/plans?plan=CREATOR' : '/plans?plan=READER_AI'}
            >
              {isCreatorMode
                ? 'Kiểm tra gói Creator và lịch sử thanh toán'
                : 'Kiểm tra gói và lịch sử thanh toán'}
            </Link>
          )}
          <form className="assistant-input reader-ai-form" onSubmit={submitMessage}>
            <label
              className="sr-only"
              htmlFor={`${mode}-ai-message-${variant}`}
            >
              Tin nhắn cho ComicHub AI
            </label>
            <input
              id={`${mode}-ai-message-${variant}`}
              maxLength={500}
              onChange={(event) => setMessage(event.target.value)}
              placeholder={isCreatorMode
                ? activeComicId !== null
                  ? selectedChapterId === null
                    ? 'Bạn muốn AI review điểm nào trong mô tả?'
                    : 'Bạn muốn AI review điều gì trong chương này?'
                  : 'Bạn muốn tìm cảm hứng từ thể loại, chủ đề nào?'
                : 'Nhập câu hỏi cho ComicHub AI...'}
              value={message}
            />
            <button
              aria-label="Gửi tin nhắn"
              className="reader-ai-send-btn"
              disabled={sending || !message.trim() || !isHistoryReady}
              type="submit"
            >
              ➤
            </button>
          </form>
          <small className={isCreatorMode
            ? 'creator-ai-disclaimer'
            : 'reader-ai-disclaimer'}
          >
            {isCreatorMode
              ? activeComicId === null
                ? 'Chế độ tham khảo chỉ tìm trong truyện đã xuất bản. Hội thoại được lưu trong tài khoản của bạn.'
                : 'Nội dung review chỉ được lấy từ truyện của bạn. Tối đa 8 trang mẫu được gửi tới nhà cung cấp AI đã cấu hình.'
              : variant === 'popup'
                ? 'Lịch sử chat được lưu trong tài khoản. Gợi ý AI có thể chưa chính xác; hãy kiểm tra lại thông tin.'
                : 'Lịch sử chat được lưu trong tài khoản của bạn; dùng “Xóa” để xóa cuộc trò chuyện.'}
          </small>
        </>
      )}
    </section>
  )
}
