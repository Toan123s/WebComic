import axios from 'axios'
import { getApiErrorMessage } from '../../services/api/apiClient'

export function isAdminForbidden(error: unknown): boolean {
  return axios.isAxiosError(error) && error.response?.status === 403
}

export function getAdminActionError(error: unknown, fallback: string): string {
  return isAdminForbidden(error) ? fallback : getApiErrorMessage(error)
}

export function formatAdminDate(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}
