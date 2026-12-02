export type AuthRole = 'Administrador' | 'Vendedor' | 'Cliente'

export type AuthUser = {
  run: string
  nombre: string
  apellidos: string
  correo: string
  tipoUsuario: AuthRole
  fechaNacimiento?: string | null
  region?: string
  comuna?: string
  calle?: string
  numeroDomicilio?: string
  tipoDomicilio?: string
  numeroUnidad?: string
  codigoPostal?: string
}

export class AuthApiError extends Error {
  readonly status: number
  readonly code?: string

  constructor(message: string, status: number, code?: string) {
    super(message)
    this.status = status
    this.code = code
    this.name = 'AuthApiError'
  }
}

type RequestOptions = {
  retry401?: boolean
  csrf?: boolean
  body?: BodyInit | null
  headers?: HeadersInit
  method?: string
}

const allowedRoles = new Set<AuthRole>(['Administrador', 'Vendedor', 'Cliente'])

function parseUser(value: unknown): AuthUser {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new AuthApiError('Respuesta de usuario inválida.', 502)
  }

  const row = value as Record<string, unknown>
  if (
    typeof row.run !== 'string'
    || typeof row.nombre !== 'string'
    || typeof row.apellidos !== 'string'
    || typeof row.correo !== 'string'
    || typeof row.tipoUsuario !== 'string'
    || !allowedRoles.has(row.tipoUsuario as AuthRole)
  ) {
    throw new AuthApiError('Respuesta de usuario inválida.', 502)
  }

  return row as AuthUser
}

async function responseError(response: Response): Promise<AuthApiError> {
  let message = response.status === 401
    ? 'Correo o contraseña incorrectos.'
    : 'No se pudo completar la solicitud.'
  let code: string | undefined

  try {
    const body = await response.json() as Record<string, unknown>
    if (typeof body.message === 'string') message = body.message
    if (typeof body.code === 'string') code = body.code
  } catch {
    // Algunas respuestas HTTP no incluyen JSON.
  }

  return new AuthApiError(message, response.status, code)
}

export function createAuthApi(fetcher: typeof fetch = fetch) {
  let csrfToken: string | null = null
  let csrfRequest: Promise<string> | null = null
  let refreshRequest: Promise<AuthUser> | null = null

  async function getCsrf(): Promise<string> {
    if (csrfToken) return csrfToken

    if (!csrfRequest) {
      csrfRequest = (async () => {
        const response = await fetcher('/api/auth/csrf', {
          method: 'GET',
          credentials: 'include',
        })
        if (!response.ok) throw await responseError(response)

        const value = await response.json() as { token?: unknown }
        if (typeof value.token !== 'string' || !value.token) {
          throw new AuthApiError('Token CSRF inválido.', 502)
        }

        csrfToken = value.token
        return value.token
      })().finally(() => {
        csrfRequest = null
      })
    }

    return csrfRequest
  }

  async function send(path: string, options: RequestOptions = {}): Promise<Response> {
    const method = (options.method ?? 'GET').toUpperCase()
    const headers = new Headers(options.headers)

    if (options.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json')
    }
    if (options.csrf ?? ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      headers.set('X-XSRF-TOKEN', await getCsrf())
    }

    return fetcher(path, {
      method,
      headers,
      body: options.body,
      credentials: 'include',
    })
  }

  async function refresh(): Promise<AuthUser> {
    if (!refreshRequest) {
      refreshRequest = (async () => {
        const response = await send('/api/auth/refresh', {
          method: 'POST',
          csrf: false,
        })
        if (!response.ok) {
          csrfToken = null
          throw await responseError(response)
        }

        return parseUser(await response.json())
      })().finally(() => {
        refreshRequest = null
      })
    }

    return refreshRequest
  }

  async function request(path: string, options: RequestOptions = {}): Promise<Response> {
    let response = await send(path, options)
    const canRefresh = response.status === 401
      && options.retry401 !== false
      && (path === '/api/auth/me' || !path.startsWith('/api/auth/'))

    if (canRefresh) {
      try {
        await refresh()
        response = await send(path, options)
      } catch {
        // Devuelve la respuesta inicial si la sesión ya no se puede renovar.
      }
    }

    return response
  }

  async function json<T>(path: string, options?: RequestOptions): Promise<T> {
    const response = await request(path, options)
    if (!response.ok) throw await responseError(response)
    if (response.status === 204) return undefined as T
    return await response.json() as T
  }

  return {
    request,
    async login(correo: string, contrasena: string) {
      const user = parseUser(await json('/api/auth/login', {
        method: 'POST',
        csrf: true,
        retry401: false,
        body: JSON.stringify({ correo, contrasena }),
      }))
      csrfToken = null
      return user
    },
    async register(payload: Record<string, unknown>) {
      return parseUser(await json('/api/auth/registro', {
        method: 'POST',
        csrf: true,
        retry401: false,
        body: JSON.stringify(payload),
      }))
    },
    async me() {
      return parseUser(await json('/api/auth/me'))
    },
    refresh,
    async logout() {
      await json('/api/auth/logout', {
        method: 'POST',
        csrf: true,
        retry401: false,
      })
      csrfToken = null
    },
    clearCsrf() {
      csrfToken = null
    },
  }
}

export type AuthApi = ReturnType<typeof createAuthApi>
export const authApi = createAuthApi()
