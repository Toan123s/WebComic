import axios from 'axios'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { getApiErrorMessage } from '../../services/api/apiClient'
import { readerAiApi } from '../../services/api/readerAiApi'
import type { ComicSummary } from '../../types/comic'
import type { ReaderAiMessage } from '../../types/reader-ai'
import './ReaderAiChat.css'

interface ChatEntry extends ReaderAiMessage {
  recommendations?: ComicSummary[]
}

export function ReaderAiChat({ mode = 'reader' }: { mode?: 'reader' | 'creator' }) {
  const { isAuthenticated } = useAuth()
  const [messages, setMessages] = useState<ChatEntry[]>([])
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [requiresPlan, setRequiresPlan] = useState(false)
  const [sending, setSending] = useState(false)

  const submitMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const content = message.trim()
    if (!content || sending || !isAuthenticated) return

    setError('')
    setRequiresPlan(false)
    setMessage('')
    setMessages((current) => [...current, { role: 'USER', content }])
    setSending(true)
    try {
      const history = messages.slice(-8).map(({ role, content: text }) => ({
        role,
        content: text,
      }))
      const response = await readerAiApi.chat(content, history)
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
        setError('Gói ComicHub AI hoặc Creator đang hết hạn.')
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
          <div aria-live="polite" className="reader-ai-messages" role="log">
            {messages.length === 0 && (
              <p className="reader-ai-empty">
                Hỏi về thể loại hoặc nội dung bạn muốn đọc. Mình sẽ gợi ý từ catalog truyện hiện có.
              </p>
            )}
            {messages.map((entry, index) => (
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
              Xem gói và gia hạn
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
            <button aria-label="Gửi tin nhắn" disabled={sending || !message.trim()} type="submit">➤</button>
          </form>
          <small className="reader-ai-disclaimer">
            {mode === 'creator'
              ? 'Trợ lý hiện gợi ý truyện tham khảo từ catalog; hội thoại không được lưu.'
              : 'Gợi ý dựa trên nội dung truyện đã xuất bản; hội thoại không được lưu.'}
          </small>
        </>
      )}
    </section>
  )
}
