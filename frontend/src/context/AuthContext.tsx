import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type {
  AuthSession,
  ChangePasswordRequest,
  LoginRequest,
  RegisterRequest,
} from '../types/auth'
import { AuthContext, type AuthContextValue } from './auth-context'
import { authApi } from '../services/api/authApi'
import {
  readSession,
  subscribeToSession,
  writeSession,
} from '../services/api/apiClient'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(() => readSession())

  useEffect(() => subscribeToSession(() => setSession(readSession())), [])

  const login = useCallback(async (request: LoginRequest, rememberLogin: boolean) => {
    const newSession = await authApi.login(request)
    writeSession(newSession, rememberLogin)
    return newSession
  }, [])

  const changePassword = useCallback(async (request: ChangePasswordRequest) => {
    const updatedSession = await authApi.changePassword(request)
    writeSession(updatedSession)
    return updatedSession
  }, [])

  const register = useCallback(
    async (request: RegisterRequest) => {
      await authApi.register(request)
    },
    [],
  )

  const logout = useCallback(async () => {
    const currentSession = readSession()
    try {
      if (currentSession?.refreshToken) {
        await authApi.logout(currentSession.refreshToken)
      }
    } finally {
      writeSession(null)
    }
  }, [])

  const updateDisplayName = useCallback((displayName: string | null) => {
    const currentSession = readSession()
    if (currentSession) writeSession({ ...currentSession, displayName })
  }, [])

  const updateAvatarUrl = useCallback((avatarUrl: string | null) => {
    const currentSession = readSession()
    if (currentSession) writeSession({ ...currentSession, avatarUrl })
  }, [])

  const value: AuthContextValue = useMemo(
    () => ({
      session,
      isAuthenticated: session !== null,
      login,
      changePassword,
      register,
      logout,
      updateDisplayName,
      updateAvatarUrl,
    }),
    [session, login, changePassword, register, logout, updateDisplayName, updateAvatarUrl],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
