import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createBoletaApi, mapCartToCompraItems, toCompraItem } from '../src/services/boletaApi.ts'
import { createAuthApi } from '../src/services/authApi.ts'

const boleta = { id: 17, correo: 'cliente@duoc.cl', creadaEn: '2026-12-02T12:00:00Z', total: 200, detalles: [{ productoId: 8, nombre: 'Polar', precioUnitario: 100, cantidad: 2 }] }
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

test('boletas leen historial propio y general desde rutas del contrato', async () => {
  const calls = []
  const api = createBoletaApi({ request: async (path) => { calls.push(path); return json([boleta]) } })
  assert.deepEqual(await api.listMine(), [boleta])
  assert.deepEqual(await api.listAll(), [boleta])
  assert.deepEqual(calls, ['/api/boletas/mis-compras', '/api/boletas'])
})

test('POST usa únicamente items.productoId y cantidad, incluye CSRF y parsea respuesta del servidor', async () => {
  const calls = []
  const api = createBoletaApi(createAuthApi(async (path, init) => {
    calls.push([path, init])
    if (path === '/api/auth/csrf') return json({ token: 'csrf-test' })
    if (path === '/api/boletas') return json(boleta)
    throw Error(path)
  }))
  assert.deepEqual(await api.create([{ productoId: 8, cantidad: 2 }]), boleta)
  const [path, init] = calls.find(([url]) => url === '/api/boletas')
  assert.equal(path, '/api/boletas')
  assert.deepEqual(JSON.parse(init.body), { items: [{ productoId: 8, cantidad: 2 }] })
  assert.equal(new Headers(init.headers).get('X-XSRF-TOKEN'), 'csrf-test')
  assert.equal(init.credentials, 'include')
})

test('el carrito usa el productoId recibido, agrupa variantes y no convierte strings numéricos', async () => {
  assert.deepEqual(mapCartToCompraItems([
    { id: 'chaqueta-cordillera', cantidad: 1 }, { id: 'chaqueta-cordillera', cantidad: 2 },
  ], [{ id: 'chaqueta-cordillera', productoId: 17 }]), [{ productoId: 17, cantidad: 3 }])
  assert.throws(() => toCompraItem('17', 2), { status: 422 })
  assert.throws(() => toCompraItem(undefined, 1), { status: 422 })
})

test('errores HTTP conservan status y mensaje para stock insuficiente', async () => {
  let posts = 0
  const api = createBoletaApi({ request: async () => { posts++; return json({ mensaje: 'Stock insuficiente' }, 409) } })
  await assert.rejects(api.create([{ productoId: 8, cantidad: 20 }]), (error) => error.status === 409 && /Stock insuficiente/.test(error.message))
  assert.equal(posts, 1)
})
