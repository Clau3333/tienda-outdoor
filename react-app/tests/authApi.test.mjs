import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createAuthApi } from '../src/services/authApi.ts'

const user = { run: '111111111', nombre: 'Ana', apellidos: 'Pérez', correo: 'ana@duoc.cl', roles: ['ROLE_CLIENTE'] }
const loginUser = { ...user, accessToken: 'access-test', tokenType: 'Bearer', expiresInSeconds: 600 }
const ok = (body, status = 200) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

test('login usa CSRF, conserva access JWT solo en memoria y logout renueva CSRF', async () => {
  const calls = []; let n = 0
  const api = createAuthApi(async (path, init) => {
    calls.push([path, init])
    if (path.endsWith('/csrf')) return ok({ token: `csrf-${++n}` })
    if (path.endsWith('/login')) return ok(loginUser)
    if (path.endsWith('/me')) return ok(user)
    if (path.endsWith('/logout')) return ok(undefined, 204)
    throw Error(path)
  })
  await api.login(user.correo, 'Cumbre2026#')
  await api.request('/api/auth/me')
  assert.equal(new Headers(calls.find(([path]) => path.endsWith('/me'))[1].headers).get('Authorization'), 'Bearer access-test')
  await api.logout()
  assert.equal(calls.filter(([path]) => path.endsWith('/csrf')).length, 2)
  assert.equal(new Headers(calls.find(([path]) => path.endsWith('/login'))[1].headers).get('X-XSRF-TOKEN'), 'csrf-1')
  assert.equal(new Headers(calls.find(([path]) => path.endsWith('/logout'))[1].headers).get('X-XSRF-TOKEN'), 'csrf-2')
})

test('401 concurrentes comparten refresh con CSRF y reintentan recursos', async () => {
  let refreshes = 0; const attempts = new Map()
  const api = createAuthApi(async (path) => {
    if (path.endsWith('/csrf')) return ok({ token: 'csrf-refresh' })
    if (path.endsWith('/refresh')) { refreshes++; await new Promise((resolve) => setTimeout(resolve, 10)); return ok(user) }
    const count = (attempts.get(path) ?? 0) + 1; attempts.set(path, count)
    return count === 1 ? ok({ message: 'expired' }, 401) : ok({ ok: true })
  })
  const result = await Promise.all([api.request('/api/privado/a'), api.request('/api/privado/b')])
  assert.equal(refreshes, 1)
  assert.equal((await result[0].json()).ok, true)
  assert.equal((await result[1].json()).ok, true)
})

test('sesión de cookie se recupera tras recargar sin guardar JWT en almacenamiento web', async () => {
  const calls = []; let meCalls = 0
  const api = createAuthApi(async (path, init) => {
    calls.push([path, init])
    if (path.endsWith('/csrf')) return ok({ token: 'csrf-after-reload' })
    if (path.endsWith('/refresh')) return ok(user)
    if (path.endsWith('/me')) return ++meCalls === 1 ? ok({ message: 'sin bearer' }, 401) : ok(user)
    throw Error(path)
  })
  const restored = await api.me()
  assert.equal(restored.correo, user.correo)
  assert.deepEqual(restored.roles, ['Cliente'])
  const refresh = calls.find(([path]) => path.endsWith('/refresh'))[1]
  assert.equal(refresh.credentials, 'include')
  assert.equal(new Headers(refresh.headers).get('X-XSRF-TOKEN'), 'csrf-after-reload')
  const meCallsWithBearer = calls.filter(([path, init]) => path.endsWith('/me') && new Headers(init.headers).has('Authorization'))
  assert.equal(meCallsWithBearer.length, 0)
})

test('respuesta inválida no concede sesión', async () => {
  const api = createAuthApi(async () => ok({ token: 'x' }))
  await assert.rejects(api.me(), /usuario inválida/i)
})

test('registro usa endpoint real, CSRF y cookies', async () => {
  const calls = []
  const api = createAuthApi(async (path, init) => { calls.push([path, init]); return path.endsWith('/csrf') ? ok({ token: 'csrf' }) : ok(user, 201) })
  await api.register({ run: '111111111', nombre: 'Ana' })
  assert.equal(calls[1][0], '/api/auth/registro')
  assert.equal(new Headers(calls[1][1].headers).get('X-XSRF-TOKEN'), 'csrf')
  assert.equal(calls[1][1].credentials, 'include')
})

test('refresh rechazado conserva 401 original sin repetir recurso', async () => {
  let resourceCalls = 0; let refreshCalls = 0; let refreshCsrf
  const api = createAuthApi(async (path, init) => {
    if (path.endsWith('/csrf')) return ok({ token: 'csrf-refresh' })
    if (path.endsWith('/refresh')) { refreshCalls++; refreshCsrf = new Headers(init.headers).get('X-XSRF-TOKEN'); return ok({ message: 'refresh inválido' }, 401) }
    resourceCalls++; return ok({ message: 'JWT expirado' }, 401)
  })
  const response = await api.request('/api/privado')
  assert.equal(response.status, 401); assert.equal(resourceCalls, 1); assert.equal(refreshCalls, 1); assert.equal(refreshCsrf, 'csrf-refresh')
})
