import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { getApiErrorMessage } from '../services/api/apiClient'
import { NotificationMenu } from '../components/reader/NotificationMenu'
import { ReaderAiChat } from '../components/reader/ReaderAiChat'
import { SubscriptionNotice } from '../components/reader/SubscriptionNotice'
import { resolveMediaUrl } from '../utils/media'
import { LoginPage } from '../pages/auth/LoginPage'
import { RegisterPage } from '../pages/auth/RegisterPage'

const navigation = [
  { to: '/', label: 'Khám phá', end: true },
  { to: '/updates', label: 'Mới cập nhật' },
  { to: '/search', label: 'Thể loại' },
  { to: '/anilist', label: 'AniList' },
]

export function ReaderLayout() {
  const { session, isAuthenticated, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [logoutError, setLogoutError] = useState('')
  const [authDialog, setAuthDialog] = useState<'login' | 'register' | null>(null)
  const [aiOpen, setAiOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const isLibraryActive = ['/reader/bookmarks', '/reader/following', '/reader/history']
    .includes(location.pathname)
  const isReading = location.pathname.startsWith('/read/')

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24)
    const onOpenAi = () => setAiOpen(true)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('comichub:open-ai', onOpenAi)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('comichub:open-ai', onOpenAi)
    }
  }, [])

  const handleLogout = async () => {
    setLogoutError('')
    try {
      await logout()
      navigate('/')
    } catch (error) {
      setLogoutError(getApiErrorMessage(error))
      navigate('/')
    }
  }

  return (
    <div className={`reader-shell ${isReading ? 'reader-shell-reading' : ''}`}>
      <div className="reader-main">
        {!isReading && (
          <header className={`reader-topbar ${scrolled ? 'is-scrolled' : ''}`}>
            <Link aria-label="ComicHub trang chủ" className="brand waka-brand" to="/">
              <span className="waka-wordmark">COMICHUB</span>
            </Link>
            <nav className="reader-nav" aria-label="Điều hướng chính">
              {navigation.map((item) => (
                <NavLink
                  className={({ isActive }) => `reader-nav-link ${isActive ? 'is-active' : ''}`}
                  end={item.end}
                  key={item.to}
                  to={item.to}
                >
                  {item.label}
                </NavLink>
              ))}
              <Link
                className={`reader-nav-link ${location.pathname === '/' && location.hash === '#popular' ? 'is-active' : ''}`}
                to="/#popular"
              >
                Truyện nổi bật
              </Link>
              <NavLink
                className={({ isActive }) => `reader-nav-link ${isActive ? 'is-active' : ''}`}
                to="/creator/plans"
              >
                Dành cho tác giả
              </NavLink>
              <details
                className={`reader-more-menu ${isLibraryActive ? 'is-active' : ''}`}
                onClick={(event) => {
                  if (event.target instanceof HTMLAnchorElement) event.currentTarget.open = false
                }}
              >
                <summary className="reader-nav-link reader-more-trigger">
                  Thư viện <span aria-hidden="true">⌄</span>
                </summary>
                <div className="reader-more-dropdown">
                  <NavLink className="reader-more-link" to="/reader/bookmarks">Tủ truyện</NavLink>
                  <NavLink className="reader-more-link" to="/reader/following">Đang theo dõi</NavLink>
                  <NavLink className="reader-more-link" to="/reader/history">Lịch sử đọc</NavLink>
                </div>
              </details>
            </nav>
            <div className="topbar-actions">
              <Link aria-label="Tìm kiếm truyện" className="topbar-icon-button search-icon-link" to="/search" title="Tìm kiếm truyện">
                <svg aria-hidden="true" fill="none" viewBox="0 0 24 24">
                  <circle cx="10.8" cy="10.8" r="6.8" />
                  <path d="m16 16 4.2 4.2" />
                </svg>
              </Link>
              <Link aria-label="Gói thành viên" className="button button-membership" to="/plans">
                <span aria-hidden="true">♛</span><span>Gói cước</span>
              </Link>
            </div>
            <div className="topbar-account">
              <NotificationMenu />
              {isAuthenticated && session ? (
                <>
                  <Link aria-label="Hồ sơ cá nhân" className="account-link" to="/reader/profile">
                    <span className="avatar-bubble">
                      {session.avatarUrl ? (
                        <img
                          alt=""
                          onError={(event) => { event.currentTarget.hidden = true }}
                          src={resolveMediaUrl(session.avatarUrl) ?? undefined}
                        />
                      ) : (
                        (session.displayName || session.username).slice(0, 1).toUpperCase()
                      )}
                    </span>
                    <span className="account-name">{session.displayName || session.username}</span>
                  </Link>
                  <button aria-label="Đăng xuất" className="text-button logout-button" onClick={handleLogout} type="button">
                    Đăng xuất
                  </button>
                </>
              ) : (
                <>
                  <button className="button button-secondary button-small" onClick={() => setAuthDialog('register')} type="button">
                    Đăng ký
                  </button>
                  <button className="button button-primary button-small" onClick={() => setAuthDialog('login')} type="button">
                    Đăng nhập
                  </button>
                </>
              )}
            </div>
          </header>
        )}
        {logoutError && <p className="inline-notice" role="status">{logoutError}</p>}
        {!isReading && <SubscriptionNotice />}
        <Outlet />
        {!isReading && (
          <footer className="reader-footer waka-footer">
            <div className="waka-footer-grid">
              <div className="waka-footer-brand">
                <Link className="brand waka-brand" to="/">
                  <span className="waka-wordmark">COMICHUB</span>
                </Link>
                <p className="waka-footer-tagline">Nền tảng đọc &amp; xuất bản truyện tranh trực tuyến</p>
                <div className="waka-footer-contact">
                  <span>Đọc mọi lúc, mọi nơi</span>
                  <span>Quản lý tủ truyện &amp; theo dõi chương mới</span>
                </div>
                <div className="waka-footer-qr-row">
                  <div className="waka-footer-qr">
                    <img alt="Mã QR ComicHub" src="/comichub-login-qr.png" />
                  </div>
                  <div className="waka-footer-badges">
                    <Link className="waka-footer-badge" to="/updates">Truyện mới</Link>
                    <Link className="waka-footer-badge" to="/plans">Gói ComicHub AI</Link>
                  </div>
                </div>
              </div>

              <div className="waka-footer-col">
                <h3>Khám phá</h3>
                <Link to="/">Trang chủ</Link>
                <Link to="/updates">Chương mới cập nhật</Link>
                <Link to="/search">Tìm kiếm &amp; Thể loại</Link>
                <Link to="/anilist">Thư viện AniList</Link>
              </div>

              <div className="waka-footer-col">
                <h3>Thư viện cá nhân</h3>
                <Link to="/reader/bookmarks">Tủ truyện đã lưu</Link>
                <Link to="/reader/following">Đang theo dõi</Link>
                <Link to="/reader/history">Lịch sử đọc</Link>
                <Link to="/reader/profile">Hồ sơ tài khoản</Link>
              </div>

              <div className="waka-footer-col">
                <h3>Dịch vụ &amp; Tác giả</h3>
                <Link to="/plans">Gói ComicHub AI</Link>
                <Link to="/creator/plans">Gói Creator Studio</Link>
                <Link to="/register/creator">Đăng ký tác giả</Link>
              </div>

              <div className="waka-footer-col">
                <h3>Thông tin hữu ích</h3>
                <Link to="/terms">Thỏa thuận sử dụng</Link>
                <Link to="/privacy">Chính sách bảo mật</Link>
                <Link to="/forgot-password">Khôi phục mật khẩu</Link>
              </div>
            </div>

            <div className="waka-footer-bottom">
              <p>© {new Date().getFullYear()} ComicHub Platform. Thiết kế giao diện đọc truyện trực tuyến — giữ nguyên toàn bộ chức năng và trải nghiệm cá nhân hóa của bạn.</p>
            </div>
          </footer>
        )}
      </div>
      {authDialog === 'login' && (
        <LoginPage
          onClose={() => setAuthDialog(null)}
          onSwitchToRegister={() => setAuthDialog('register')}
        />
      )}
      {authDialog === 'register' && (
        <RegisterPage
          onClose={() => setAuthDialog(null)}
          onSwitchToLogin={() => setAuthDialog('login')}
        />
      )}
      {!isReading && (
        <div className="waka-ai-widget">
          {aiOpen && (
            <div aria-label="Cửa sổ Trợ lý ComicHub AI" className="waka-ai-popup" role="dialog">
              <ReaderAiChat
                onClose={() => setAiOpen(false)}
                onRequireLogin={() => {
                  setAiOpen(false)
                  setAuthDialog('login')
                }}
                variant="popup"
              />
            </div>
          )}
          <button
            aria-expanded={aiOpen}
            aria-label={aiOpen ? 'Thu gọn Trợ lý ComicHub AI' : 'Mở Trợ lý ComicHub AI'}
            className={`waka-floating-ai ${aiOpen ? 'is-open' : ''}`}
            onClick={() => setAiOpen((open) => !open)}
            type="button"
          >
            <span aria-hidden="true" className="waka-floating-ai-icon">✦</span>
            <span>{aiOpen ? 'Đóng AI' : 'Hỗ trợ AI'}</span>
          </button>
        </div>
      )}
    </div>
  )
}
