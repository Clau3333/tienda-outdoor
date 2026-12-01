import { productAvailability, purchasableStock, unitsInCart } from '../../src/services/productInventory'

describe('Inventario de productos', () => {
  it('acepta stock entero y descarta valores ausentes o no validos', () => {
    expect(purchasableStock(10)).toBe(10)
    expect(purchasableStock(2.9)).toBe(2)
    for (const stock of [undefined, -1, NaN, Infinity]) expect(purchasableStock(stock)).toBeNull()
  })
  it('suma cantidades de todas las variantes y calcula disponibilidad', () => {
    const cart = [{ id: 'p1', cantidad: 2 }, { id: 'p1', cantidad: 3 }, { id: 'p2', cantidad: 9 }]
    expect(unitsInCart(cart, 'p1')).toBe(5)
    expect(productAvailability(10, 5).available).toBe(5)
    expect(productAvailability(10, 12).available).toBe(0)
  })
  it('informa agotado solamente con stock fisico cero', () => {
    expect(productAvailability(0, 0).label).toBe('Agotado')
    expect(productAvailability(undefined, 0).label).toBe('Disponibilidad no informada')
  })
})
