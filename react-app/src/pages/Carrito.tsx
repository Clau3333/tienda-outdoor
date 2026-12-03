import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { cartRepository, cartState, useCart } from '../services/cartStore'
import { AuthApiError } from '../services/authApi'
import { boletaApi, mapCartToCompraItems, type Boleta } from '../services/boletaApi'
import { formatPrice, productImageUrl } from '../services/productSelection'
import type { CartItem } from '../services/cartRepository'
import './Carrito.css'
import DeliveryForm from '../components/DeliveryForm'
import QuantitySelector from '../components/QuantitySelector'
import { refreshCatalog, useCatalogProducts } from '../services/catalogApi'
import { productAvailability, purchasableStock, unitsInCart } from '../services/productInventory'
import '../components/productInventory.css'
import { deliveryFor, emptyDelivery, validateDelivery } from '../services/commerceService'
import { useSession } from '../services/sessionStore'

export default function Carrito() {
  const { user } = useSession()
  return <CartContent key={user?.correo ?? 'visitante'} />
}

function CartContent() {
  const { user } = useSession()
  const canPurchase = !!user?.roles.some((role) => role === 'Cliente' || role === 'Administrador')
  const [delivery, setDelivery] = useState(() => deliveryFor(user) ?? { ...emptyDelivery })
  const { items, total, error: storageError } = useCart()
  const { products, loading: stockLoading, error: stockError } = useCatalogProducts()
  const checkoutMappingAvailable = items.length > 0 && items.every((item) => {
    const productoId = products.find((product) => product.id === item.id)?.productoId
    return Number.isSafeInteger(productoId) && (productoId as number) > 0
  })
  const stockFor = (id: string) => {
    const product = products.find((row) => row.id === id)
    return product ? purchasableStock(product.stock) : null
  }
  const maximumForRow = (item: CartItem) => {
    const stock = stockFor(item.id)
    if (stock === null) return item.cantidad
    return Math.max(item.cantidad, stock - (unitsInCart(items, item.id) - item.cantidad))
  }
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [receipt, setReceipt] = useState<Boleta | null>(null)
  const [warning, setWarning] = useState('')
  const [busy, setBusy] = useState(false)
  const submitting = useRef(false)

  function change(action: () => void, success = '') {
    try { action(); setError(''); setMessage(success) }
    catch { setError('No se pudo guardar el cambio. Se conserva el carrito anterior. Revisa el almacenamiento e inténtalo de nuevo.') }
  }

  function quantity(item: CartItem, amount: number) {
    if (!Number.isSafeInteger(amount) || amount < 1) {
      setError('La cantidad debe ser un número entero mayor que cero. Se conservó la cantidad anterior.')
      return
    }
    change(() => cartRepository.updateQuantity(item.id, item.color, amount, stockFor(item.id) ?? item.cantidad))
  }

  async function pay() {
    if (submitting.current || receipt) return
    if (!canPurchase) { setError('El backend permite comprar solo a clientes y administradores. Inicia sesión con un rol permitido.'); return }
    if (!checkoutMappingAvailable) { setError('El catálogo no entregó un productoId numérico válido para cada producto. No se envió ninguna compra.'); return }
    if (stockLoading || stockError) { setError('Verifica el catálogo y el stock antes de volver a intentar.'); return }
    const deliveryError = validateDelivery(delivery)
    if (deliveryError) { setError(deliveryError); return }
    submitting.current = true
    setBusy(true); setError(''); setMessage('')
    try {
      const compraItems = mapCartToCompraItems(items, products)
      const submit = () => boletaApi.create(compraItems)
      const serverReceipt = navigator.locks
        ? await navigator.locks.request('albedo-checkout', submit)
        : await submit()
      setReceipt(serverReceipt)
      const warnings: string[] = []
      try { cartRepository.clear() }
      catch { warnings.push('El servidor registró la compra, pero el carrito local no se pudo vaciar. No repitas la compra; elimina los productos manualmente.') }
      try {
        const refreshed = await refreshCatalog()
        if (!refreshed || compraItems.some((item) => !refreshed.some((product) =>
          product.productoId === item.productoId && typeof product.stock === 'number'))) {
          warnings.push('La compra fue confirmada, pero no se pudo actualizar el stock mostrado. Recarga el catálogo antes de comprar de nuevo.')
        }
      } catch {
        warnings.push('La compra fue confirmada, pero no se pudo actualizar el stock mostrado. Recarga el catálogo antes de comprar de nuevo.')
      }
      setWarning(warnings.join(' '))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo confirmar la compra con el servidor. El carrito se conserva.')
      if (cause instanceof AuthApiError && cause.status === 409) {
        try {
          if (!await refreshCatalog()) setWarning('El stock fue rechazado por el servidor, pero no se pudo actualizar el catálogo.')
        } catch { setWarning('El stock fue rechazado por el servidor, pero no se pudo actualizar el catálogo.') }
      }
    } finally { submitting.current = false; setBusy(false) }
  }

  return (
    <main className="container py-5 carrito-page">
      <p className="etiqueta">ALBEDO OUTDOOR</p>
      <h1 className="fs-1 mb-4">Carrito de compras</h1>
      {(storageError || error) && <div className="alert alert-danger" role="alert">{storageError || error}
        {storageError && <button type="button" className="btn btn-outline-secondary ms-2" onClick={cartState.refresh}>Reintentar lectura</button>}
      </div>}
      {message && <p role="status" className="alert alert-secondary">{message}</p>}
      {receipt && <section className="alert alert-success" role="status" aria-label="Confirmación de compra">
        <h2 className="h4">Compra confirmada por el servidor</h2>
        <p>Boleta <strong>#{receipt.id}</strong> registrada para {receipt.correo}. Total: {formatPrice(receipt.total)}.</p>
        <p><Link to={`/pedido-detalle.html?id=${encodeURIComponent(receipt.id)}`}>Consultar compra</Link></p>
        {warning && <p className="alert alert-warning">{warning}</p>}
        <Link className="btn btn-primary" to="/productos.html">Seguir comprando</Link>
      </section>}
      {!items.length && !storageError && !receipt && <div className="alert alert-secondary" role="status">
        Tu carrito está vacío. <Link to="/productos.html">Ver productos</Link>
      </div>}
      {items.length > 0 && stockLoading && <p role="status">Verificando disponibilidad del catálogo…</p>}
      {items.length > 0 && stockError && <p role="alert">No se pudo verificar el stock: {stockError}</p>}
      {items.length > 0 && <>
        <div className="table-responsive"><table className="table align-middle carrito-tabla">
          <caption className="visually-hidden">Productos y variantes del carrito de compras</caption>
          <thead><tr>{['Producto', 'Color', 'Precio', 'Cantidad', 'Subtotal', 'Acciones'].map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{items.map((item) => <tr key={JSON.stringify([item.id, item.color])}>
            <td data-label="Producto"><div className="carrito-producto"><img src={productImageUrl(item.imagen)} alt={item.nombre} width={60} height={70} /><span>{item.nombre}</span></div></td>
            <td data-label="Color">{item.color || 'Sin especificar'}</td>
            <td data-label="Precio">{formatPrice(item.precio)}</td>
            <td data-label="Cantidad"><div className="carrito-cantidad"><QuantitySelector value={item.cantidad}
              label={`Cantidad de ${item.nombre}, ${item.color || 'sin color'}`} max={maximumForRow(item)}
              disabled={busy || !!storageError || !!receipt} onChange={(amount) => quantity(item, amount)} />
              <small className={stockFor(item.id) === 0 ? 'albedo-stock-status albedo-stock-status--agotado' : 'albedo-stock-status'} role="status">
                {productAvailability(products.find((row) => row.id === item.id)?.stock, unitsInCart(items, item.id)).label}
              </small></div></td>
            <td data-label="Subtotal">{formatPrice(item.precio * item.cantidad)}</td>
            <td data-label="Acciones"><button type="button" className="btn btn-outline-danger btn-sm"
              aria-label={`Eliminar ${item.nombre}, ${item.color || 'sin color'}`} disabled={busy || !!storageError || !!receipt}
              onClick={() => change(() => cartRepository.remove(item.id, item.color), 'Producto eliminado del carrito.')}>Eliminar</button></td>
          </tr>)}</tbody>
        </table></div>
        <div className="carrito-resumen">
          <button type="button" className="btn btn-outline-secondary" disabled={busy || !!storageError || !!receipt}
            onClick={() => change(cartRepository.clear, 'Carrito vaciado.')}>Vaciar carrito</button>
          <p className="carrito-total fw-bold mb-0" aria-live="polite">Total: {formatPrice(total)}</p>
        </div>
        {!receipt && <section className="carrito-pago mt-4" aria-labelledby="pago-titulo">
          <h2 id="pago-titulo" className="h4">Finalizar compra</h2>
          <p>La boleta y el stock se confirman desde el servidor. El contrato actual de boletas no incluye datos de entrega.</p>
          {!canPurchase && <p className="alert alert-warning" role="alert">{user ? 'Tu rol no permite comprar según la política del backend.' : <>Inicia sesión como cliente para comprar. <Link to="/login.html">Iniciar sesión</Link></>}</p>}
          {canPurchase && !checkoutMappingAvailable && <p className="alert alert-warning" role="alert">La compra está bloqueada hasta que el catálogo entregue el `productoId` numérico requerido por `/api/boletas`.</p>}
          <DeliveryForm value={delivery} onChange={setDelivery} disabled={busy} />
          <button type="button" className="btn btn-primary mt-3" disabled={busy || !!storageError || !canPurchase || !checkoutMappingAvailable || stockLoading || !!stockError} onClick={pay}>
            {busy ? 'Procesando compra…' : 'Finalizar compra'}
          </button>
        </section>}
      </>}
    </main>
  )
}
