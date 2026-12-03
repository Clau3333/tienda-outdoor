import { useEffect, useState, useSyncExternalStore } from 'react'
import type { Product, ProductColor } from '../data/productTypes'

const PRODUCTS_ENDPOINT = '/api/productos'

export class CatalogApiError extends Error {
  readonly status: number | null

  constructor(message: string, status: number | null = null) {
    super(message)
    this.status = status
    this.name = 'CatalogApiError'
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function parseProduct(value: unknown): Product {
  if (!isRecord(value)
    || typeof value.id !== 'string'
    || typeof value.nombre !== 'string'
    || typeof value.descripcion !== 'string'
    || typeof value.precio !== 'number'
    || !Number.isFinite(value.precio)
    || typeof value.categoria !== 'string'
    || typeof value.imagen !== 'string'
    || !Array.isArray(value.colores)) {
    throw new CatalogApiError('La API devolvió un producto incompatible con el contrato de React.')
  }

  if (value.productoId !== undefined
    && (!Number.isSafeInteger(value.productoId) || (value.productoId as number) <= 0)) {
    throw new CatalogApiError('La API devolvió un productoId numérico inválido.')
  }

  const colores = value.colores
  if (!colores.every((color) => isRecord(color)
    && typeof color.nombre === 'string'
    && typeof color.color === 'string'
    && typeof color.imagen === 'string')) {
    throw new CatalogApiError('La API devolvió colores incompatibles con el contrato de React.')
  }

  const producto: Product = {
    id: value.id,
    nombre: value.nombre,
    descripcion: value.descripcion,
    precio: value.precio,
    categoria: value.categoria,
    imagen: value.imagen,
    colores: colores as ProductColor[],
  }
  if (typeof value.productoId === 'number') producto.productoId = value.productoId
  if (typeof value.codigo === 'string') producto.codigo = value.codigo
  if (typeof value.stock === 'number') producto.stock = value.stock
  if (typeof value.stockCritico === 'number' || value.stockCritico === '') {
    producto.stockCritico = value.stockCritico
  }
  if (typeof value.oferta === 'boolean') producto.oferta = value.oferta
  return producto
}

async function responseError(response: Response): Promise<CatalogApiError> {
  let message = ''
  try {
    const body: unknown = await response.json()
    if (isRecord(body)) {
      const detail = typeof body.mensaje === 'string' ? body.mensaje : body.message
      if (typeof detail === 'string') message = detail
    }
  } catch {
    // Algunos errores del servidor no incluyen un cuerpo JSON.
  }
  return new CatalogApiError(message || `La API de productos respondió HTTP ${response.status}.`, response.status)
}

export async function fetchProducts(signal?: AbortSignal): Promise<Product[]> {
  const response = await fetch(PRODUCTS_ENDPOINT, {
    headers: { Accept: 'application/json' },
    signal,
  })
  if (!response.ok) throw await responseError(response)
  const body: unknown = await response.json()
  if (!Array.isArray(body)) {
    throw new CatalogApiError('La API de productos no devolvió una lista.', response.status)
  }
  return body.map(parseProduct)
}

export async function fetchProductById(id: string, signal?: AbortSignal): Promise<Product> {
  const response = await fetch(`${PRODUCTS_ENDPOINT}/${encodeURIComponent(id)}`, {
    headers: { Accept: 'application/json' },
    signal,
  })
  if (!response.ok) throw await responseError(response)
  return parseProduct(await response.json())
}

type CatalogSnapshot = { products: Product[]; loading: boolean; error: string }
const subscribers = new Set<() => void>()
let catalogSnapshot: CatalogSnapshot = { products: [], loading: true, error: '' }
let catalogRequested = false
let catalogPending: Promise<void> | null = null

function notifyCatalogSubscribers() {
  subscribers.forEach((subscriber) => subscriber())
}

function errorMessage(error: unknown): string {
  if (error instanceof CatalogApiError) return error.message
  return 'No se pudo conectar con la API de productos.'
}

function loadCatalog(force = false): Promise<void> {
  if (catalogPending) return force ? catalogPending.then(() => loadCatalog(true)) : catalogPending
  if (!force && catalogRequested) return Promise.resolve()
  catalogRequested = true
  catalogSnapshot = { ...catalogSnapshot, loading: true, error: '' }
  notifyCatalogSubscribers()

  catalogPending = fetchProducts()
    .then((products) => {
      catalogSnapshot = { products, loading: false, error: '' }
      notifyCatalogSubscribers()
    })
    .catch((error: unknown) => {
      catalogRequested = false
      catalogSnapshot = { ...catalogSnapshot, loading: false, error: errorMessage(error) }
      notifyCatalogSubscribers()
    })
    .finally(() => { catalogPending = null })
  return catalogPending
}

export function refreshCatalog(): Promise<Product[] | null> {
  return loadCatalog(true).then(() => catalogSnapshot.error ? null : catalogSnapshot.products)
}

export function useCatalogProducts() {
  const state = useSyncExternalStore(
    (subscriber) => {
      subscribers.add(subscriber)
      return () => subscribers.delete(subscriber)
    },
    () => catalogSnapshot,
    () => catalogSnapshot,
  )

  useEffect(() => { void loadCatalog() }, [])

  return {
    ...state,
    retry: () => {
      catalogRequested = false
      void loadCatalog(true)
    },
  }
}

type ProductSnapshot = { requestKey: string; product: Product | null; loading: boolean; error: string; status: number | null }

export function useCatalogProduct(id: string) {
  const [attempt, setAttempt] = useState(0)
  const requestKey = `${id}:${attempt}`
  const [state, setState] = useState<ProductSnapshot>({
    requestKey: '', product: null, loading: false, error: '', status: null,
  })
  const current = state.requestKey === requestKey ? state : {
    requestKey, product: null, loading: Boolean(id), error: '', status: null,
  }

  useEffect(() => {
    if (!id) return
    const controller = new AbortController()
    fetchProductById(id, controller.signal)
      .then((product) => setState({ requestKey, product, loading: false, error: '', status: null }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        setState({
          requestKey,
          product: null,
          loading: false,
          error: errorMessage(error),
          status: error instanceof CatalogApiError ? error.status : null,
        })
      })
    return () => controller.abort()
  }, [id, attempt, requestKey])

  return {
    product: current.product,
    loading: current.loading,
    error: current.error,
    status: current.status,
    retry: () => setAttempt((value) => value + 1),
  }
}
