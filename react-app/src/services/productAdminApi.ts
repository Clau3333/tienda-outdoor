import type { Product } from '../data/productTypes'
import { authApi, AuthApiError } from './authApi'
import { parseProduct } from './catalogApi'

export type ProductPatch = Partial<Pick<Product, 'nombre' | 'descripcion' | 'precio' | 'categoria' | 'codigo' | 'stock' | 'stockCritico' | 'oferta'>>
export type ProductAdminApi = {
  list(): Promise<Product[]>
  create(product: Product): Promise<Product>
  update(id: string, patch: ProductPatch): Promise<Product>
  remove(id: string): Promise<void>
}

export function createProductAdminApi(api = authApi): ProductAdminApi {
  async function parseResponse(response: Response): Promise<Product | void> {
    if (!response.ok) {
      let message = `La API de productos respondió HTTP ${response.status}.`
      try {
        const body = await response.json() as { mensaje?: unknown; message?: unknown }
        const detail = body.mensaje ?? body.message
        if (typeof detail === 'string') message = detail
      } catch { /* Errores HTTP sin JSON. */ }
      throw new AuthApiError(message, response.status)
    }
    if (response.status === 204) return
    return parseProduct(await response.json())
  }
  return {
    async list() {
      const response = await api.request('/api/productos')
      if (!response.ok) { await parseResponse(response); return [] }
      const body: unknown = await response.json()
      if (!Array.isArray(body)) throw new AuthApiError('La API no devolvió una lista de productos.', 502)
      return body.map(parseProduct)
    },
    async create(product) {
      return await parseResponse(await api.request('/api/productos', { method: 'POST', body: JSON.stringify(product) })) as Product
    },
    async update(id, patch) {
      return await parseResponse(await api.request(`/api/productos/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(patch) })) as Product
    },
    async remove(id) {
      await parseResponse(await api.request(`/api/productos/${encodeURIComponent(id)}`, { method: 'DELETE' }))
    },
  }
}
export const productAdminApi = createProductAdminApi()
