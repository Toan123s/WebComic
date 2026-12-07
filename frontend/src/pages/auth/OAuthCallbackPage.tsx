import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { authApi } from '../../services/api/authApi'
import { getApiErrorMessage, writeSession } from '../../services/api/apiClient'
import { getRoleHomePath } from '../../utils/authRoutes'

export function OAuthCallbackPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const code = searchParams.get('code')
  const verificationRequired = searchParams.get('verificationRequired') === '1'
  const providerError = searchParams.get('error')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!code) return
    window.history.replaceState({}, '', '/oauth/callback')
    let active = true
    authApi.exchangeOAuthCode(code)
      .then((session) => {
        if (!active) return
        writeSession(session, true)
        navigate(getRoleHomePath(session.roles), { replace: true })
      })
      .catch((requestError: unknown) => {
        if (active) setError(getApiErrorMessage(requestError))
      })
    return () => { active = false }
  }, [code, navigate])

  if (verificationRequired) {
    return (
      <main className="auth-card">
        <h1>Xác minh email</h1>
        <p>Facebook chưa xác minh email cho ComicHub. Mở email xác minh đã gửi rồi đăng nhập lại.</p>
        <Link className="button button-primary" to="/login">Đến đăng nhập</Link>
      </main>
    )
  }

  if (providerError || error) {
    return (
      <main className="auth-card">
        <h1>Không thể đăng nhập</h1>
        <p className="form-error" role="alert">
          {error || 'Đăng nhập mạng xã hội thất bại. Kiểm tra cấu hình hoặc xác minh email, rồi thử lại.'}
        </p>
        <Link className="button button-primary" to="/login">Quay lại đăng nhập</Link>
      </main>
    )
  }

  return <main className="auth-card"><p role="status">Đang hoàn tất đăng nhập an toàn...</p></main>
}
