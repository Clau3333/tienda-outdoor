import { createAuthApi } from '../../src/services/authApi'
import { createBoletaApi, mapCartToCompraItems, toCompraItem } from '../../src/services/boletaApi'

const receipt = { id: 9, correo: 'cliente@duoc.cl', creadaEn: '2026-12-02T12:00:00Z', total: 200, detalles: [{ productoId: 8, nombre: 'Polar', precioUnitario: 100, cantidad: 2 }] }
describe('Contrato HTTP de boletas', () => {
  it('lee historial y detalle a partir de respuesta del backend', async () => {
    const api = createBoletaApi({ request: async () => Response.json([receipt]) } as never)
    expect((await api.listMine())[0].id).toBe(9)
    expect((await api.listAll())[0].detalles[0].productoId).toBe(8)
  })
  it('mapea el ID público mediante productoId numérico y agrupa variantes', () => {
    expect(mapCartToCompraItems([
      { id: 'chaqueta-cordillera', cantidad: 1 }, { id: 'chaqueta-cordillera', cantidad: 2 },
    ], [{ id: 'chaqueta-cordillera', productoId: 8 }])).toEqual([{ productoId: 8, cantidad: 3 }])
    expect(() => toCompraItem(undefined, 1)).toThrowError(/productoId numérico válido/)
    expect(() => toCompraItem(8.5, 1)).toThrowError(/productoId numérico válido/)
  })
  it('envía la forma documentada con CSRF y acepta solo la boleta recibida', async () => {
    const calls: Array<[string, RequestInit | undefined]> = []
    const api = createBoletaApi(createAuthApi(async (input, init) => {
      const path = String(input); calls.push([path, init])
      return path.endsWith('/csrf') ? Response.json({ token: 'csrf' }) : Response.json(receipt)
    }))
    expect(await api.create([{ productoId: 8, cantidad: 2 }])).toEqual(receipt)
    const request = calls.find(([path]) => path === '/api/boletas')![1]!
    expect(JSON.parse(String(request.body))).toEqual({ items: [{ productoId: 8, cantidad: 2 }] })
    expect(new Headers(request.headers).get('X-XSRF-TOKEN')).toBe('csrf')
  })
  it('expone status y mensaje HTTP de stock insuficiente', async () => {
    const api = createBoletaApi({ request: async () => Response.json({ message: 'Stock insuficiente' }, { status: 409 }) } as never)
    await expectAsync(api.create([{ productoId: 8, cantidad: 99 }])).toBeRejectedWith(jasmine.objectContaining({ status: 409, message: 'Stock insuficiente' }))
  })
})
