import { authApi, AuthApiError } from './authApi.ts'

export type CompraItem = { productoId: number; cantidad: number }
export type BoletaDetalle = { productoId: number; nombre: string; precioUnitario: number; cantidad: number }
export type Boleta = { id: number; correo: string; creadaEn: string; total: number; detalles: BoletaDetalle[] }

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function parseBoleta(value: unknown): Boleta {
  if (!record(value) || !Number.isSafeInteger(value.id) || typeof value.correo !== 'string'
    || typeof value.creadaEn !== 'string' || typeof value.total !== 'number' || !Number.isFinite(value.total)
    || !Array.isArray(value.detalles) || !value.detalles.every((detail) => record(detail)
      && Number.isSafeInteger(detail.productoId) && typeof detail.nombre === 'string'
      && typeof detail.precioUnitario === 'number' && Number.isFinite(detail.precioUnitario)
      && typeof detail.cantidad === 'number' && Number.isFinite(detail.cantidad))) {
    throw new AuthApiError('La API devolvió una boleta incompatible con su contrato.', 502)
  }
  return value as Boleta
}

async function errorFrom(response: Response) {
  let message = ''
  try {
    const body: unknown = await response.json()
    if (record(body)) {
      const detail = body.message ?? body.mensaje ?? body.detail
      if (typeof detail === 'string') message = detail
    }
  } catch { /* La respuesta puede venir sin cuerpo JSON. */ }
  return new AuthApiError(message || `La API de compras respondió HTTP ${response.status}.`, response.status)
}

export function createBoletaApi(api = authApi) {
  async function list(path: string): Promise<Boleta[]> {
    const response = await api.request(path)
    if (!response.ok) throw await errorFrom(response)
    const body: unknown = await response.json()
    if (!Array.isArray(body)) throw new AuthApiError('La API no devolvió una lista de boletas.', 502)
    return body.map(parseBoleta)
  }
  return {
    listMine: () => list('/api/boletas/mis-compras'),
    listAll: () => list('/api/boletas'),
    async create(items: CompraItem[]): Promise<Boleta> {
      if (!items.length || items.some((item) => !Number.isSafeInteger(item.productoId) || item.productoId <= 0
        || !Number.isFinite(item.cantidad) || item.cantidad <= 0)) {
        throw new AuthApiError('La compra debe incluir productos válidos.', 400)
      }
      const response = await api.request('/api/boletas', {
        method: 'POST', body: JSON.stringify({ items }),
      })
      if (!response.ok) throw await errorFrom(response)
      return parseBoleta(await response.json())
    },
  }
}

export const boletaApi = createBoletaApi()

/** Maps the numeric identifier returned by ProductoResponse to the purchase contract. */
export function toCompraItem(productoId: number | undefined, cantidad: number): CompraItem {
  if (!Number.isFinite(cantidad) || cantidad <= 0) throw new AuthApiError('La cantidad debe ser mayor que cero.', 400)
  if (!Number.isSafeInteger(productoId) || (productoId as number) <= 0) {
    throw new AuthApiError('El catálogo no entregó un productoId numérico válido. No se envió ninguna compra.', 422)
  }
  return { productoId: productoId as number, cantidad }
}

export function mapCartToCompraItems(
  items: Array<{ id: string; cantidad: number }>,
  products: Array<{ id: string; productoId?: number }>,
): CompraItem[] {
  const grouped = new Map<number, number>()
  for (const item of items) {
    const productoId = products.find((product) => product.id === item.id)?.productoId
    const compra = toCompraItem(productoId, item.cantidad)
    grouped.set(compra.productoId, (grouped.get(compra.productoId) ?? 0) + compra.cantidad)
  }
  return [...grouped].map(([productoId, cantidad]) => ({ productoId, cantidad }))
}
