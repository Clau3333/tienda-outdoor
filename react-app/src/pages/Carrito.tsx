import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { cartRepository, cartState, useCart } from '../services/cartStore'
import { createCheckoutService, type Order, type PaymentResult } from '../services/checkoutService'
import { formatPrice, productImageUrl } from '../services/productSelection'
import type { CartItem } from '../services/cartRepository'
import './Carrito.css'
import DeliveryForm from '../components/DeliveryForm'
import QuantitySelector from '../components/QuantitySelector'
import { useCatalogProducts } from '../services/catalogApi'
import { productAvailability, purchasableStock, unitsInCart } from '../services/productInventory'
import '../components/productInventory.css'
import { deliveryFor, emptyDelivery, validateDelivery } from '../services/commerceService'
import { useSession } from '../services/sessionStore'

const checkout = createCheckoutService({
  getItem: (key) => window.localStorage.getItem(key),
  setItem: (key, value) => window.localStorage.setItem(key, value),
}, cartRepository)

export default function Carrito() {
  const { user } = useSession()
  return <CartContent key={user?.correo ?? 'visitante'} />
}
function CartContent() {
  const { user } = useSession()
  const [delivery, setDelivery] = useState(() => {
    try { return deliveryFor(localStorage, user) } catch { return { ...emptyDelivery } }
  })
  const { items, total, error: storageError } = useCart()
  const { products, loading: stockLoading, error: stockError } = useCatalogProducts()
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
  const [result, setResult] = useState<PaymentResult>('aprobado')
  const [receipt, setReceipt] = useState<Order | null>(null)
  const [warning, setWarning] = useState('')
  const [busy, setBusy] = useState(false)
  const submitting = useRef(false)
  const attempt = useRef<string | null>(null)

  function change(action: () => void, success = '') {
    try {
      action()
      setError('')
      setMessage(success)
    } catch {
      setError('No se pudo guardar el cambio. Se conserva el carrito anterior. Revisa el almacenamiento e inténtalo de nuevo.')
    }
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
    const deliveryError = validateDelivery(delivery)
    if (deliveryError) { setError(deliveryError); return }
    submitting.current = true
    setBusy(true)
    setError('')
    setMessage('')
    attempt.current ??= crypto.randomUUID()
    try {
      const run = () => checkout.pay(result, attempt.current!, delivery)
      // Chrome coordina las compras React entre pestañas del mismo origen.
      const response = navigator.locks ? await navigator.locks.request('albedo-checkout', run) : run()
      if (response.status === 'rechazado') {
        setError('Pago simulado rechazado. No se registró ninguna orden y tu carrito se conserva. Puedes volver a intentar.')
      } else {
        setReceipt(response.order)
        setWarning(response.warning)
      }
    } catch (cause) {
      setError(`No se pudo completar la compra. El carrito se conserva. ${cause instanceof Error ? cause.message : 'Revisa el almacenamiento e inténtalo de nuevo.'}`)
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }
  function retryCleanup() {
    if (!receipt) return
    try { setWarning(checkout.finish(receipt).warning); setError('') }
    catch { setError('No se pudo leer el carrito para completar su limpieza. La orden ya está guardada; no repitas el pago.') }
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
        <h2 className="h4">Compra simulada aprobada</h2>
        <p>Orden <strong>{receipt.numeroOrden}</strong> guardada. Total: {formatPrice(receipt.total)}. No se realizó ningún cobro real.</p>
        <p>Entrega: {receipt.entrega?.metodo === 'retiro' ? 'Retiro coordinado' : 'Domicilio'}. <Link to={`/pedido-detalle.html?id=${encodeURIComponent(receipt.id)}`}>Consultar pedido</Link></p>
        {warning && <p className="alert alert-warning">{warning}</p>}
        {warning ? <button type="button" className="btn btn-outline-secondary" onClick={retryCleanup}>Reintentar limpieza del carrito</button>
          : <Link className="btn btn-primary" to="/productos.html">Seguir comprando</Link>}
      </section>}
      {!items.length && !storageError && !receipt && <div className="alert alert-secondary" role="status">
        Tu carrito está vacío. <Link to="/productos.html">Ver productos</Link>
      </div>}
      {items.length > 0 && stockLoading && <p role="status">Verificando disponibilidad del catálogo…</p>}
      {items.length > 0 && stockError && <p role="alert">No se pudo verificar el stock: {stockError}</p>}
      {items.length > 0 && <>
        <div className="table-responsive">
          <table className="table align-middle carrito-tabla">
            <caption className="visually-hidden">Productos y variantes del carrito de compras</caption>
            <thead><tr>{['Producto', 'Color', 'Precio', 'Cantidad', 'Subtotal', 'Acciones'].map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>{items.map((item) => <tr key={JSON.stringify([item.id, item.color])}>
              <td data-label="Producto"><div className="carrito-producto">
                <img src={productImageUrl(item.imagen)} alt={item.nombre} width={60} height={70} />
                <span>{item.nombre}</span>
              </div></td>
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
                aria-label={`Eliminar ${item.nombre}, ${item.color || 'sin color'}`}
                disabled={busy || !!storageError || !!receipt}
                onClick={() => change(() => cartRepository.remove(item.id, item.color), 'Producto eliminado del carrito.')}>Eliminar</button></td>
            </tr>)}</tbody>
          </table>
        </div>
        <div className="carrito-resumen">
          <button type="button" className="btn btn-outline-secondary" disabled={busy || !!storageError || !!receipt}
            onClick={() => change(cartRepository.clear, 'Carrito vaciado.')}>Vaciar carrito</button>
          <p className="carrito-total fw-bold mb-0" aria-live="polite">Total: {formatPrice(total)}</p>
        </div>
        {!receipt && <section className="carrito-pago mt-4" aria-labelledby="pago-titulo">
          <h2 id="pago-titulo" className="h4">Pago simulado · demostración académica</h2>
          <p>No se solicitan datos bancarios ni se realizan cobros reales. Elige el resultado para probar ambos escenarios.</p>
          <DeliveryForm value={delivery} onChange={setDelivery} disabled={busy} />
          <label htmlFor="resultado-pago" className="form-label">Resultado de la demostración</label>
          <select id="resultado-pago" className="form-select" value={result} disabled={busy} onChange={(event) => setResult(event.target.value as PaymentResult)}>
            <option value="aprobado">Pago aprobado</option><option value="rechazado">Pago rechazado</option>
          </select>
          <button type="button" className="btn btn-primary mt-3" disabled={busy || !!storageError} onClick={pay}>
            {busy ? 'Procesando demostración…' : 'Finalizar compra'}
          </button>
        </section>}
      </>}
    </main>
  )
}
