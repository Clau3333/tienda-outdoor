export type CartUnits = { id: string; cantidad: number }
export type ProductAvailability = { stock: number | null; inCart: number; available: number | null; label: string }

export function purchasableStock(stock: number | undefined): number | null {
  if (typeof stock !== 'number' || !Number.isFinite(stock) || stock < 0) return null
  const units = Math.floor(stock)
  return Number.isSafeInteger(units) ? units : null
}

export function unitsInCart(items: CartUnits[], productId: string): number {
  return items.reduce((sum, item) => sum + (item.id === productId ? item.cantidad : 0), 0)
}

export function productAvailability(stock: number | undefined, inCart: number): ProductAvailability {
  const quantity = purchasableStock(stock)
  if (quantity === null) return { stock: null, inCart, available: null, label: 'Disponibilidad no informada' }
  if (quantity === 0) return { stock: 0, inCart, available: 0, label: 'Agotado' }
  const available = Math.max(0, quantity - inCart)
  return { stock: quantity, inCart, available, label: 'Disponibles para anadir: ' + available + ' ' + (available === 1 ? 'unidad' : 'unidades') }
}
