import { useEffect, useState } from 'react'
import { getApiErrorMessage } from '../../services/api/apiClient'
import { authApi } from '../../services/api/authApi'

const providerLabels: Record<string, string> = {
  google: 'Tiếp tục với Google',
  facebook: 'Tiếp tục với Facebook',
}

export function SocialLoginButtons() {
  const [providers, setProviders] = useState<string[]>([])
  const [error, setError] = useState('')
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    let active = true
    authApi.getOAuthProviders()
      .then((enabledProviders) => {
        if (active) setProviders(enabledProviders.filter((provider) => providerLabels[provider]))
      })
      .catch((requestError: unknown) => {
        if (active) setError(getApiErrorMessage(requestError))
      })
      .finally(() => {
        if (active) setLoaded(true)
      })
    return () => { active = false }
  }, [])

  if (!loaded && !error) return null

  return (
    <div className="auth-social-actions">
      {providers.map((provider) => (
        <button
          key={provider}
          onClick={() => window.location.assign(authApi.getOAuthLoginUrl(provider))}
          type="button"
        >
          {providerLabels[provider]}
        </button>
      ))}
      {error && <p className="form-error" role="status">{error}</p>}
      {loaded && !providers.length && !error && (
        <p className="muted-copy">Đăng nhập Google/Facebook chưa được cấu hình.</p>
      )}
    </div>
  )
}
