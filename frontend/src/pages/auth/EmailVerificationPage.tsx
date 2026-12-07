import { useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { authApi } from '../../services/api/authApi'
import { getApiErrorMessage } from '../../services/api/apiClient'

export function EmailVerificationPage() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token')
  const [email, setEmail] = useState(searchParams.get('email') ?? '')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const creatorFlow = searchParams.get('flow') === 'creator'
  const pendingRegistration = searchParams.get('pending') === '1'

  useEffect(() => {
    if (!token) return
    let active = true
    void authApi.verifyEmail(token)
      .then(() => {
        if (!active) return
        setMessage(
          'Email đã được xác minh. Bạn có thể đăng nhập; nếu đăng ký Creator, hãy mở trang gói Creator riêng để đăng ký và vào Studio.',
        )
        window.history.replaceState({}, '', '/verify-email')
      })
      .catch((requestError: unknown) => {
        if (active) setError(getApiErrorMessage(requestError))
      })
      .finally(() => {
        if (active) setBusy(false)
      })
    return () => { active = false }
  }, [token])

  const resend = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await authApi.resendEmailVerification(email.trim())
      setMessage('Nếu tài khoản cần xác minh, email hướng dẫn đã được gửi.')
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="auth-page email-verification-page">
      <section className="auth-card">
        <h1>
          {token
            ? 'Xác minh email'
            : pendingRegistration ? 'Đăng ký thành công' : 'Kiểm tra email của bạn'}
        </h1>
        {token ? (
          <p role="status">{busy ? 'Đang xác minh email...' : message || error}</p>
        ) : (
          <>
            <p>
              {pendingRegistration
                ? 'Tài khoản đã được tạo. Hãy kiểm tra email để xác minh tài khoản trước khi đăng nhập.'
                : creatorFlow
                  ? 'ComicHub đã gửi liên kết xác minh nếu tài khoản cần xác nhận email. Sau khi xác minh, đăng nhập và chọn gói Creator riêng để mở Studio.'
                  : 'ComicHub đã gửi liên kết xác minh nếu tài khoản cần xác nhận email.'}
            </p>
            <form className="auth-form" onSubmit={(event) => void resend(event)}>
              <label>
                Email
                <input
                  autoComplete="email"
                  onChange={(event) => setEmail(event.target.value)}
                  required
                  type="email"
                  value={email}
                />
              </label>
              {message && <p className="form-success" role="status">{message}</p>}
              {error && <p className="form-error" role="alert">{error}</p>}
              <button className="button button-primary button-full" disabled={busy} type="submit">
                Gửi lại email xác minh
              </button>
            </form>
          </>
        )}
        {error && token && <p className="form-error" role="alert">{error}</p>}
        {message && token && <p className="form-success" role="status">{message}</p>}
        <p className="auth-switch">
          <Link
            state={{ from: { pathname: creatorFlow ? '/creator/plans' : '/' } }}
            to="/login"
          >
            Đến đăng nhập
          </Link>
          {creatorFlow && <> · <Link to="/creator/plans">Xem gói Creator</Link></>}
        </p>
      </section>
    </main>
  )
}
