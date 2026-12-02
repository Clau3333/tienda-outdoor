import { act, useRef, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, useLocation } from 'react-router-dom'
import ProductCard from '../../src/components/ProductCard'
import ProductImageLightbox from '../../src/components/ProductImageLightbox'
import ProductoDetalle from '../../src/pages/ProductoDetalle'
import { productosBase } from '../../src/data/products'

function LocationProbe() {
  const location = useLocation()
  return <output id="route-probe">{location.pathname + location.search}</output>
}

function ZoomHarness() {
  const [open, setOpen] = useState(false)
  const [index, setIndex] = useState(0)
  const trigger = useRef<HTMLButtonElement>(null)
  const images = [{ src: '/one.png', alt: 'Imagen frontal' }, { src: '/two.png', alt: 'Imagen posterior' }]
  return <div><button ref={trigger} type="button" onClick={() => setOpen(true)}>Abrir visor</button>
    <ProductImageLightbox productName="Chaqueta de prueba" images={images} initialIndex={index} open={open}
      onClose={() => setOpen(false)} onIndexChange={setIndex} getReturnFocusTarget={() => trigger.current} />
  </div>
}

describe('Visor ampliado de imágenes de producto', () => {
  let container: HTMLDivElement
  let root: Root
  beforeEach(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    spyOn(globalThis, 'fetch').and.callFake(() => Promise.resolve(new Response(JSON.stringify({ ...productosBase[0], stock: 10 }), { status: 200, headers: { 'Content-Type': 'application/json' } })))
    container = document.createElement('div'); document.body.append(container); root = createRoot(container)
  })
  afterEach(() => { act(() => root.unmount()); container.remove(); Reflect.deleteProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT') })

  it('abre desde la ficha sin cambiar ruta y conserva color y cantidad al cerrar', async () => {
    act(() => root.render(<MemoryRouter initialEntries={['/producto-detalle.html?id=chaqueta-cordillera']}><div><LocationProbe /><ProductoDetalle /></div></MemoryRouter>))
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)) })
    const color = container.querySelector<HTMLButtonElement>('[aria-label="Chaqueta Cordillera color Negro"]')!
    act(() => color.click())
    const quantityButtons = container.querySelectorAll<HTMLButtonElement>('.albedo-quantity-button')
    act(() => quantityButtons[1].click())
    expect(container.querySelector('.albedo-quantity-value')?.textContent).toBe('2')
    const trigger = container.querySelector<HTMLButtonElement>('.catalogo-imagen-ampliable')!
    const route = container.querySelector('#route-probe')!.textContent
    act(() => trigger.click())
    const dialog = container.querySelector<HTMLDialogElement>('dialog')!
    expect(dialog.open).toBeTrue()
    expect(container.querySelector('#route-probe')!.textContent).toBe(route)
    expect(container.querySelector('.catalogo-ver-detalle')).toBeNull()
    expect(container.querySelector('.catalogo-titulo-enlace')).toBeNull()
    expect(document.activeElement).toBe(container.querySelector('[aria-label="Cerrar visor"]'))
    act(() => dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })))
    expect(container.querySelector('.albedo-lightbox__count')?.textContent).toBe('3 de 5')
    act(() => container.querySelector<HTMLButtonElement>('[aria-label="Acercar imagen"]')!.click())
    expect(Number(container.querySelector<HTMLImageElement>('.albedo-lightbox__image')?.dataset.scale)).toBeGreaterThan(1)
    act(() => dialog.dispatchEvent(new Event('cancel', { bubbles: false, cancelable: true })))
    expect(dialog.open).toBeFalse()
    expect(container.querySelector('#route-probe')!.textContent).toBe(route)
    expect(color.getAttribute('aria-pressed')).toBe('true')
    expect(container.querySelector('.albedo-quantity-value')?.textContent).toBe('2')
    expect(document.activeElement).toBe(trigger)
  })

  it('cierra con X o clic exterior y mantiene navegación a ficha desde la tarjeta de catálogo', async () => {
    act(() => root.render(<MemoryRouter initialEntries={['/productos.html']}><div><LocationProbe /><ProductCard product={{ ...productosBase[0], stock: 10 }} onAdd={() => {}} /></div></MemoryRouter>))
    const catalogImage = container.querySelector<HTMLAnchorElement>('.catalogo-imagen')!
    expect(catalogImage.getAttribute('href')).toBe('/producto-detalle.html?id=chaqueta-cordillera')
    expect(container.querySelector('.catalogo-ver-detalle')).not.toBeNull()

    act(() => root.render(<MemoryRouter initialEntries={['/producto-detalle.html?id=chaqueta-cordillera']}><div><LocationProbe /><ProductCard product={{ ...productosBase[0], stock: 10 }} onAdd={() => {}} isDetailView /></div></MemoryRouter>))
    const trigger = container.querySelector<HTMLButtonElement>('.catalogo-imagen-ampliable')!
    act(() => trigger.click())
    const dialog = container.querySelector<HTMLDialogElement>('dialog')!
    act(() => container.querySelector<HTMLButtonElement>('[aria-label="Cerrar visor"]')!.click())
    expect(dialog.open).toBeFalse()
    act(() => trigger.click())
    act(() => dialog.dispatchEvent(new MouseEvent('click', { bubbles: true })))
    expect(dialog.open).toBeFalse()
  })
  it('parte mostrando la prenda completa y ofrece zoom gradual limitado a 4x, alejar y restablecer', () => {
    act(() => root.render(<ZoomHarness />))
    act(() => container.querySelector<HTMLButtonElement>('button')!.click())
    const image = container.querySelector<HTMLImageElement>('.albedo-lightbox__image')!
    expect(getComputedStyle(image).objectFit).toBe('contain')
    expect(image.dataset.scale).toBe('1.00')
    const zoomIn = container.querySelector<HTMLButtonElement>('[aria-label="Acercar imagen"]')!
    for (let step = 0; step < 12; step++) act(() => zoomIn.click())
    expect(image.dataset.scale).toBe('4.00')
    expect(zoomIn.disabled).toBeTrue()
    const zoomOut = container.querySelector<HTMLButtonElement>('[aria-label="Alejar imagen"]')!
    act(() => zoomOut.click())
    expect(Number(image.dataset.scale)).toBeCloseTo(3.2, 1)
    for (let step = 0; step < 12; step++) act(() => zoomOut.click())
    expect(image.dataset.scale).toBe('1.00')
    expect(zoomOut.disabled).toBeTrue()
    expect(image.dataset.panX).toBe('0.0')
    act(() => zoomIn.click())
    act(() => container.querySelector<HTMLButtonElement>('[aria-label="Restablecer zoom"]')!.click())
    expect(image.dataset.scale).toBe('1.00')
    expect(image.dataset.panX).toBe('0.0')
  })

  it('hace zoom con rueda alrededor del puntero y permite arrastrar la imagen ampliada', () => {
    act(() => root.render(<ZoomHarness />))
    act(() => container.querySelector<HTMLButtonElement>('button')!.click())
    const viewport = container.querySelector<HTMLDivElement>('.albedo-lightbox__viewport')!
    const bounds = viewport.getBoundingClientRect()
    const wheel = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: -250, clientX: bounds.left + bounds.width * .75, clientY: bounds.top + bounds.height / 2 })
    act(() => viewport.dispatchEvent(wheel))
    const image = container.querySelector<HTMLImageElement>('.albedo-lightbox__image')!
    expect(Number(image.dataset.scale)).toBeGreaterThan(1)
    expect(Number(image.dataset.panX)).toBeLessThan(0)
    const scaleButton = container.querySelector<HTMLButtonElement>('[aria-label="Acercar imagen"]')!
    act(() => scaleButton.click())
    const panBeforeDrag = Number(image.dataset.panX)
    const x = bounds.left + bounds.width / 2
    const y = bounds.top + bounds.height / 2
    act(() => viewport.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 21, pointerType: 'mouse', clientX: x, clientY: y })))
    act(() => viewport.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 21, pointerType: 'mouse', clientX: x + 35, clientY: y + 20 })))
    act(() => viewport.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 21, pointerType: 'mouse', clientX: x + 35, clientY: y + 20 })))
    expect(Number(image.dataset.panX)).toBeGreaterThan(panBeforeDrag)
  })

  it('permite zoom táctil por pinza y restablece al cambiar de imagen', () => {
    act(() => root.render(<ZoomHarness />))
    act(() => container.querySelector<HTMLButtonElement>('button')!.click())
    const viewport = container.querySelector<HTMLDivElement>('.albedo-lightbox__viewport')!
    const bounds = viewport.getBoundingClientRect()
    const centerX = bounds.left + bounds.width / 2
    const centerY = bounds.top + bounds.height / 2
    act(() => viewport.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 31, pointerType: 'touch', clientX: centerX - 50, clientY: centerY })))
    act(() => viewport.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 32, pointerType: 'touch', clientX: centerX + 50, clientY: centerY })))
    act(() => viewport.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 32, pointerType: 'touch', clientX: centerX + 100, clientY: centerY })))
    const image = container.querySelector<HTMLImageElement>('.albedo-lightbox__image')!
    expect(Number(image.dataset.scale)).toBeCloseTo(1.5, 1)
    act(() => container.querySelector<HTMLButtonElement>('[aria-label="Imagen siguiente"]')!.click())
    const nextImage = container.querySelector<HTMLImageElement>('.albedo-lightbox__image')!
    expect(nextImage.dataset.scale).toBe('1.00')
    expect(nextImage.alt).toBe('Imagen posterior')
  })

})
