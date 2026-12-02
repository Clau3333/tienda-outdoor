import{act}from'react'
import{createRoot,type Root}from'react-dom/client'
import{MemoryRouter}from'react-router-dom'
import Registro from'../../src/pages/Registro'
import{createRegistrationService}from'../../src/services/registrationService'
describe('Registro React API',()=>{let root:Root,container:HTMLDivElement;beforeEach(()=>{Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});container=document.createElement('div');document.body.append(container);root=createRoot(container)});afterEach(()=>{act(()=>root.unmount());container.remove();Reflect.deleteProperty(globalThis,'IS_REACT_ACT_ENVIRONMENT')})
it('mantiene formulario de cliente con campos de contraseña no persistidos por el navegador',async()=>{const api={register:jasmine.createSpy('register')};await act(async()=>root.render(<MemoryRouter><Registro service={createRegistrationService(api)}/></MemoryRouter>));expect(container.querySelector('#formularioRegistro')).not.toBeNull();expect(container.querySelector<HTMLInputElement>('#contrasenaRegistro')?.type).toBe('password');expect(container.textContent).toContain('Crear cuenta')})
})
