import { NavLink, Outlet, Link, useLocation, useNavigate } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { useAuth } from '../hooks/useAuth'
import { getApiErrorMessage } from '../services/api/apiClient'
import { subscriptionApi } from '../services/api/subscriptionApi'
import type { SubscriptionOverview } from '../types/subscription'
import { DEFAULT_AVATAR_URL, resolveMediaUrl } from '../utils/media'
import './WorkspaceLayout.css'

type WorkspaceKind = 'creator' | 'admin'

const navigation: Record<WorkspaceKind, Array<{ to: string; label: string; end?: boolean; icon: string }>> = {
  creator: [
    { to: '/studio', label: 'Tổng quan', end: true, icon: '▦' },
    { to: '/studio/comics', label: 'Truyện của tôi', icon: '▣' },
    { to: '/studio/chapters', label: 'Quản lý chương', icon: '▤' },
    { to: '/studio/plans', label: 'Gói Creator', icon: '◇' },
    { to: '/studio/profile', label: 'Hồ sơ tác giả', icon: '◎' },
    { to: '/studio/ai', label: 'Trợ lý sáng tác', icon: '✳' },
  ],
  admin: [
    { to: '/admin', label: 'Tổng quan', end: true, icon: '▦' },
    { to: '/admin/comics', label: 'Kiểm duyệt nội dung', icon: '▣' },
    { to: '/admin/comments', label: 'Bình luận', icon: '▤' },
    { to: '/admin/reports', label: 'Báo cáo', icon: '⚑' },
    { to: '/admin/users', label: 'Người dùng', icon: '♙' },
    { to: '/admin/categories', label: 'Thể loại', icon: '◇' },
    { to: '/admin/roles', label: 'Vai trò & phân quyền', icon: '⬡' },
    { to: '/admin/logs', label: 'Nhật ký kiểm duyệt', icon: '◷' },
    { to: '/admin/profile', label: 'Hồ sơ quản trị', icon: '◎' },
  ],
}

const headings: Record<WorkspaceKind, { label: string; subtitle: string }> = {
  creator: { label: 'Creator Studio', subtitle: 'Không gian sáng tác ComicHub' },
  admin: { label: 'Quản trị', subtitle: 'Bảng điều khiển ComicHub' },
}

export function WorkspaceLayout({ kind }: { kind: WorkspaceKind }) {
  const { session, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [logoutError, setLogoutError] = useState('')
  const [creatorSubscription, setCreatorSubscription] = useState<SubscriptionOverview | null>(null)
  const [subscriptionError, setSubscriptionError] = useState('')
  const currentHeading = headings[kind]
  const currentPath = location.pathname
  const isAdmin = kind === 'admin'
  const isModerator = session?.roles.includes('MODERATOR') ?? false
  const visibleNavigation = isAdmin && isModerator && !session?.roles.includes('ADMIN')
    ? navigation.admin.filter((item) => ['/admin/comics', '/admin/comments', '/admin/reports'].includes(item.to))
    : navigation[kind]
  const activeNavigation = visibleNavigation
    .filter((item) => currentPath === item.to || (!item.end && currentPath.startsWith(`${item.to}/`)))
    .sort((left, right) => right.to.length - left.to.length)[0]

  useEffect(() => {
    if (kind !== 'creator') return
    let active = true
    subscriptionApi.getMine()
      .then((overview) => {
        if (active) setCreatorSubscription(overview)
      })
      .catch((error: unknown) => {
        if (active) setSubscriptionError(getApiErrorMessage(error))
      })
    return () => { active = false }
  }, [kind])

  const handleLogout = async () => {
    setLogoutError('')
    try {
      await logout()
      navigate('/login')
    } catch (error) {
      setLogoutError(getApiErrorMessage(error))
    }
  }

  return (
    <div className={`workspace-shell workspace-shell--${kind}`}>
      <aside className="workspace-sidebar">
        <Link aria-label="ComicHub" className="workspace-brand" to={isAdmin ? '/admin' : '/studio'}>
          <span className="brand-mark">C</span>
          <span>ComicHub<small>{currentHeading.label}</small></span>
        </Link>
        <p className="workspace-sidebar-caption">{isAdmin ? 'KHÔNG GIAN QUẢN TRỊ' : currentHeading.subtitle}</p>
        <nav aria-label={`${currentHeading.label} navigation`} className="workspace-nav">
          {visibleNavigation.map((item) => (
            <NavLink
              className={({ isActive }) => `workspace-nav-link ${isActive ? 'is-active' : ''}`}
              end={item.end}
              key={item.to}
              to={item.to}
            >
              <span aria-hidden="true" className="workspace-nav-icon">{item.icon}</span>
              {item.label}
            </NavLink>
          ))}
        </nav>
        {isAdmin && (
          <div className="workspace-sidebar-note">
            <span className="workspace-sidebar-note__dot" />
            <span><strong>Khu vực quản trị</strong><small>Quyền truy cập được xác thực bởi máy chủ.</small></span>
          </div>
        )}
        {kind === 'creator' && (
          <Link className="workspace-reader-link" to="/studio/plans">Quản lý gói Creator</Link>
        )}
      </aside>

      <div className="workspace-main">
        <header className="workspace-topbar">
          {isAdmin ? (
            <div className="workspace-breadcrumb">
              <Link to="/admin">Trang quản trị</Link>
              <span aria-hidden="true">/</span>
              <strong>{activeNavigation?.label ?? currentHeading.subtitle}</strong>
            </div>
          ) : (
            <div className="workspace-breadcrumb">
              <Link to="/studio">Creator Studio</Link>
              <span aria-hidden="true">/</span>
              <strong>{activeNavigation?.label ?? currentHeading.subtitle}</strong>
            </div>
          )}
          <div className="workspace-account">
            <span className="workspace-avatar" aria-hidden="true">
              <img
                alt=""
                onError={(event) => { event.currentTarget.hidden = true }}
                src={resolveMediaUrl(session?.avatarUrl) ?? DEFAULT_AVATAR_URL}
              />
            </span>
            <span className="workspace-account-details">
              <span className="workspace-account-name">{session?.displayName || session?.username || 'Tài khoản'}</span>
              {isAdmin && <small className="workspace-account-role">{isModerator && !session?.roles.includes('ADMIN') ? 'Điều hành nội dung' : 'Tài khoản quản trị'}</small>}
            </span>
            <button className="text-button" onClick={handleLogout} type="button">Đăng xuất</button>
          </div>
        </header>
        {logoutError && <p className="inline-notice" role="alert">Không thể hoàn tất đăng xuất: {logoutError}</p>}
        {kind === 'creator' && subscriptionError && (
          <p className="inline-notice" role="alert">
            Không thể tải trạng thái gói Creator: {subscriptionError}
          </p>
        )}
        {kind === 'creator' && creatorSubscription && !creatorSubscription.creatorAccessActive && (
          <aside className="workspace-subscription-notice" role="status">
            <span>Gói Creator chưa hoạt động. Bạn vẫn có thể xem Studio và gia hạn; thao tác sáng tác đang tạm khóa.</span>
            <Link to="/studio/plans">Gia hạn gói Creator</Link>
          </aside>
        )}
        <div className="workspace-content">
          <Outlet />
        </div>
      </div>
    </div>
  )
}
