import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createAuthApi } from '../src/services/authApi.ts'
import { createUserAdminApi } from '../src/services/userAdminApi.ts'

const row = { id: 12, run: '111111111', nombre: 'Ana', apellidos: 'Pérez', correo: 'ana@duoc.cl', roles: ['ROLE_CLIENTE', 'ROLE_VENDEDOR'] }
const json = (body, status = 200) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

test('CRUD de usuarios usa IDs numéricos, múltiples roles y CSRF para mutaciones', async () => {
  const calls = []
  const api = createUserAdminApi(createAuthApi(async (path, init) => {
    calls.push([path, init])
    if (path === '/api/auth/csrf') return json({ token: 'csrf-user' })
    if (path === '/api/usuarios' && (init?.method ?? 'GET') === 'GET') return json([row])
    if (path === '/api/usuarios' && init?.method === 'POST') return json(row, 201)
    if (path.endsWith('/roles')) return json(row)
    if (path === '/api/usuarios/12') return init?.method === 'DELETE' ? json(undefined, 204) : json(row)
    throw Error(`${init?.method} ${path}`)
  }))
  assert.equal((await api.list())[0].id, 12)
  const input = { run: row.run, nombre: row.nombre, apellidos: row.apellidos, correo: row.correo, roles: row.roles }
  await api.create(input)
  await api.update(12, input)
  await api.replaceRoles(12, ['ROLE_CLIENTE', 'ROLE_ADMINISTRADOR'])
  await api.remove(12)
  const mutations = calls.filter(([, init]) => init?.method && init.method !== 'GET')
  assert.deepEqual(mutations.map(([path, init]) => [path, init.method]), [
    ['/api/usuarios', 'POST'], ['/api/usuarios/12', 'PUT'], ['/api/usuarios/12/roles', 'PUT'], ['/api/usuarios/12', 'DELETE'],
  ])
  for (const [, init] of mutations) assert.equal(new Headers(init.headers).get('X-XSRF-TOKEN'), 'csrf-user')
  assert.deepEqual(JSON.parse(mutations[2][1].body), { roles: ['ROLE_CLIENTE', 'ROLE_ADMINISTRADOR'] })
})

test('respuestas HTTP de administración conservan código de error', async () => {
  const api = createUserAdminApi({ request: async () => json({ message: 'Sin permiso' }, 403) })
  await assert.rejects(api.list(), (error) => error.status === 403 && error.message === 'Sin permiso')
})
