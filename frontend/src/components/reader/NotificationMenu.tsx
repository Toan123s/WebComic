import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { getApiErrorMessage } from '../../services/api/apiClient'
import { notificationApi } from '../../services/api/notificationApi'
import type { Notification } from '../../types/social'
import { formatDate } from '../../utils/media'
import './NotificationMenu.css'

export function NotificationMenu() {
  const { isAuthenticated, session } = useAuth()
  const navigate = useNavigate()
  const [unreadCount, setUnreadCount] = useState(0)
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [countError, setCountError] = useState('')

  useEffect(() => {
    let active = true
    if (!isAuthenticated) {
      void Promise.resolve().then(() => {
        if (!active) return
        setUnreadCount(0)
        setNotifications([])
        setOpen(false)
      })
      return () => { active = false }
    }
    const refreshCount = async () => {
      try {
        const count = await notificationApi.getUnreadCount()
        if (active) {
          setUnreadCount(count)
          setCountError('')
        }
      } catch (requestError: unknown) {
        if (active) setCountError(getApiErrorMessage(requestError))
      }
    }
    void refreshCount()
    const timer = window.setInterval(() => void refreshCount(), 60000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [isAuthenticated, session?.userId])

  const toggleMenu = async () => {
    const nextOpen = !open
    setOpen(nextOpen)
    if (!nextOpen) return
    setLoading(true)
    setError('')
    try {
      const page = await notificationApi.list(0, 10)
      setNotifications(page.content)
      setUnreadCount(page.unreadCount)
      setCountError('')
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }

  const markAllRead = async () => {
    setBusy(true)
    setError('')
    try {
      await notificationApi.markAllRead()
      setNotifications((current) => current.map((item) => ({
        ...item,
        readAt: item.readAt ?? new Date().toISOString(),
      })))
      setUnreadCount(0)
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  const openNotification = async (item: Notification) => {
    if (!item.readAt) {
      setBusy(true)
      setError('')
      try {
        const updated = await notificationApi.markRead(item.id)
        setNotifications((current) => current.map((notification) =>
          notification.id === item.id ? updated : notification))
        setUnreadCount((current) => Math.max(0, current - 1))
      } catch (requestError) {
        setError(getApiErrorMessage(requestError))
        setBusy(false)
        return
      }
      setBusy(false)
    }
    setOpen(false)
    navigate(`/read/${item.chapterId}`)
  }

  if (!isAuthenticated) return null

  return (
    <div className="notification-menu">
      <button
        aria-expanded={open}
        aria-label={unreadCount ? `Thông báo, ${unreadCount} chưa đọc` : 'Thông báo'}
        className="topbar-icon-button notification-trigger"
        onClick={() => void toggleMenu()}
        type="button"
      >
        ♧
        {unreadCount > 0 && <span className="notification-count">{unreadCount > 99 ? '99+' : unreadCount}</span>}
      </button>
      {open && (
        <section aria-label="Thông báo" className="notification-popover">
          <header className="notification-popover__header">
            <h2>Thông báo</h2>
            <button
              className="text-button"
              disabled={busy || unreadCount === 0}
              onClick={() => void markAllRead()}
              type="button"
            >
              Đọc tất cả
            </button>
          </header>
          {countError && <p className="notification-error" role="status">Không tải được số thông báo chưa đọc: {countError}</p>}
          {loading ? (
            <p className="notification-state">Đang tải thông báo...</p>
          ) : error ? (
            <p className="notification-error" role="alert">{error}</p>
          ) : notifications.length === 0 ? (
            <p className="notification-state">Bạn chưa có thông báo nào.</p>
          ) : (
            <div className="notification-list">
              {notifications.map((item) => (
                <button
                  className={`notification-item ${item.readAt ? '' : 'is-unread'}`}
                  disabled={busy}
                  key={item.id}
                  onClick={() => void openNotification(item)}
                  type="button"
                >
                  <strong>{item.comicTitle}</strong>
                  <span>{item.chapterTitle || 'Có chương mới được đăng'}</span>
                  <time dateTime={item.createdAt}>{formatDate(item.createdAt)}</time>
                </button>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  )
}
