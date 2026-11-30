import { apiClient } from './apiClient'
import type {
  AuthSession,
  ChangePasswordRequest,
  LoginRequest,
  RegisterRequest,
} from '../../types/auth'
import type { UserProfile } from '../../types/auth'

export const authApi = {
  async login(request: LoginRequest): Promise<AuthSession> {
    const { data } = await apiClient.post<AuthSession>('/api/auth/login', request)
    return data
  },

  async refresh(refreshToken: string): Promise<AuthSession> {
    const { data } = await apiClient.post<AuthSession>(
      '/api/auth/refresh',
      { refreshToken },
    )
    return data
  },

  async changePassword(request: ChangePasswordRequest): Promise<AuthSession> {
    const { data } = await apiClient.post<AuthSession>(
      '/api/auth/change-password',
      request,
    )
    return data
  },

  async register(request: RegisterRequest): Promise<UserProfile> {
    const { data } = await apiClient.post<UserProfile>('/api/users', request)
    return data
  },

  async logout(refreshToken: string): Promise<void> {
    await apiClient.post('/api/auth/logout', { refreshToken })
  },

  async verifyEmail(token: string): Promise<void> {
    await apiClient.post('/api/auth/email/verify', { token })
  },

  async resendEmailVerification(email: string): Promise<void> {
    await apiClient.post('/api/auth/email/verification/resend', { email })
  },

  async requestPasswordReset(email: string): Promise<void> {
    await apiClient.post('/api/auth/password-reset/request', { email })
  },

  async resetPassword(token: string, newPassword: string): Promise<void> {
    await apiClient.post('/api/auth/password-reset/confirm', { token, newPassword })
  },

  async getOAuthProviders(): Promise<string[]> {
    const { data } = await apiClient.get<string[]>('/api/auth/oauth/providers')
    return data
  },

  async exchangeOAuthCode(code: string): Promise<AuthSession> {
    const { data } = await apiClient.post<AuthSession>(
      '/api/auth/oauth/exchange',
      { code },
    )
    return data
  },

  getOAuthLoginUrl(provider: string): string {
    const baseUrl = apiClient.defaults.baseURL || ''
    return `${baseUrl}/oauth2/authorization/${encodeURIComponent(provider)}`
  },
}
