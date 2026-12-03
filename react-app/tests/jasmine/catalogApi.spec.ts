import { CatalogApiError, fetchProductById, fetchProducts, parseProduct, refreshCatalog } from '../../src/services/catalogApi'
import type { Product } from '../../src/data/productTypes'

const productoPrueba: Product = {
  id: 'chaqueta-cordillera',
  productoId: 8,
  nombre: 'Chaqueta Cordillera',
  descripcion: 'Impermeable y respirable.',
  precio: 59990,
  categoria: 'Chaquetas',
  imagen: 'img/chaqueta-cordillera.png',
  colores: [{ nombre: 'Amarillo', color: '#e3a91c', imagen: 'img/chaqueta-cordillera.png' }],
  stock: 10,
}

describe('API pública de catálogo', () => {
  let fetchSpy: jasmine.Spy<typeof fetch>

  beforeEach(() => {
    fetchSpy = spyOn(globalThis, 'fetch')
  })

  function response(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  it('consulta la lista por ruta relativa y conserva la respuesta del backend', async () => {
    fetchSpy.and.returnValue(Promise.resolve(response([productoPrueba])))

    await expectAsync(fetchProducts()).toBeResolvedTo([productoPrueba])
    expect(fetchSpy.calls.mostRecent().args[0]).toBe('/api/productos')
  })

  it('acepta una lista vacía sin completarla con datos locales', async () => {
    fetchSpy.and.returnValue(Promise.resolve(response([])))

    await expectAsync(fetchProducts()).toBeResolvedTo([])
  })

  it('mantiene separados el ID público y productoId, y no inventa una correspondencia ausente', () => {
    expect(parseProduct(productoPrueba)).toEqual(productoPrueba)
    expect(() => parseProduct({ ...productoPrueba, productoId: '8' })).toThrowError(CatalogApiError)
    const respuestaAnterior = { ...productoPrueba }
    delete respuestaAnterior.productoId
    expect(parseProduct(respuestaAnterior).productoId).toBeUndefined()
  })

  it('devuelve el stock del catálogo vuelto a consultar', async () => {
    fetchSpy.and.returnValue(Promise.resolve(response([{ ...productoPrueba, stock: 6 }])))
    const refreshed = await refreshCatalog()
    expect(refreshed?.[0].productoId).toBe(8)
    expect(refreshed?.[0].stock).toBe(6)
  })

  it('consulta el identificador público codificado en la ruta relativa', async () => {
    fetchSpy.and.returnValue(Promise.resolve(response(productoPrueba)))

    await expectAsync(fetchProductById('chaqueta cordillera')).toBeResolvedTo(productoPrueba)
    expect(fetchSpy.calls.mostRecent().args[0]).toBe('/api/productos/chaqueta%20cordillera')
  })

  it('propaga los errores HTTP del backend con su estado y mensaje', async () => {
    fetchSpy.and.returnValue(Promise.resolve(response({ mensaje: 'Servicio no disponible.' }, 503)))

    await expectAsync(fetchProducts()).toBeRejectedWithError(CatalogApiError, 'Servicio no disponible.')
  })
})
