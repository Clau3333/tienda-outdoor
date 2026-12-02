import type { AuthRole } from './authApi'

export function roleAllows(role: AuthRole, allowed: AuthRole[]) {
  return allowed.includes(role)
}
