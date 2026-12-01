import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useCatalogProduct } from '../services/catalogApi'
import { cartRepository, useCart } from '../services/cartStore'
import { productAvailability, unitsInCart } from '../services/productInventory'
import ProductCard from '../components/ProductCard'
import QuantitySelector from '../components/QuantitySelector'

export default function ProductoDetalle() {
  const [params] = useSearchParams()
  const productId = params.get('id') ?? ''
  const { product, loading, error, status, retry } = useCatalogProduct(productId)
  const [quantity, setQuantity] = useState(1)
  const { items: cartItems } = useCart()
  const availability = product ? productAvailability(product.stock, unitsInCart(cartItems, product.id)) : null
  if (loading) return <main className="container py-5 catalogo-page"><Link to="/productos.html">Volver a productos</Link><p role="status" aria-live="polite">Cargando producto…</p></main>
  if (error && status !== 404) return <main className="container py-5 catalogo-page"><Link to="/productos.html">Volver a productos</Link><div className="alert alert-danger mt-3" role="alert"><p>{error}</p><button type="button" className="btn btn-outline-secondary" onClick={retry}>Reintentar</button></div></main>
  return <main className="container py-5 catalogo-page">
    <Link to="/productos.html">Volver a productos</Link>
    {error && <p role="alert">{error}</p>}
    {!product ? <><h1>Producto no encontrado</h1><p>El identificador no existe o el producto ya no está disponible.</p></> : <>
      <h1 id="detalleNombre">{product.nombre}</h1><p id="detalleCategoria">{product.categoria}</p>
      <div className="catalogo-grid"><ProductCard key={product.id} imageId="detalleImagen" isDetailView product={product} onAdd={(item, stockLimit) => {
        if (!Number.isSafeInteger(quantity) || quantity < 1) throw new Error('Cantidad inválida')
        cartRepository.add({ ...item, cantidad: quantity }, stockLimit)
      }} /></div>
      <p className="form-label mt-3">Cantidad</p>
      <QuantitySelector label={`Cantidad de ${product.nombre}`} value={quantity} max={availability?.available ?? 0} disabled={!availability || availability.stock === null || availability.available === 0} onChange={setQuantity} />
      <details className="mt-3"><summary>Información del producto</summary><p>{product.descripcion}</p><p>Precio por unidad. Entrega y pago simulados disponibles en el carrito.</p></details>
    </>}
  </main>
}
