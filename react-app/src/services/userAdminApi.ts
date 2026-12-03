import { authApi, AuthApiError } from './authApi.ts'

export const adminRoles = ['ROLE_CLIENTE', 'ROLE_ADMINISTRADOR', 'ROLE_VENDEDOR'] as const
export type AdminRole = typeof adminRoles[number]
export type AdminUser = {
  id: number
  run: string
  nombre: string
  apellidos: string
  correo: string
  roles: AdminRole[]
  fechaNacimiento?: string | null
  region?: string
  comuna?: string
  calle?: string
  numeroDomicilio?: string
  tipoDomicilio?: string
  numeroUnidad?: string
  codigoPostal?: string
}
export type UserAdminRequest = Pick<AdminUser, 'run' | 'nombre' | 'apellidos' | 'correo' | 'roles'> & { contrasena?: string }

const validRoles = new Set<string>(adminRoles)
function parseAdminUser(value: unknown): AdminUser {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new AuthApiError('La API devolvió un usuario incompatible.', 502)
  const row = value as Record<string, unknown>
  if (!Number.isSafeInteger(row.id) || Number(row.id) <= 0 || typeof row.run !== 'string'
    || typeof row.nombre !== 'string' || typeof row.apellidos !== 'string' || typeof row.correo !== 'string'
    || !Array.isArray(row.roles) || row.roles.length === 0
    || !row.roles.every((role) => typeof role === 'string' && validRoles.has(role))) {
    throw new AuthApiError('La API devolvió un usuario incompatible.', 502)
  }
  return row as AdminUser
}

function validateRequest(input: UserAdminRequest) {
  if (!input.run.trim() || !input.nombre.trim() || !input.apellidos.trim() || !input.correo.trim()
    || !input.roles.length || !input.roles.every((role) => validRoles.has(role))) {
    throw new AuthApiError('Completa los datos y selecciona al menos un rol válido.', 400)
  }
}

async function httpError(response: Response, action: string) {
  let message = `${action} (HTTP ${response.status}).`
  let code: string | undefined
  try {
    const body: unknown = await response.json()
    if (body && typeof body === 'object' && !Array.isArray(body)) {
      const row = body as Record<string, unknown>
      const detail = row.mensaje ?? row.message ?? row.detail
      if (typeof detail === 'string') message = detail
      const errorCode = row.codigo ?? row.code
      if (typeof errorCode === 'string') code = errorCode
    }
  } catch { /* Algunas respuestas HTTP no incluyen cuerpo JSON. */ }
  return new AuthApiError(message, response.status, code)
}

export function createUserAdminApi(api = authApi) {
  async function readUser(response: Response) {
    if (!response.ok) throw await httpError(response, 'La API de usuarios rechazó el cambio')
    return parseAdminUser(await response.json())
  }
  return {
    async list(): Promise<AdminUser[]> {
      const response = await api.request('/api/usuarios')
      if (!response.ok) throw await httpError(response, 'No se pudieron cargar usuarios')
      const body: unknown = await response.json()
      if (!Array.isArray(body)) throw new AuthApiError('La API no devolvió una lista de usuarios.', 502)
      return body.map(parseAdminUser)
    },
    async create(input: UserAdminRequest): Promise<AdminUser> {
      validateRequest(input)
      return readUser(await api.request('/api/usuarios', { method: 'POST', body: JSON.stringify(input) }))
    },
    async update(id: number, input: UserAdminRequest): Promise<AdminUser> {
      if (!Number.isSafeInteger(id) || id <= 0) throw new AuthApiError('Identificador de usuario inválido.', 400)
      validateRequest(input)
      return readUser(await api.request(`/api/usuarios/${id}`, { method: 'PUT', body: JSON.stringify(input) }))
    },
    async replaceRoles(id: number, roles: AdminRole[]): Promise<AdminUser> {
      if (!Number.isSafeInteger(id) || id <= 0 || !roles.length || !roles.every((role) => validRoles.has(role))) {
        throw new AuthApiError('Identificador o roles inválidos.', 400)
      }
      return readUser(await api.request(`/api/usuarios/${id}/roles`, { method: 'PUT', body: JSON.stringify({ roles }) }))
    },
    async remove(id: number): Promise<void> {
      if (!Number.isSafeInteger(id) || id <= 0) throw new AuthApiError('Identificador de usuario inválido.', 400)
      const response = await api.request(`/api/usuarios/${id}`, { method: 'DELETE' })
      if (!response.ok) throw await httpError(response, 'No se pudo eliminar el usuario')
    },
  }
}

export const userAdminApi = createUserAdminApi()
