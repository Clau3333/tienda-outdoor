import { createAuthApi } from '../../src/services/authApi'
const authUser = { run: '1', nombre: 'Ana', apellidos: 'Test', correo: 'a@duoc.cl', roles: ['ROLE_CLIENTE'] }

describe('Contrato HTTP de autenticación', () => {
  it('usa cookies, CSRF y access Bearer en memoria', async () => {
    const calls: Array<[string, RequestInit | undefined]> = []; let cs = 0
    const api = createAuthApi(async (input, init) => {
      const path = String(input); calls.push([path, init])
      if (path.endsWith('/csrf')) return Response.json({ token: `csrf-${++cs}` })
      if (path.endsWith('/logout')) return new Response(null, { status: 204 })
      if (path.endsWith('/login')) return Response.json({ ...authUser, accessToken: 'access-test', tokenType: 'Bearer', expiresInSeconds: 600 })
      return Response.json(authUser)
    })
    await api.login(authUser.correo, 'Cumbre2026#'); await api.request('/api/auth/me'); await api.logout()
    expect(calls.filter(([path]) => path.endsWith('/csrf')).length).toBe(2)
    const login = calls.find(([path]) => path.endsWith('/login'))![1]!
    expect(login.credentials).toBe('include'); expect(new Headers(login.headers).get('X-XSRF-TOKEN')).toBe('csrf-1')
    expect(new Headers(calls.find(([path]) => path.endsWith('/me'))![1]!.headers).get('Authorization')).toBe('Bearer access-test')
  })
  it('solicita token CSRF para refresh y coalesce renovaciones concurrentes', async () => {
    let refreshes = 0; const attempts = new Map<string, number>(); let refreshHeader = ''
    const api = createAuthApi(async (input, init) => {
      const path = String(input)
      if (path.endsWith('/csrf')) return Response.json({ token: 'csrf-refresh' })
      if (path.endsWith('/refresh')) { refreshes++; refreshHeader = new Headers(init?.headers).get('X-XSRF-TOKEN') ?? ''; await new Promise((resolve) => setTimeout(resolve, 5)); return Response.json(authUser) }
      const count = (attempts.get(path) ?? 0) + 1; attempts.set(path, count)
      return new Response('{}', { status: count === 1 ? 401 : 200 })
    })
    const responses = await Promise.all([api.request('/api/private/a'), api.request('/api/private/b')])
    expect(refreshes).toBe(1); expect(refreshHeader).toBe('csrf-refresh'); expect(responses.every((response) => response.ok)).toBeTrue()
  })
})
