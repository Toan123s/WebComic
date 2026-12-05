import axios from 'axios'
import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { getApiErrorMessage } from '../../services/api/apiClient'
import { readerAiApi } from '../../services/api/readerAiApi'
import type { ComicSummary } from '../../types/comic'
import type {
  ReaderAiConversation,
  ReaderAiMessage,
} from '../../types/reader-ai'
import './ReaderAiChat.css'

interface ChatEntry extends ReaderAiMessage {
  recommendations?: ComicSummary[]
}

export function ReaderAiChat({ mode = 'reader' }: { mode?: 'reader' | 'creator' }) {
  const { isAuthenticated, session } = useAuth()
  const userId = session?.userId ?? null
  const [messages, setMessages] = useState<ChatEntry[]>([])
  const [conversations, setConversations] = useState<ReaderAiConversation[]>([])
  const [conversationId, setConversationId] = useState<number | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [requiresPlan, setRequiresPlan] = useState(false)
  const [sending, setSending] = useState(false)
  const [loadedForUserId, setLoadedForUserId] = useState<number | null>(null)
  const isHistoryReady = userId !== null && loadedForUserId === userId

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
        setMessages(items.map(({ role, content, recommendations }) => ({
          role,
          content,
          recommendations,
        })))
      })
      .catch((requestError: unknown) => {
        if (active) setError(getApiErrorMessage(requestError))
      })

    return () => { active = false }
  }, [conversationId, loadedForUserId, userId])

  const submitMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const content = message.trim()
    if (!content || sending || !isAuthenticated || !isHistoryReady) return

    setError('')
    setRequiresPlan(false)
    setMessage('')
    setMessages((current) => [...current, { role: 'USER', content }])
    setSending(true)
    try {
      const response = await readerAiApi.chat(content, conversationId)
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
        },
      ])
    } catch (requestError) {
      const status = axios.isAxiosError(requestError)
        ? requestError.response?.status
        : undefined
      if (status === 402) {
        setRequiresPlan(true)
        setError(
          'Chưa tìm thấy gói ComicHub AI hoặc Creator đang hoạt động. Nếu bạn vừa thanh toán, hãy kiểm tra lịch sử giao dịch trước khi thử thanh toán lại.',
        )
      } else if (status === 404 || status === 405) {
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

  const startNewConversation = async () => {
    setError('')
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
      setError('')
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    }
  }

  return (
    <section className="home-side-card assistant-card reader-ai-card">
      <div className="side-card-heading">
        <span className="side-card-icon" aria-hidden="true">✦</span>
        <div><strong>ComicHub AI</strong><small>Trò chuyện và gợi ý truyện</small></div>
      </div>
      {!isAuthenticated ? (
        <div className="reader-ai-login">
          <p>Đăng nhập để trò chuyện và nhận gợi ý từ truyện đã xuất bản trên ComicHub.</p>
          <Link
            className="button button-secondary button-full"
            state={{ from: { pathname: '/' } }}
            to="/login"
          >
            Đăng nhập để bắt đầu
          </Link>
        </div>
      ) : (
        <>
          <div className="reader-ai-conversation-controls">
            <label className="sr-only" htmlFor="reader-ai-conversation">Cuộc trò chuyện</label>
            <select
              id="reader-ai-conversation"
              onChange={(event) => {
                setMessages([])
                setConversationId(event.target.value ? Number(event.target.value) : null)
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
            <button disabled={sending || !isHistoryReady} onClick={startNewConversation} type="button">
              Mới
            </button>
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
            {isHistoryReady && messages.length === 0 && (
              <p className="reader-ai-empty">
                Hỏi về thể loại hoặc nội dung bạn muốn đọc. Mình sẽ gợi ý từ catalog truyện hiện có.
              </p>
            )}
            {(isHistoryReady ? messages : []).map((entry, index) => (
              <div className={`reader-ai-message reader-ai-message--${entry.role.toLowerCase()}`} key={`${index}-${entry.role}`}>
                <p>{entry.content}</p>
                {entry.recommendations && entry.recommendations.length > 0 && (
                  <ul className="reader-ai-recommendations">
                    {entry.recommendations.map((comic) => (
                      <li key={comic.id}>
                        <Link to={`/comics/${comic.id}`}>
                          <strong>{comic.title}</strong>
                          <span>{comic.authorName || 'Tác giả ComicHub'}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
            {sending && <p className="reader-ai-pending" role="status">Đang tìm gợi ý...</p>}
          </div>
          {error && <p className="reader-ai-error" role="alert">{error}</p>}
          {requiresPlan && (
            <Link className="button button-secondary button-full" to="/plans?plan=READER_AI">
              Kiểm tra gói và lịch sử thanh toán
            </Link>
          )}
          <form className="assistant-input reader-ai-form" onSubmit={submitMessage}>
            <label className="sr-only" htmlFor="reader-ai-message">Tin nhắn cho ComicHub AI</label>
            <input
              id="reader-ai-message"
              maxLength={500}
              onChange={(event) => setMessage(event.target.value)}
              placeholder={mode === 'creator' ? 'Tìm truyện tham khảo theo thể loại...' : 'Bạn muốn đọc truyện gì?'}
              value={message}
            />
            <button
              aria-label="Gửi tin nhắn"
              disabled={sending || !message.trim() || !isHistoryReady}
              type="submit"
            >
              ➤
            </button>
          </form>
          <small className="reader-ai-disclaimer">
            {mode === 'creator'
              ? 'Hội thoại được lưu trong tài khoản của bạn; có thể xóa bất cứ lúc nào.'
              : 'Lịch sử chat được lưu trong tài khoản của bạn; dùng “Xóa” để xóa cuộc trò chuyện.'}
          </small>
        </>
      )}
    </section>
  )
}
