import type { AuthSession } from '../types/auth'

function hasRole(roles: readonly string[], role: string): boolean {
  return roles.some((value) => value.trim().toUpperCase().replace(/^ROLE_/, '') === role)
}

export function getRoleHomePath(roles: readonly string[]): string {
  if (hasRole(roles, 'ADMIN')) return '/admin'
  if (hasRole(roles, 'MODERATOR')) return '/admin/comics'
  if (hasRole(roles, 'AUTHOR')) return '/studio'
  return '/'
}

export function canAccessPath(pathname: string, roles: readonly string[]): boolean {
  if (pathname === '/studio' || pathname.startsWith('/studio/')) {
    return hasRole(roles, 'AUTHOR')
  }

  if (pathname === '/admin') return hasRole(roles, 'ADMIN')
  if (pathname.startsWith('/admin/')) {
    const moderationPath = /^\/admin\/(comics|comments|reports)(\/|$)/.test(pathname)
    return moderationPath
      ? hasRole(roles, 'ADMIN') || hasRole(roles, 'MODERATOR')
      : hasRole(roles, 'ADMIN')
  }

  return true
}

export function getPostLoginPath(
  session: AuthSession,
  requestedPath?: string,
): string {
  if (requestedPath && canAccessPath(requestedPath, session.roles)) {
    return requestedPath
  }
  return getRoleHomePath(session.roles)
}
