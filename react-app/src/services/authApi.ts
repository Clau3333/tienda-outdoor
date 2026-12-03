export type AuthRole = 'Administrador' | 'Vendedor' | 'Cliente'

export type AuthUser = {
  id?: number
  run: string
  nombre: string
  apellidos: string
  correo: string
  roles: AuthRole[]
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

function normalizeRole(value: string): AuthRole | null {
  const role = value.replace(/^ROLE_/, '').toUpperCase()
  if (role === 'ADMINISTRADOR') return 'Administrador'
  if (role === 'VENDEDOR') return 'Vendedor'
  if (role === 'CLIENTE') return 'Cliente'
  return null
}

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
    || !Array.isArray(row.roles)
  ) {
    throw new AuthApiError('Respuesta de usuario inválida.', 502)
  }

  if (!row.roles.every((role) => typeof role === 'string')) {
    throw new AuthApiError('Respuesta de usuario invÃ¡lida.', 502)
  }
  const rawRoles = row.roles as string[]
  const roles = [...new Set(rawRoles.map(normalizeRole).filter((role): role is AuthRole => role !== null))]
  if (!roles.length || roles.length !== rawRoles.length) {
    throw new AuthApiError('Respuesta de usuario invÃ¡lida.', 502)
  }
  const tipoUsuario = (roles.includes('Administrador') ? 'Administrador'
    : roles.includes('Vendedor') ? 'Vendedor' : roles[0]) as AuthRole
  const profile = { ...row }
  delete profile.accessToken
  delete profile.tokenType
  delete profile.expiresInSeconds
  return { ...profile, roles, tipoUsuario } as AuthUser
}

async function responseError(response: Response): Promise<AuthApiError> {
  let message = response.status === 401
    ? 'Correo o contraseña incorrectos.'
    : 'No se pudo completar la solicitud.'
  let code: string | undefined

  try {
    const body = await response.json() as Record<string, unknown>
    if (typeof body.message === 'string') message = body.message
    else if (typeof body.mensaje === 'string') message = body.mensaje
    else if (typeof body.detail === 'string') message = body.detail
    if (typeof body.code === 'string') code = body.code
    else if (typeof body.codigo === 'string') code = body.codigo
  } catch {
    // Algunas respuestas HTTP no incluyen JSON.
  }

  return new AuthApiError(message, response.status, code)
}

export function createAuthApi(fetcher: typeof fetch = fetch) {
  let csrfToken: string | null = null
  let csrfRequest: Promise<string> | null = null
  let refreshRequest: Promise<AuthUser> | null = null
  let accessToken: string | null = null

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
    if (accessToken && (!path.startsWith('/api/auth/') || path === '/api/auth/me')) {
      headers.set('Authorization', `Bearer ${accessToken}`)
    }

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
          csrf: true,
        })
        if (!response.ok) {
          accessToken = null
          csrfToken = null
          throw await responseError(response)
        }

        // Refresh rota la cookie access, pero no devuelve el JWT nuevo en JSON.
        // Descartar el Bearer anterior permite usar la cookie HttpOnly rotada.
        accessToken = null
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
      const payload = await json<Record<string, unknown>>('/api/auth/login', {
        method: 'POST',
        csrf: true,
        retry401: false,
        body: JSON.stringify({ correo, contrasena }),
      })
      if (typeof payload.accessToken !== 'string' || !payload.accessToken || payload.tokenType !== 'Bearer') {
        throw new AuthApiError('La API no devolviÃ³ un access token Bearer vÃ¡lido.', 502)
      }
      const user = parseUser(payload)
      accessToken = payload.accessToken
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
      try {
        await json('/api/auth/logout', { method: 'POST', csrf: true, retry401: false })
      } finally {
        accessToken = null
        csrfToken = null
      }
    },
    clearCsrf() {
      csrfToken = null
    },
    clearAccessToken() {
      accessToken = null
    },
  }
}

export type AuthApi = ReturnType<typeof createAuthApi>
export const authApi = createAuthApi()
