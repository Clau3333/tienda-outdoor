import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createRegistrationService} from '../src/services/registrationService.ts'
import {emptyRegistration,validateRegistration} from '../src/services/registrationValidation.ts'
const values={...emptyRegistration,rutNumero:'11111111',digitoVerificador:'1',nombre:'María',apellidos:'Pérez Soto',correo:'maria@duoc.cl',region:'Biobío',comuna:'Concepción',calle:'Avenida Los Carrera',numeroDomicilio:'1234',tipoDomicilio:'Casa',codigoPostal:'4030000',contrasena:'Cumbre026#',confirmarContrasena:'Cumbre026#'}
test('registro entrega DTO seguro a API y omite confirmación/rol',async()=>{let sent;const service=createRegistrationService({register:async(dto)=>{sent=dto;return{...dto,tipoUsuario:'Cliente'}}});const result=await service.register(values);assert.equal(result.status,'success');assert.equal(sent.run,'111111111');assert.equal(sent.correo,'maria@duoc.cl');assert.equal(sent.fechaNacimiento,null);assert.equal('confirmarContrasena'in sent,false);assert.equal('tipoUsuario'in sent,false)})
test('registro inválido no contacta API',async()=>{let called=false;const service=createRegistrationService({register:async()=>{called=true;throw Error()}});assert.equal((await service.register({...values,correo:'mal'})).status,'invalid');assert.equal(called,false);assert.ok(validateRegistration(values))})

test('registro publico conserva la allowlist de dominios',()=>{const result=validateRegistration({...values,correo:'admin.prueba@albedo.test'});assert.match(result.correo,/Solo se acepta/)})
