import type { AuthRole } from './authApi'

export function roleAllows(roles: AuthRole | AuthRole[], allowed: AuthRole[]) {
  const assigned = Array.isArray(roles) ? roles : [roles]
  return assigned.some((role) => allowed.includes(role))
}
