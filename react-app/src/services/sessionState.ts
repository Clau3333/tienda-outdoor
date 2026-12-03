import type { AuthApi, AuthUser } from './authApi.ts'

export type SessionUser = AuthUser
export type SessionSnapshot = {
  user: SessionUser | null
  error: string
  loading: boolean
}
const visitor: SessionSnapshot = { user: null, error: '', loading: false }

function validUser(value: unknown): SessionUser {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Respuesta de sesión inválida.')
  }

  const user = value as Record<string, unknown>
  const validRole = Array.isArray(user.roles) && user.roles.length > 0
    && user.roles.every((role) => ['Cliente', 'Administrador', 'Vendedor'].includes(String(role)))
  if (
    typeof user.nombre !== 'string'
    || typeof user.apellidos !== 'string'
    || typeof user.correo !== 'string'
    || (!validRole && !['Cliente', 'Administrador', 'Vendedor'].includes(String(user.tipoUsuario)))
  ) {
    throw new Error('Respuesta de sesión inválida.')
  }

  return value as AuthUser
}

export function createSessionState(api: Pick<AuthApi, 'me' | 'logout'>) {
  let snapshot: SessionSnapshot = visitor
  let initialized = false
  let pending: Promise<void> | null = null
  let generation = 0
  const listeners = new Set<() => void>()

  function publish(next: SessionSnapshot) {
    if (JSON.stringify(next) !== JSON.stringify(snapshot)) {
      snapshot = next
      listeners.forEach((listener) => listener())
    }
  }

  function initialize() {
    if (initialized || pending) return pending

    initialized = true
    const current = ++generation
    publish({ user: null, error: '', loading: true })
    pending = api.me()
      .then((user) => {
        if (current === generation) publish({ user: validUser(user), error: '', loading: false })
      })
      .catch((error: unknown) => {
        if (current !== generation) return
        const unauthorized = typeof error === 'object'
          && error !== null
          && 'status' in error
          && error.status === 401
        publish({
          user: null,
          error: unauthorized ? '' : 'No se pudo recuperar la sesión. Reintenta la conexión.',
          loading: false,
        })
      })
      .finally(() => {
        pending = null
      })

    return pending
  }

  return {
    initialize,
    getSnapshot() {
      if (!initialized) void initialize()
      return snapshot
    },
    getServerSnapshot: () => visitor,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    setUser(value: unknown) {
      initialized = true
      generation++
      publish({ user: validUser(value), error: '', loading: false })
    },
    async logout() {
      await api.logout()
      initialized = true
      generation++
      publish(visitor)
    },
    async retry() {
      initialized = false
      await initialize()
    },
  }
}
