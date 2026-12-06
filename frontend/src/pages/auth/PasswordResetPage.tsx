import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { authApi } from '../../services/api/authApi'
import { getApiErrorMessage } from '../../services/api/apiClient'

export function PasswordResetPage() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    setError('')
    try {
      if (token) {
        if (password !== confirmPassword) {
          setError('Mật khẩu nhập lại chưa khớp.')
          return
        }
        await authApi.resetPassword(token, password)
        setMessage('Đặt lại mật khẩu thành công. Bạn có thể đăng nhập bằng mật khẩu mới.')
        window.history.replaceState({}, '', '/reset-password')
      } else {
        await authApi.requestPasswordReset(email.trim())
        setMessage('Nếu email có tài khoản đã xác minh, hướng dẫn đặt lại mật khẩu sẽ được gửi.')
      }
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="auth-page password-reset-page">
      <section className="auth-card">
        <h1>{token ? 'Đặt lại mật khẩu' : 'Quên mật khẩu?'}</h1>
        {message ? (
          <p className="form-success" role="status">{message}</p>
        ) : (
          <form className="auth-form" onSubmit={(event) => void submit(event)}>
            {token ? (
              <>
                <label>
                  Mật khẩu mới
                  <input
                    autoComplete="new-password"
                    maxLength={72}
                    minLength={8}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                    type="password"
                    value={password}
                  />
                </label>
                <label>
                  Nhập lại mật khẩu mới
                  <input
                    autoComplete="new-password"
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    required
                    type="password"
                    value={confirmPassword}
                  />
                </label>
              </>
            ) : (
              <label>
                Email tài khoản
                <input
                  autoComplete="email"
                  onChange={(event) => setEmail(event.target.value)}
                  required
                  type="email"
                  value={email}
                />
              </label>
            )}
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="button button-primary button-full" disabled={busy} type="submit">
              {busy ? 'Đang xử lý...' : token ? 'Cập nhật mật khẩu' : 'Gửi liên kết đặt lại'}
            </button>
          </form>
        )}
        <p className="auth-switch"><Link to="/login">Quay lại đăng nhập</Link></p>
      </section>
    </main>
  )
}
