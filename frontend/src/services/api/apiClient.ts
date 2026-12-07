import axios, {
  type AxiosError,
  type InternalAxiosRequestConfig,
} from 'axios'
import type { AuthSession } from '../../types/auth'

const SESSION_KEY = 'comichub.session'
const AUTH_EVENT = 'comichub:auth-changed'
const configuredApiUrl = import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL || ''
const apiBaseUrl = configuredApiUrl.replace(/\/+$/, '').replace(/\/api$/i, '')

function isAuthSession(value: unknown): value is AuthSession {
  if (!value || typeof value !== 'object') return false
  const session = value as Partial<AuthSession>
  return typeof session.accessToken === 'string'
    && typeof session.refreshToken === 'string'
    && typeof session.tokenType === 'string'
    && typeof session.expiresIn === 'number'
    && typeof session.refreshExpiresIn === 'number'
    && typeof session.userId === 'number'
    && typeof session.username === 'string'
    && (typeof session.displayName === 'string' || session.displayName === null)
    && (session.avatarUrl === undefined || typeof session.avatarUrl === 'string' || session.avatarUrl === null)
    && Array.isArray(session.roles)
    && session.roles.every((role) => typeof role === 'string')
}

export const apiClient = axios.create({
  baseURL: apiBaseUrl,
  headers: { 'Content-Type': 'application/json' },
})

export function readSession(): AuthSession | null {
  const localSerialized = localStorage.getItem(SESSION_KEY)
  const serialized = localSerialized ?? sessionStorage.getItem(SESSION_KEY)
  if (!serialized) return null

  try {
    const parsed: unknown = JSON.parse(serialized)
    if (isAuthSession(parsed)) return parsed
  } catch {
    // Discard malformed stored session below.
  }
  localStorage.removeItem(SESSION_KEY)
  sessionStorage.removeItem(SESSION_KEY)
  return null
}

export function writeSession(
  session: AuthSession | null,
  rememberLogin = localStorage.getItem(SESSION_KEY) !== null,
): void {
  if (session) {
    const storage = rememberLogin ? localStorage : sessionStorage
    storage.setItem(SESSION_KEY, JSON.stringify(session))
    if (rememberLogin) {
      sessionStorage.removeItem(SESSION_KEY)
    } else {
      localStorage.removeItem(SESSION_KEY)
    }
  } else {
    localStorage.removeItem(SESSION_KEY)
    sessionStorage.removeItem(SESSION_KEY)
  }
  window.dispatchEvent(new Event(AUTH_EVENT))
}

export function subscribeToSession(callback: () => void): () => void {
  window.addEventListener(AUTH_EVENT, callback)
  const onStorage = (event: StorageEvent) => {
    if (event.key === SESSION_KEY) callback()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    window.removeEventListener(AUTH_EVENT, callback)
    window.removeEventListener('storage', onStorage)
  }
}

apiClient.interceptors.request.use((config) => {
  const session = readSession()
  if (session) {
    (config as RetryableRequest)._accessToken = session.accessToken
    config.headers.Authorization = `${session.tokenType || 'Bearer'} ${session.accessToken}`
  }
  return config
})

type RetryableRequest = InternalAxiosRequestConfig & {
  _retry?: boolean
  _accessToken?: string
}

let refreshInFlight: Promise<AuthSession> | null = null

async function refreshSessionAfterUnauthorized(
  requestAccessToken: string | undefined,
): Promise<AuthSession> {
  const refresh = async (): Promise<AuthSession> => {
    const current = readSession()
    if (!current?.refreshToken) {
      throw new Error('Không còn phiên đăng nhập để làm mới')
    }
    if (requestAccessToken && current.accessToken !== requestAccessToken) {
      return current
    }

    const { data } = await axios.post<AuthSession>(
      `${apiClient.defaults.baseURL}/api/auth/refresh`,
      { refreshToken: current.refreshToken },
    )
    writeSession(data)
    return data
  }

  if (navigator.locks) {
    return navigator.locks.request('comichub:auth-refresh', refresh)
  }
  return refresh()
}

function getRefreshPromise(requestAccessToken?: string): Promise<AuthSession> {
  if (!refreshInFlight) {
    refreshInFlight = refreshSessionAfterUnauthorized(requestAccessToken)
      .finally(() => {
        refreshInFlight = null
      })
  }
  return refreshInFlight
}

export async function refreshCurrentSession(): Promise<AuthSession> {
  const session = readSession()
  if (!session?.refreshToken) {
    throw new Error('Không còn phiên đăng nhập để làm mới')
  }

  try {
    return await getRefreshPromise()
  } catch (refreshError) {
    if (
      axios.isAxiosError(refreshError) &&
      refreshError.response?.status === 401 &&
      readSession()?.refreshToken === session.refreshToken
    ) {
      writeSession(null)
    }
    throw refreshError
  }
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const request = error.config as RetryableRequest | undefined
    const isAuthRequest = /\/api\/auth\/(login|refresh|logout)$/.test(
      request?.url ?? '',
    )

    if (error.response?.status !== 401 || !request || isAuthRequest) {
      return Promise.reject(error)
    }

    const session = readSession()
    if (request._retry) {
      if (session && session.accessToken === request._accessToken) {
        writeSession(null)
      }
      return Promise.reject(error)
    }

    if (!session?.refreshToken) {
      writeSession(null)
      return Promise.reject(error)
    }

    request._retry = true
    const refreshTokenUsed = session.refreshToken
    try {
      const refreshed = await getRefreshPromise(request._accessToken)
      request.headers.Authorization = `${refreshed.tokenType || 'Bearer'} ${refreshed.accessToken}`
      return apiClient(request)
    } catch (refreshError) {
      if (
        axios.isAxiosError(refreshError) &&
        refreshError.response?.status === 401 &&
        readSession()?.refreshToken === refreshTokenUsed
      ) {
        writeSession(null)
      }
      return Promise.reject(refreshError)
    }
  },
)

export function getApiErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const data: unknown = error.response?.data
    if (typeof data === 'string' && data.trim()) return data
    if (data && typeof data === 'object') {
      const details = data as { detail?: unknown; message?: unknown; title?: unknown }
      if (typeof details.detail === 'string') return details.detail
      if (typeof details.message === 'string') return details.message
      if (typeof details.title === 'string') return details.title
    }
    if (error.code === 'ECONNABORTED') {
      return 'Yêu cầu phản hồi quá lâu. Vui lòng thử lại.'
    }
    if (!error.response) return 'Không thể kết nối máy chủ. Hãy thử lại sau.'
    switch (error.response.status) {
      case 401:
        return 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.'
      case 403:
        return 'Tài khoản hiện tại không có quyền thực hiện thao tác này.'
      case 404:
        return 'Không tìm thấy API hoặc dữ liệu được yêu cầu.'
      case 429:
        return 'Bạn gửi yêu cầu quá nhanh. Vui lòng chờ một chút rồi thử lại.'
      case 500:
      case 502:
      case 503:
      case 504:
        return 'Dịch vụ đang gặp sự cố hoặc phản hồi chậm. Vui lòng thử lại sau.'
    }
  }
  return 'Đã có lỗi xảy ra. Vui lòng thử lại.'
}
