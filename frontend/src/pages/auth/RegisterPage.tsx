import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { AuthShowcase } from '../../components/reader/AuthShowcase'
import { useAuth } from '../../hooks/useAuth'
import { getApiErrorMessage } from '../../services/api/apiClient'
import { getRoleHomePath } from '../../utils/authRoutes'
import { SocialLoginButtons } from '../../components/auth/SocialLoginButtons'

export function RegisterPage({
  creatorSignup = false,
  onClose,
  onSwitchToLogin,
}: {
  creatorSignup?: boolean
  onClose?: () => void
  onSwitchToLogin?: () => void
}) {
  const { isAuthenticated, register, session } = useAuth()
  const navigate = useNavigate()
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (isAuthenticated) {
    return (
      <Navigate
        replace
        to={creatorSignup ? '/creator/plans' : getRoleHomePath(session?.roles ?? [])}
      />
    )
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    if (password !== confirmPassword) {
      setError('Mật khẩu xác nhận chưa khớp.')
      return
    }
    setSubmitting(true)
    try {
      await register({
        username: creatorSignup
          ? username.trim()
          : `reader_${crypto.randomUUID().replace(/-/g, '')}`,
        email: email.trim(),
        password,
        ...(creatorSignup ? { creatorSignup: true } : {}),
        ...(displayName.trim() ? { displayName: displayName.trim() } : {}),
      })
      if (!creatorSignup) {
        onClose?.()
        navigate('/', {
          replace: true,
          state: { registrationEmail: email.trim() },
        })
        return
      }
      onClose?.()
      navigate('/login', { replace: true, state: { registered: true } })
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthShowcase mode="register" onClose={onClose}>
      <section className="auth-card auth-card-register">
        <div className="auth-card-heading">
          <div>
            <h1>{creatorSignup ? 'Đăng ký Creator' : 'Đăng ký tài khoản'}</h1>
            <p className="auth-intro">
              {creatorSignup
                ? 'Tạo tài khoản sáng tác, xác minh email rồi đăng ký gói Creator để mở Studio và công cụ AI.'
                : 'Tham gia cộng đồng và bắt đầu hành trình đọc truyện của bạn.'}
            </p>
          </div>
        </div>
        <form className="auth-form" onSubmit={handleSubmit}>
          {creatorSignup && (
            <label>
              Bút danh / tên hiển thị
              <input
                autoComplete="name"
                maxLength={100}
                onChange={(event) => setDisplayName(event.target.value)}
                placeholder="Tên hiển thị trên hồ sơ Creator"
                required
                value={displayName}
              />
            </label>
          )}
          <label>
            Email
            <input
              autoComplete="email"
              onChange={(event) => setEmail(event.target.value)}
              placeholder="name@example.com"
              required
              type="email"
              value={email}
            />
          </label>
          {creatorSignup && (
            <label>
              Tên đăng nhập
              <input
                autoComplete="username"
                maxLength={50}
                minLength={3}
                onChange={(event) => setUsername(event.target.value)}
                placeholder="username"
                required
                value={username}
              />
            </label>
          )}
          <div className="register-password-grid">
            <label>
              Mật khẩu
              <span className="auth-password-field">
                <input
                  autoComplete="new-password"
                  maxLength={72}
                  minLength={8}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Tối thiểu 8 ký tự"
                  required
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                />
                <button aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} onClick={() => setShowPassword((value) => !value)} type="button">◉</button>
              </span>
            </label>
            <label>
              Xác nhận mật khẩu
              <span className="auth-password-field">
                <input
                  autoComplete="new-password"
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder="Nhập lại mật khẩu"
                  required
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={confirmPassword}
                />
                <button aria-label={showConfirmPassword ? 'Ẩn mật khẩu xác nhận' : 'Hiện mật khẩu xác nhận'} onClick={() => setShowConfirmPassword((value) => !value)} type="button">◉</button>
              </span>
            </label>
          </div>
          <label className="auth-checkbox auth-terms">
            <input checked={acceptedTerms} onChange={(event) => setAcceptedTerms(event.target.checked)} required type="checkbox" />
            <span>
              Tôi đồng ý với <Link to="/terms">Điều khoản sử dụng</Link> và{' '}
              <Link to="/privacy">Chính sách quyền riêng tư</Link>.
            </span>
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button button-primary button-full" disabled={submitting || !acceptedTerms} type="submit">
            {submitting
              ? 'Đang tạo tài khoản...'
              : <>{creatorSignup ? 'Tạo tài khoản Creator' : 'Tạo tài khoản'} <span aria-hidden="true">→</span></>}
          </button>
        </form>
        <div className="auth-divider"><span>HOẶC ĐĂNG KÝ VỚI</span></div>
        <SocialLoginButtons />
        <p className="auth-switch">
          Đã có tài khoản?{' '}
          <Link
            onClick={(event) => {
              if (onSwitchToLogin) {
                event.preventDefault()
                onSwitchToLogin()
              }
            }}
            to="/login"
          >
            Đăng nhập
          </Link>
        </p>
        {creatorSignup && (
          <p className="auth-switch">
            Chỉ muốn đọc truyện? <Link to="/register">Đăng ký Reader</Link>
          </p>
        )}
      </section>
    </AuthShowcase>
  )
}
