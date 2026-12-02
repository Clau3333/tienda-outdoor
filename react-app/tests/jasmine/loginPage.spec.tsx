import{act}from'react'
import{createRoot,type Root}from'react-dom/client'
import{MemoryRouter}from'react-router-dom'
import Login from'../../src/pages/Login'
import{createLoginService}from'../../src/services/loginService'
describe('Login React conectado a servicio API',()=>{let root:Root,container:HTMLDivElement;beforeEach(()=>{Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});container=document.createElement('div');document.body.append(container);root=createRoot(container)});afterEach(()=>{act(()=>root.unmount());container.remove();Reflect.deleteProperty(globalThis,'IS_REACT_ACT_ENVIRONMENT')})
it('presenta campos de acceso y no necesita credenciales locales',async()=>{const api={login:jasmine.createSpy('login')};await act(async()=>root.render(<MemoryRouter><Login service={createLoginService(api)}/></MemoryRouter>));expect(container.querySelector('#correoLogin')).not.toBeNull();expect(container.querySelector('#contrasenaLogin')).not.toBeNull();expect(container.textContent).toContain('Registrarse')})
})
