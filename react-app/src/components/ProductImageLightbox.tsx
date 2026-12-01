import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type RefObject, type WheelEvent as ReactWheelEvent } from 'react'
import './ProductImageLightbox.css'

export type ProductImage = { src: string; alt: string }
type ProductImageLightboxProps = {
  productName: string
  images: ProductImage[]
  initialIndex: number
  open: boolean
  onClose: () => void
  onIndexChange: (index: number) => void
  getReturnFocusTarget?: () => HTMLElement | null
}
type ImageTransform = { scale: number; x: number; y: number }
type Point = { x: number; y: number }
type Interaction =
  | { kind: 'drag'; pointerId: number; start: Point; transform: ImageTransform }
  | { kind: 'pinch'; distance: number; scale: number; imagePoint: Point }

const MIN_ZOOM = 1
const MAX_ZOOM = 4
const ZOOM_STEP = 1.25
const INITIAL_TRANSFORM: ImageTransform = { scale: MIN_ZOOM, x: 0, y: 0 }

type ImagePanelProps = {
  productName: string
  images: ProductImage[]
  currentIndex: number
  closeRef: RefObject<HTMLButtonElement | null>
  onClose: () => void
  onNavigate: (delta: -1 | 1) => void
}

function ImagePanel({ productName, images, currentIndex, closeRef, onClose, onNavigate }: ImagePanelProps) {
  const viewportRef = useRef<HTMLDivElement>(null)
  const pointersRef = useRef(new Map<number, Point>())
  const interactionRef = useRef<Interaction | null>(null)
  const [transform, setTransform] = useState<ImageTransform>(INITIAL_TRANSFORM)
  const transformRef = useRef(transform)
  const [dragging, setDragging] = useState(false)

  function commit(next: ImageTransform) {
    const scale = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next.scale))
    const safe = scale === MIN_ZOOM ? INITIAL_TRANSFORM : { scale, x: next.x, y: next.y }
    transformRef.current = safe
    setTransform(safe)
  }

  function pointInViewport(element: HTMLElement, x: number, y: number): Point {
    const bounds = element.getBoundingClientRect()
    return { x: x - bounds.left - bounds.width / 2, y: y - bounds.top - bounds.height / 2 }
  }

  function zoomAt(scale: number, point: Point) {
    const current = transformRef.current
    const nextScale = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, scale))
    if (nextScale === MIN_ZOOM) { commit(INITIAL_TRANSFORM); return }
    const ratio = nextScale / current.scale
    commit({ scale: nextScale, x: point.x - (point.x - current.x) * ratio, y: point.y - (point.y - current.y) * ratio })
  }

  function zoomBy(factor: number) {
    zoomAt(transformRef.current.scale * factor, { x: 0, y: 0 })
  }

  function resetZoom() { commit(INITIAL_TRANSFORM) }

  function handleWheel(event: ReactWheelEvent<HTMLDivElement>) {
    event.preventDefault()
    const viewport = viewportRef.current
    if (!viewport) return
    zoomAt(transformRef.current.scale * Math.exp(-event.deltaY * .002), pointInViewport(viewport, event.clientX, event.clientY))
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'mouse' && transformRef.current.scale <= MIN_ZOOM) return
    event.preventDefault()
    try { event.currentTarget.setPointerCapture(event.pointerId) } catch { /* Synthetic events lack native pointer capture. */ }
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    const active = [...pointersRef.current.entries()]
    if (active.length >= 2) {
      const first = active[0][1]
      const second = active[1][1]
      const midpoint = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 }
      const local = pointInViewport(event.currentTarget, midpoint.x, midpoint.y)
      const current = transformRef.current
      const distance = Math.max(Math.hypot(second.x - first.x, second.y - first.y), 1)
      interactionRef.current = { kind: 'pinch', distance, scale: current.scale, imagePoint: { x: (local.x - current.x) / current.scale, y: (local.y - current.y) / current.scale } }
      setDragging(false)
    } else {
      const start = { x: event.clientX, y: event.clientY }
      interactionRef.current = { kind: 'drag', pointerId: event.pointerId, start, transform: transformRef.current }
      setDragging(transformRef.current.scale > MIN_ZOOM)
    }
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!pointersRef.current.has(event.pointerId)) return
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    const active = [...pointersRef.current.values()]
    const interaction = interactionRef.current
    if (active.length >= 2 && interaction?.kind === 'pinch') {
      const first = active[0]
      const second = active[1]
      const midpoint = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 }
      const local = pointInViewport(event.currentTarget, midpoint.x, midpoint.y)
      const distance = Math.hypot(second.x - first.x, second.y - first.y)
      const scale = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, interaction.scale * distance / interaction.distance))
      commit({ scale, x: local.x - interaction.imagePoint.x * scale, y: local.y - interaction.imagePoint.y * scale })
      return
    }
    if (interaction?.kind === 'drag' && interaction.pointerId === event.pointerId) {
      if (event.pointerType === 'touch' && interaction.transform.scale <= MIN_ZOOM) return
      commit({ ...interaction.transform, x: interaction.transform.x + event.clientX - interaction.start.x, y: interaction.transform.y + event.clientY - interaction.start.y })
    }
  }

  function endPointer(event: ReactPointerEvent<HTMLDivElement>) {
    pointersRef.current.delete(event.pointerId)
    try { if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId) } catch { /* Capture may already be released. */ }
    const remaining = [...pointersRef.current.entries()]
    if (remaining.length === 1) {
      const [pointerId, start] = remaining[0]
      interactionRef.current = { kind: 'drag', pointerId, start, transform: transformRef.current }
      setDragging(transformRef.current.scale > MIN_ZOOM)
    } else {
      interactionRef.current = null
      setDragging(false)
    }
  }

  return <section className="albedo-lightbox__panel">
    <header className="albedo-lightbox__header">
      <h2 id="albedo-lightbox-title">{productName}</h2>
      <button ref={closeRef} className="albedo-lightbox__control albedo-lightbox__close" type="button"
        aria-label="Cerrar visor" onClick={onClose}><span aria-hidden="true">×</span></button>
    </header>
    <div ref={viewportRef} className={dragging ? 'albedo-lightbox__viewport is-dragging' : transform.scale > MIN_ZOOM ? 'albedo-lightbox__viewport is-zoomed' : 'albedo-lightbox__viewport'}
      onWheel={handleWheel} onPointerDown={handlePointerDown} onPointerMove={handlePointerMove}
      onPointerUp={endPointer} onPointerCancel={endPointer}>
      {images.length > 0 && <img className={transform.scale > MIN_ZOOM ? 'albedo-lightbox__image is-zoomed' : 'albedo-lightbox__image'} src={images[currentIndex].src} alt={images[currentIndex].alt}
        draggable={false} data-scale={transform.scale.toFixed(2)} data-pan-x={transform.x.toFixed(1)} data-pan-y={transform.y.toFixed(1)}
        style={{ objectFit: 'contain', transform: 'translate3d(' + transform.x + 'px, ' + transform.y + 'px, 0) scale(' + transform.scale + ')' }}
        onDragStart={(event) => event.preventDefault()} />}
    </div>
    <footer className="albedo-lightbox__footer">
      <div className="albedo-lightbox__group" aria-label="Navegación de imágenes">
        <button className="albedo-lightbox__control" type="button" aria-label="Imagen anterior" disabled={images.length < 2} onClick={() => onNavigate(-1)}>‹</button>
        <p className="albedo-lightbox__count" aria-live="polite">{images.length ? (currentIndex + 1) + ' de ' + images.length : 'Sin imágenes disponibles'}</p>
        <button className="albedo-lightbox__control" type="button" aria-label="Imagen siguiente" disabled={images.length < 2} onClick={() => onNavigate(1)}>›</button>
      </div>
      <div className="albedo-lightbox__group" aria-label="Controles de zoom">
        <button className="albedo-lightbox__control" type="button" aria-label="Alejar imagen" disabled={images.length === 0 || transform.scale <= MIN_ZOOM} onClick={() => zoomBy(1 / ZOOM_STEP)}>−</button>
        <output className="albedo-lightbox__zoom-level" aria-live="polite" aria-label="Nivel de zoom">{Math.round(transform.scale * 100)}%</output>
        <button className="albedo-lightbox__control" type="button" aria-label="Acercar imagen" disabled={images.length === 0 || transform.scale >= MAX_ZOOM} onClick={() => zoomBy(ZOOM_STEP)}>+</button>
        <button className="albedo-lightbox__control albedo-lightbox__reset" type="button" aria-label="Restablecer zoom"
          disabled={images.length === 0 || transform.scale === MIN_ZOOM && transform.x === 0 && transform.y === 0} onClick={resetZoom}>1:1</button>
      </div>
    </footer>
  </section>
}

