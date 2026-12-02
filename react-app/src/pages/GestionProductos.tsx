import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useSession } from '../services/sessionStore'
import { categoryDefinitions } from '../data/products'
import type { Product } from '../data/productTypes'
import { formatPrice } from '../services/productSelection'
import { productAdminApi } from '../services/productAdminApi'
import type { ProductAdminApi } from '../services/productAdminApi'
import TextField from '../components/ui/TextField'

const blank = (): Product => ({ id: '', codigo: '', nombre: '', descripcion: '', categoria: 'Chaquetas', precio: 0, stock: undefined, stockCritico: '', imagen: 'img/logo-albedo.png', colores: [] })
type Props = { api?: ProductAdminApi }

export default function GestionProductos({ api = productAdminApi }: Props) {
  const { user } = useSession()
  const admin = user?.tipoUsuario === 'Administrador'
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<string | null>(null)
  const [form, setForm] = useState(blank)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const load = useCallback(async () => {
    try { setProducts(await api.list()); setError('') }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'No se pudieron cargar los productos.') }
    finally { setLoading(false) }
  }, [api])
  useEffect(() => { const timer = window.setTimeout(() => { void load() }, 0); return () => window.clearTimeout(timer) }, [load])

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!admin) { setError('Acceso no permitido.'); return }
    if (!/^[a-z0-9-]+$/.test(form.id) || !form.nombre.trim() || form.nombre.length > 100 || form.descripcion.length > 500 || (form.codigo?.length ?? 0) < 3
      || !categoryDefinitions.some((c) => c.nombre === form.categoria) || !Number.isFinite(form.precio) || form.precio < 0 || (!editing && !Number.isFinite(form.stock)) || (form.stock !== undefined && (!Number.isFinite(form.stock) || form.stock < 0))
      || (form.stockCritico !== '' && (!Number.isFinite(form.stockCritico) || Number(form.stockCritico) < 0))) {
      setError('Revisa ID, código, nombre, categoría, precio y stock no negativo.'); return
    }
    try {
      if (editing) {
        const { nombre, descripcion, precio, categoria, codigo, stock, stockCritico, oferta } = form
        await api.update(editing, { nombre, descripcion, precio, categoria, codigo, stock, stockCritico, oferta })
      } else await api.create(form)
      setEditing(null); setForm(blank()); setMessage('Producto guardado en el catálogo.'); setError('')
      await load()
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'No se pudo guardar el producto.'); setMessage('') }
  }

  async function remove(product: Product) {
    if (!admin || !window.confirm(`¿Eliminar ${product.nombre} del catálogo?`)) return
    try {
      await api.remove(product.id)
      setProducts((current) => current.filter((item) => item.id !== product.id))
      setMessage('Producto eliminado del catálogo.'); setError('')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'No se pudo eliminar el producto.') }
  }

  return <main className="container py-5"><h1>{admin ? 'Administrar productos' : 'Productos · vendedor'}</h1>
    <p>El catálogo y las existencias se consultan desde el backend ALBEDO.</p>
    {error && <p role="alert" className="alert alert-danger">{error}</p>}{message && <p role="status">{message}</p>}
    <TextField label="Buscar en gestión" value={query} onChange={(e) => setQuery(e.target.value)} />
    {loading && <p role="status">Cargando catálogo…</p>}
    <div className="table-responsive mt-3"><table className="table commerce-table"><caption>Productos y stock</caption><thead><tr><th>Producto</th><th>Código</th><th>Precio</th><th>Stock</th><th>Acciones</th></tr></thead><tbody>{products.filter((p) => `${p.nombre} ${p.codigo ?? ''}`.toLowerCase().includes(query.toLowerCase())).map((p) => <tr key={p.id}><td><Link to={`/producto-detalle.html?id=${encodeURIComponent(p.id)}`}>{p.nombre}</Link>{p.oferta && ' · Oferta'}</td><td>{p.codigo ?? '—'}</td><td>{formatPrice(p.precio)}</td><td>{p.stock ?? 'Sin dato'}{typeof p.stockCritico === 'number' && (p.stock ?? Infinity) <= p.stockCritico && ' · Stock crítico'}</td><td>{admin && <div className="commerce-actions"><button type="button" className="btn btn-outline-secondary" onClick={() => { setEditing(p.id); setForm(structuredClone(p)); setError('') }}>Editar {p.nombre}</button><button type="button" className="btn btn-outline-danger" onClick={() => void remove(p)}>Eliminar {p.nombre}</button></div>}</td></tr>)}</tbody></table></div>
    {admin && <form onSubmit={(event) => void save(event)} className="commerce-form"><h2>{editing ? 'Editar producto' : 'Crear producto'}</h2>
      <div className="row g-3">{([['id', 'ID'], ['codigo', 'Código'], ['nombre', 'Nombre'], ['descripcion', 'Descripción']] as const).map(([key, label]) => <div className="col-12 col-md-6" key={key}><TextField label={label} id={`gestion-${key}`} required value={form[key] ?? ''} disabled={key === 'id' && editing !== null} maxLength={key === 'descripcion' ? 500 : 100} onChange={(e) => setForm({ ...form, [key]: e.target.value })} /></div>)}</div>
      <label className="form-label mt-3" htmlFor="gestion-categoria">Categoría</label><select id="gestion-categoria" className="form-select" value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })}>{categoryDefinitions.map((c) => <option key={c.anchor}>{c.nombre}</option>)}</select>
      <div className="row g-3 mt-1">{([['precio', 'Precio'], ['stock', 'Stock'], ['stockCritico', 'Stock crítico (opcional)']] as const).map(([key, label]) => <div key={key} className="col-12 col-md-4"><TextField label={label} id={`gestion-${key}`} type="number" min={0} step={key === 'precio' ? 'any' : 1} value={form[key] ?? ''} required={key === 'stock' && editing === null} onChange={(e) => setForm({ ...form, [key]: key === 'stockCritico' && !e.target.value ? '' : Number(e.target.value) })} /></div>)}</div>
      <p>Los productos nuevos usan la imagen de marca como marcador; las imágenes y variantes existentes se conservan al editar.</p>
      <label><input type="checkbox" checked={form.oferta ?? false} onChange={(e) => setForm({ ...form, oferta: e.target.checked })} /> Marcar como oferta (sin cambiar el precio)</label>
      <div className="commerce-actions"><button className="btn btn-primary" disabled={loading}>Guardar producto</button><button type="button" className="btn btn-outline-secondary" onClick={() => { setForm(blank()); setEditing(null) }}>Cancelar edición</button></div>
    </form>}
  </main>
}
