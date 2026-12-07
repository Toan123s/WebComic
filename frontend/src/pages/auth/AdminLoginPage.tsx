import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { getApiErrorMessage } from '../../services/api/apiClient'
import { canAccessPath, getRoleHomePath } from '../../utils/authRoutes'

function getAdminDestination(state: unknown, roles: readonly string[]): string {
  const fallback = getRoleHomePath(roles)
  if (!state || typeof state !== 'object' || !('from' in state)) return fallback

  const from = state.from
  if (
    !from
    || typeof from !== 'object'
    || !('pathname' in from)
    || typeof from.pathname !== 'string'
    || !from.pathname.startsWith('/admin')
    || !canAccessPath(from.pathname, roles)
  ) return fallback

  const search = 'search' in from && typeof from.search === 'string' ? from.search : ''
  return `${from.pathname}${search}`
}

export function AdminLoginPage() {
  const { isAuthenticated, login, session } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [usernameOrEmail, setUsernameOrEmail] = useState('')
  const [password, setPassword] = useState('')
  const [rememberLogin, setRememberLogin] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (isAuthenticated && session && canAccessPath('/admin/comics', session.roles)) {
    return <Navigate replace to={getAdminDestination(location.state, session.roles)} />
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const newSession = await login(
        { usernameOrEmail: usernameOrEmail.trim(), password },
        rememberLogin,
      )
      if (!canAccessPath('/admin/comics', newSession.roles)) {
        setError('Tài khoản này chưa được cấp quyền truy cập khu vực quản trị.')
        return
      }
      navigate(getAdminDestination(location.state, newSession.roles), { replace: true })
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="admin-login-page">
      <div aria-hidden="true" className="admin-login-orb admin-login-orb--primary" />
      <div aria-hidden="true" className="admin-login-orb admin-login-orb--secondary" />
      <div className="admin-login-shell">
        <Link aria-label="ComicHub trang chủ" className="admin-login-brand" to="/">
          <span aria-hidden="true" className="admin-login-brand-mark">C</span>
          <span className="admin-login-brand-copy">
            <strong>COMICHUB</strong>
            <small>ADMINISTRATION</small>
          </span>
        </Link>

        <section aria-labelledby="admin-login-title" className="admin-login-card">
          <div className="admin-login-icon" aria-hidden="true">
            <svg fill="none" viewBox="0 0 24 24">
              <path d="M12 3 19 6v5c0 4.5-2.8 7.8-7 10-4.2-2.2-7-5.5-7-10V6l7-3Z" />
              <path d="m9 12 2 2 4-4" />
            </svg>
          </div>
          <p className="admin-login-eyebrow">CỔNG QUẢN TRỊ BẢO MẬT</p>
          <h1 id="admin-login-title">Đăng nhập quản trị</h1>
          <p className="admin-login-intro">
            Dành cho tài khoản Admin và Moderator được cấp quyền. Mọi quyền truy cập vẫn được xác minh bởi máy chủ.
          </p>

          <form className="admin-login-form" onSubmit={handleSubmit}>
            <label>
              Email hoặc tên đăng nhập
              <input
                autoComplete="username"
                autoFocus
                onChange={(event) => setUsernameOrEmail(event.target.value)}
                placeholder="Nhập tài khoản quản trị"
                required
                value={usernameOrEmail}
              />
            </label>
            <label>
              Mật khẩu
              <span className="admin-login-password">
                <input
                  autoComplete="current-password"
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Nhập mật khẩu"
                  required
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                />
                <button
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  onClick={() => setShowPassword((visible) => !visible)}
                  type="button"
                >
                  <svg aria-hidden="true" fill="none" viewBox="0 0 24 24">
                    <path d="M2.5 12s3.4-6 9.5-6 9.5 6 9.5 6-3.4 6-9.5 6-9.5-6-9.5-6Z" />
                    <circle cx="12" cy="12" r="2.8" />
                    {showPassword && <path d="m4 4 16 16" />}
                  </svg>
                </button>
              </span>
            </label>

            {error && <p className="form-error" role="alert">{error}</p>}

            <div className="admin-login-options">
              <label className="admin-login-remember">
                <input
                  checked={rememberLogin}
                  onChange={(event) => setRememberLogin(event.target.checked)}
                  type="checkbox"
                />
                Ghi nhớ phiên đăng nhập
              </label>
              <Link to="/forgot-password">Quên mật khẩu?</Link>
            </div>

            <button className="button button-primary button-full" disabled={submitting} type="submit">
              {submitting ? 'Đang xác thực...' : <>Đăng nhập an toàn <span aria-hidden="true">→</span></>}
            </button>
          </form>

          <div className="admin-login-security-note">
            <span aria-hidden="true">●</span>
            Tài khoản Reader/Creator không thể truy cập chức năng quản trị.
          </div>
        </section>

        <footer className="admin-login-footer">
          <Link to="/">← Quay về ComicHub</Link>
          <span>·</span>
          <span>© {new Date().getFullYear()} ComicHub</span>
        </footer>
      </div>
    </main>
  )
}