export default function ProductImageLightbox({ productName, images, initialIndex, open, onClose, onIndexChange, getReturnFocusTarget }: ProductImageLightboxProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const returnFocusRef = useRef<HTMLElement | null>(null)
  const currentIndex = images.length ? Math.min(Math.max(initialIndex, 0), images.length - 1) : 0

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) {
      returnFocusRef.current = getReturnFocusTarget?.() ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null)
      dialog.showModal()
      closeRef.current?.focus()
    } else if (!open && dialog.open) {
      dialog.close()
      returnFocusRef.current?.focus()
    }
  }, [open, getReturnFocusTarget])

  function navigate(delta: -1 | 1) {
    if (images.length < 2) return
    onIndexChange((currentIndex + images.length + delta) % images.length)
  }

  function onKeyDown(event: ReactKeyboardEvent<HTMLDialogElement>) {
    if (event.key === 'ArrowLeft') { event.preventDefault(); navigate(-1) }
    if (event.key === 'ArrowRight') { event.preventDefault(); navigate(1) }
  }

  return <dialog ref={dialogRef} className="albedo-lightbox" aria-modal="true" aria-labelledby="albedo-lightbox-title"
    onCancel={(event) => { event.preventDefault(); onClose() }}
    onClick={(event) => { if (event.target === dialogRef.current) onClose() }} onKeyDown={onKeyDown}>
    <ImagePanel key={currentIndex + '-' + open} productName={productName} images={images} currentIndex={currentIndex}
      closeRef={closeRef} onClose={onClose} onNavigate={navigate} />
  </dialog>
}
