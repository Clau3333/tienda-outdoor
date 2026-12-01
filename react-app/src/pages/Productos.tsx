import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import ProductCard from '../components/ProductCard'
import { categoryDefinitions } from '../data/products'
import { useCatalogProducts } from '../services/catalogApi'
import { cartRepository } from '../services/cartStore'
import './Productos.css'

export default function Productos() {
  const { products, loading, error, retry } = useCatalogProducts()
  const { hash, key } = useLocation()
  const [query, setQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('')
  const [offersOnly, setOffersOnly] = useState(false)
  const [sort, setSort] = useState('original')
  const filtered = products.filter((product) => (!selectedCategory || product.categoria === selectedCategory)
    && (!offersOnly || product.oferta === true)
    && `${product.nombre} ${product.descripcion} ${product.codigo ?? ''}`.toLocaleLowerCase('es').includes(query.trim().toLocaleLowerCase('es')))
    .sort((a, b) => sort === 'asc' ? a.precio - b.precio : sort === 'desc' ? b.precio - a.precio : sort === 'nombre' ? a.nombre.localeCompare(b.nombre, 'es') : 0)
  useEffect(() => {
    const previous = document.title
    document.title = 'ALBEDO Outdoor | Productos'
    return () => { document.title = previous }
  }, [])
  useEffect(() => {
    if (!hash) return
    try { document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ block: 'start' }) }
    catch { /* Un hash inválido no debe impedir abrir el catálogo. */ }
  }, [hash, key, products])

  return (
    <main className="catalogo-page">
      <section className="catalogo-cabecera">
        <p className="etiqueta">ALBEDO OUTDOOR</p>
        <h1>Productos</h1>
        <p className="catalogo-descripcion">Encuentra tu próxima prenda por categoría.</p>
        {error && <div className="alert alert-danger mt-3" role="alert"><p>{error}</p><button type="button" className="btn btn-outline-secondary" onClick={retry}>Reintentar</button></div>}
        <div className="row g-3 mt-3 commerce-form">
          <div className="col-12 col-md-6"><label className="form-label" htmlFor="buscar-productos">Buscar productos</label><input id="buscar-productos" className="form-control" type="search" value={query} onChange={(e) => setQuery(e.target.value)} /></div>
          <div className="col-12 col-md-6"><label className="form-label" htmlFor="filtrar-categoria">Categoría</label><select className="form-select" id="filtrar-categoria" value={selectedCategory} onChange={(e) => setSelectedCategory(e.target.value)}><option value="">Todas</option>{categoryDefinitions.map((c) => <option key={c.anchor}>{c.nombre}</option>)}</select></div>
          <div className="col-12 col-md-6"><label htmlFor="ordenar-productos" className="form-label">Ordenar</label><select className="form-select" id="ordenar-productos" value={sort} onChange={(e) => setSort(e.target.value)}><option value="original">Orden original</option><option value="asc">Menor precio</option><option value="desc">Mayor precio</option><option value="nombre">Nombre</option></select></div>
          <div className="col-12 col-md-6 align-self-end"><label><input type="checkbox" checked={offersOnly} onChange={(e) => setOffersOnly(e.target.checked)} /> Solo ofertas marcadas por administración</label></div>
        </div>
        {!loading && !error && <p role="status" className="mt-3">{filtered.length} productos encontrados.</p>}
        <button type="button" className="btn btn-outline-secondary" onClick={() => { setQuery(''); setSelectedCategory(''); setOffersOnly(false); setSort('original') }}>Limpiar filtros</button>
      </section>
      {loading ? <p className="catalogo-cabecera" role="status" aria-live="polite">Cargando catálogo…</p>
        : error ? null
          : products.length === 0 ? <p className="catalogo-cabecera" role="status">El catálogo no contiene productos disponibles.</p>
            : categoryDefinitions.map((category) => (
        <section key={category.anchor} className="categoria-productos" aria-labelledby={category.anchor}>
          <div className="categoria-encabezado">
            <div><p className="categoria-numero">{category.numero}</p><h2 id={category.anchor}>{category.nombre}</h2></div>
            <p>{category.descripcion}</p>
          </div>
          <div className="catalogo-grid" data-categoria={category.nombre}>
            {filtered.filter((product) => product.categoria === category.nombre).map((product) => (
              <ProductCard key={product.id} product={product} onAdd={cartRepository.add} />
            ))}
          </div>
          {!filtered.some((product) => product.categoria === category.nombre) && <p>No hay productos que coincidan en esta categoría.</p>}
        </section>
      ))}
    </main>
  )
}
