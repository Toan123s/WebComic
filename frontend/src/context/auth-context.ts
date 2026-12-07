import { createContext } from 'react'
import type {
  AuthSession,
  ChangePasswordRequest,
  LoginRequest,
  RegisterRequest,
} from '../types/auth'

export interface AuthContextValue {
  session: AuthSession | null
  isAuthenticated: boolean
  login: (request: LoginRequest, rememberLogin: boolean) => Promise<AuthSession>
  changePassword: (request: ChangePasswordRequest) => Promise<AuthSession>
  register: (request: RegisterRequest) => Promise<void>
  logout: () => Promise<void>
  updateDisplayName: (displayName: string | null) => void
  updateAvatarUrl: (avatarUrl: string | null) => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)
