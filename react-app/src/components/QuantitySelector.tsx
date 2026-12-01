import './QuantitySelector.css'

type QuantitySelectorProps = {
  value: number
  label: string
  onChange: (value: number) => void
  disabled?: boolean
  min?: number
  max?: number
}

export default function QuantitySelector({ value, label, onChange, disabled = false, min = 1, max }: QuantitySelectorProps) {
  const validValue = Number.isSafeInteger(value) && value >= min
  const canDecrease = validValue && value > min
  const canIncrease = validValue && value < Number.MAX_SAFE_INTEGER && (max === undefined || (Number.isSafeInteger(max) && value < max))

  function adjust(delta: -1 | 1) {
    const next = value + delta
    if (!Number.isSafeInteger(next) || next < min || (max !== undefined && (!Number.isSafeInteger(max) || next > max))) return
    onChange(next)
  }

  return (
    <div className="albedo-quantity-selector" role="group" aria-label={label}>
      <button className="albedo-quantity-button" type="button" aria-label={`Disminuir ${label}`}
        disabled={disabled || !canDecrease} onClick={() => adjust(-1)}>
        <span aria-hidden="true">−</span>
      </button>
      <output className="albedo-quantity-value" aria-live="polite" aria-atomic="true">{value}</output>
      <button className="albedo-quantity-button" type="button" aria-label={`Aumentar ${label}`}
        disabled={disabled || !canIncrease} onClick={() => adjust(1)}>
        <span aria-hidden="true">+</span>
      </button>
    </div>
  )
}