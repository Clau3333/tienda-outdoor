import { roleAllows } from '../../src/services/rolePolicy'

describe('Permisos de roles', () => {
  it('admin, vendedor y cliente solo pasan rutas expresamente permitidas', () => {
    expect(roleAllows('Administrador', ['Administrador'])).toBeTrue()
    expect(roleAllows('Vendedor', ['Vendedor', 'Administrador'])).toBeTrue()
    expect(roleAllows('Cliente', ['Cliente'])).toBeTrue()
    expect(roleAllows('Cliente', ['Administrador'])).toBeFalse()
    expect(roleAllows('Vendedor', ['Administrador'])).toBeFalse()
    expect(roleAllows(['Cliente', 'Vendedor'], ['Vendedor'])).toBeTrue()
    expect(roleAllows(['Cliente', 'Vendedor'], ['Administrador'])).toBeFalse()
  })
})
