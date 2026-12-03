import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { boletaApi } from '../services/boletaApi'
import type { Boleta } from '../services/boletaApi'
import { formatPrice } from '../services/productSelection'
import { useSession } from '../services/sessionStore'

export default function Pedidos() {
  const { user } = useSession()
  const [params] = useSearchParams()
  const [orders, setOrders] = useState<Boleta[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const id = params.get('id')
  const isAdmin = !!user?.roles.includes('Administrador')
  const isSeller = !!user?.roles.includes('Vendedor')
  const staff = isAdmin || isSeller
  useEffect(() => {
    let active = true
    const timer = window.setTimeout(() => {
      const request = staff ? boletaApi.listAll() : boletaApi.listMine()
      void request.then((rows) => { if (active) { setOrders(rows); setError('') } })
        .catch((cause: unknown) => { if (active) { setError(cause instanceof Error ? cause.message : 'No se pudieron cargar las compras.'); setOrders([]) } })
        .finally(() => { if (active) setLoading(false) })
    }, 0)
    return () => { active = false; window.clearTimeout(timer) }
  }, [staff, attempt])

  const order = orders.find((row) => String(row.id) === id)
  const backHref = isAdmin ? '/admin-ordenes.html' : isSeller ? '/vendedor-ordenes.html' : '/mis-pedidos.html'
  const detailHref = isAdmin ? '/admin-orden-detalle.html' : isSeller ? '/vendedor-orden-detalle.html' : '/pedido-detalle.html'
  const title = id ? 'Detalle de compra' : staff ? 'Órdenes de compra' : 'Mis compras'
  return <main className="container py-5">
    <h1>{title}</h1>
    {loading && <p role="status">Cargando compras…</p>}
    {error && <div className="alert alert-danger" role="alert">{error} <button className="btn btn-outline-danger btn-sm ms-2" onClick={() => { setLoading(true); setAttempt((value) => value + 1) }}>Reintentar</button></div>}
    {!loading && !error && id && !order && <p className="alert alert-warning" role="status">No se encontró esa compra o el servidor no autoriza su consulta.</p>}
    {!loading && !error && order && <>
      <h2>Boleta #{order.id}</h2>
      <p>{new Date(order.creadaEn).toLocaleString('es-CL')} · Cliente: {order.correo}</p>
      <div className="table-responsive"><table className="table align-middle">
        <caption>Detalle de la boleta #{order.id}</caption>
        <thead><tr><th>Producto</th><th>ID producto</th><th>Precio unitario</th><th>Cantidad</th><th>Subtotal</th></tr></thead>
        <tbody>{order.detalles.map((item, index) => <tr key={`${item.productoId}-${index}`}>
          <td>{item.nombre}</td><td>{item.productoId}</td><td>{formatPrice(item.precioUnitario)}</td><td>{item.cantidad}</td><td>{formatPrice(item.precioUnitario * item.cantidad)}</td>
        </tr>)}</tbody>
      </table></div>
      <p>Total: <strong>{formatPrice(order.total)}</strong></p>
      <Link to={backHref}>Volver a compras</Link>
    </>}
    {!loading && !error && !id && orders.length === 0 && <p role="status">No hay compras registradas.</p>}
    {!loading && !error && !id && orders.length > 0 && <div className="table-responsive">
      <table className="table align-middle"><thead><tr><th>Boleta</th><th>Fecha</th><th>Correo</th><th>Productos</th><th>Total</th><th>Detalle</th></tr></thead>
        <tbody>{orders.map((row) => <tr key={row.id}><td>#{row.id}</td><td>{new Date(row.creadaEn).toLocaleString('es-CL')}</td><td>{row.correo}</td><td>{row.detalles.length}</td><td>{formatPrice(row.total)}</td>
          <td><Link to={`${detailHref}?id=${encodeURIComponent(row.id)}`}>Ver detalle</Link></td></tr>)}</tbody>
      </table>
    </div>}
  </main>
}
