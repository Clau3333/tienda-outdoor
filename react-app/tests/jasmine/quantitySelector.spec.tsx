import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import QuantitySelector from '../../src/components/QuantitySelector'

describe('Selector de cantidad ALBEDO', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    Reflect.deleteProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT')
  })

  it('incrementa y decrementa usando botones nativos accesibles', () => {
    const onChange = jasmine.createSpy('onChange')
    act(() => root.render(<QuantitySelector label="Cantidad de Chaqueta Cordillera" value={2} onChange={onChange} />))
    const buttons = container.querySelectorAll<HTMLButtonElement>('button')
    expect(buttons.length).toBe(2)
    expect(buttons[0].type).toBe('button')
    expect(buttons[0].tabIndex).toBe(0)
    expect(buttons[0].getAttribute('aria-label')).toBe('Disminuir Cantidad de Chaqueta Cordillera')
    act(() => buttons[0].click())
    act(() => buttons[1].click())
    expect(onChange.calls.allArgs()).toEqual([[1], [3]])
  })

  it('impide superar el maximo y respeta disabled', () => {
    const onChange = jasmine.createSpy('onChange')
    act(() => root.render(<QuantitySelector label="Cantidad de producto" value={3} max={3} onChange={onChange} />))
    const maxButton = container.querySelectorAll<HTMLButtonElement>('button')[1]
    expect(maxButton.disabled).toBeTrue()
    act(() => maxButton.click())
    expect(onChange).not.toHaveBeenCalled()
  })

  it('impide cantidades bajo el minimo y respeta disabled', () => {
    const onChange = jasmine.createSpy('onChange')
    act(() => root.render(<QuantitySelector label="Cantidad de producto" value={1} onChange={onChange} />))
    let buttons = container.querySelectorAll<HTMLButtonElement>('button')
    expect(buttons[0].disabled).toBeTrue()
    act(() => buttons[0].click())
    expect(onChange).not.toHaveBeenCalled()
    act(() => root.render(<QuantitySelector label="Cantidad de producto" value={1} onChange={onChange} disabled />))
    buttons = container.querySelectorAll<HTMLButtonElement>('button')
    expect(Array.from(buttons).every((button) => button.disabled)).toBeTrue()
    expect(container.querySelector('output')?.textContent).toBe('1')
  })
})