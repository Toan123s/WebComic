import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { AuthShowcase } from '../../components/reader/AuthShowcase'
import { useAuth } from '../../hooks/useAuth'
import { getApiErrorMessage } from '../../services/api/apiClient'
import { getPostLoginPath, getRoleHomePath } from '../../utils/authRoutes'
import { SocialLoginButtons } from '../../components/auth/SocialLoginButtons'

export function LoginPage({
  onClose,
  onSwitchToRegister,
}: {
  onClose?: () => void
  onSwitchToRegister?: () => void
} = {}) {
  const { isAuthenticated, login, session } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [usernameOrEmail, setUsernameOrEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [rememberLogin, setRememberLogin] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const registered = Boolean(
    location.state
    && typeof location.state === 'object'
    && 'registered' in location.state
    && location.state.registered === true,
  )

  if (isAuthenticated && !onClose) {
    return <Navigate replace to={getRoleHomePath(session?.roles ?? [])} />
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
      const state = location.state as { from?: { pathname?: string; search?: string } } | null
      const fromPath = state?.from?.pathname
      const postLoginPath = getPostLoginPath(newSession, fromPath)
      const search = postLoginPath === fromPath ? state?.from?.search ?? '' : ''
      onClose?.()
      navigate(`${postLoginPath}${search}`, { replace: true })
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthShowcase mode="login" onClose={onClose}>
      <section className="auth-card">
        <div className="auth-card-heading">
          <div><h1>Đăng nhập</h1><p className="auth-intro">Chọn phương thức đăng nhập để tiếp tục đọc truyện trên ComicHub.</p></div>
          <span className="auth-lock" aria-hidden="true">▣</span>
        </div>
        {registered && (
          <p className="form-success" role="status">
            Tạo tài khoản thành công. Bạn có thể đăng nhập ngay.
          </p>
        )}
        <form className="auth-form" onSubmit={handleSubmit}>
          <label>
            Email hoặc tên đăng nhập
            <input
              autoComplete="username"
              placeholder="reader@comichub.vn hoặc username"
              onChange={(event) => setUsernameOrEmail(event.target.value)}
              required
              value={usernameOrEmail}
            />
          </label>
          <label>
            Mật khẩu
            <span className="auth-password-field">
              <input
                autoComplete="current-password"
                placeholder="Nhập mật khẩu của bạn"
                onChange={(event) => setPassword(event.target.value)}
                required
                type={showPassword ? 'text' : 'password'}
                value={password}
              />
              <button aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} onClick={() => setShowPassword((value) => !value)} type="button">◉</button>
            </span>
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="auth-remember-row">
            <label className="auth-checkbox">
              <input
                checked={rememberLogin}
                onChange={(event) => setRememberLogin(event.target.checked)}
                type="checkbox"
              /> Ghi nhớ đăng nhập
            </label>
            <Link to="/forgot-password">Quên mật khẩu?</Link>
          </div>
          <button className="button button-primary button-full" disabled={submitting} type="submit">
            {submitting ? 'Đang đăng nhập...' : <>Đăng nhập <span aria-hidden="true">→</span></>}
          </button>
        </form>
        <div className="auth-divider"><span>HOẶC TIẾP TỤC QUA</span></div>
        <SocialLoginButtons />
        <p className="auth-switch">
          Chưa có tài khoản?{' '}
          <Link
            onClick={(event) => {
              if (onSwitchToRegister) {
                event.preventDefault()
                onSwitchToRegister()
              }
            }}
            to="/register"
          >
            Đăng ký Reader
          </Link>
          {' · '} <Link to="/register/creator">Đăng ký Creator</Link>
        </p>
      </section>
    </AuthShowcase>
  )
}
