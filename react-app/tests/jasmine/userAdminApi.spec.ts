import { createAuthApi } from '../../src/services/authApi'
import { createUserAdminApi } from '../../src/services/userAdminApi'

const user = { id: 4, run: '111', nombre: 'Ana', apellidos: 'Test', correo: 'ana@duoc.cl', roles: ['ROLE_CLIENTE', 'ROLE_VENDEDOR'] }
describe('CRUD de usuarios', () => {
  it('usa rutas documentadas, ID numérico, roles múltiples y CSRF', async () => {
    const calls: Array<[string, RequestInit | undefined]> = []
    const api = createUserAdminApi(createAuthApi(async (input, init) => {
      const path = String(input); calls.push([path, init])
      if (path.endsWith('/csrf')) return Response.json({ token: 'csrf-admin' })
      if (path.endsWith('/12') && init?.method === 'DELETE') return new Response(null, { status: 204 })
      if (path.endsWith('/usuarios') && (init?.method ?? 'GET') === 'GET') return Response.json([user])
      return Response.json(user, { status: init?.method === 'POST' ? 201 : 200 })
    }))
    expect((await api.list())[0].id).toBe(4)
    const input = { run: '111', nombre: 'Ana', apellidos: 'Test', correo: 'ana@duoc.cl', roles: ['ROLE_CLIENTE', 'ROLE_VENDEDOR'] as const }
    await api.create({ ...input, roles: [...input.roles] })
    await api.update(12, { ...input, roles: [...input.roles] })
    await api.replaceRoles(12, ['ROLE_CLIENTE', 'ROLE_ADMINISTRADOR'])
    await api.remove(12)
    expect(calls.map(([path, init]) => [path, init?.method ?? 'GET'])).toEqual([
      ['/api/usuarios', 'GET'], ['/api/auth/csrf', 'GET'], ['/api/usuarios', 'POST'],
      ['/api/usuarios/12', 'PUT'], ['/api/usuarios/12/roles', 'PUT'], ['/api/usuarios/12', 'DELETE'],
    ])
    for (const [, init] of calls.filter(([, options]) => ['POST', 'PUT', 'DELETE'].includes(options?.method ?? ''))) {
      expect(new Headers(init?.headers).get('X-XSRF-TOKEN')).toBe('csrf-admin')
    }
  })
})
