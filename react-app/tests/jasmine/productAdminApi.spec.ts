import { createAuthApi } from '../../src/services/authApi'
import { createProductAdminApi } from '../../src/services/productAdminApi'

describe('API administrativa de productos', () => {
  it('lee stock del backend y ejecuta CRUD autenticado con CSRF en transporte aislado', async () => {
    const product = { id: 'test-one', nombre: 'Prueba', descripcion: 'Aislada', precio: 100, categoria: 'Chaquetas', imagen: 'img/logo-albedo.png', colores: [], codigo: 'QA-1', stock: 17, stockCritico: 2, oferta: false }
    const rows = [structuredClone(product)]
    const calls: Array<{ url: string; init?: RequestInit }> = []
    const api = createProductAdminApi(createAuthApi(async (input, init) => {
      const url = String(input), method = init?.method ?? 'GET'
      calls.push({ url, init })
      if (url === '/api/auth/csrf') return Response.json({ token: 'csrf-test' })
      if (url.endsWith('/api/productos') && method === 'GET') return Response.json(rows)
      if (url.endsWith('/api/productos') && method === 'POST') {
        const created = JSON.parse(String(init?.body)); rows.push(created); return Response.json(created, { status: 201 })
      }
      if (url.endsWith('/test-one') && method === 'PATCH') {
        Object.assign(rows[0], JSON.parse(String(init?.body))); return Response.json(rows[0])
      }
      if (url.endsWith('/test-one') && method === 'DELETE') { rows.shift(); return new Response(null, { status: 204 }) }
      return Response.json({ message: 'not found' }, { status: 404 })
    }))
    expect((await api.list())[0].stock).toBe(17)
    await api.create({ ...product, id: 'test-two' })
    await api.update('test-one', { stock: 12, nombre: 'Editado' })
    await api.remove('test-one')
    expect(calls.map(({ init }) => init?.method ?? 'GET').filter((method) => method !== 'GET')).toEqual(['POST', 'PATCH', 'DELETE'])
    for (const { init } of calls.filter(({ init }) => ['POST', 'PATCH', 'DELETE'].includes(init?.method ?? ''))) {
      expect(init?.credentials).toBe('include')
      expect(new Headers(init?.headers).get('X-XSRF-TOKEN')).toBe('csrf-test')
    }
    expect(rows.length).toBe(1)
  })
})
