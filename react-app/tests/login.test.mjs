import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createLoginService} from '../src/services/loginService.ts'
import {validateLoginEmail,validateLoginPassword} from '../src/services/loginValidation.ts'
const user={run:'111111111',nombre:'Ana',apellidos:'Pérez',correo:'ana@duoc.cl',roles:['Vendedor','Cliente']}
test('login conserva validaciones y delega credenciales a API',async()=>{let got;const service=createLoginService({login:async(...args)=>{got=args;return user}});assert.equal((await service.authenticate('mal','x')).status,'invalid');assert.equal(got,undefined);const result=await service.authenticate('ADMIN.PRUEBA@ALBEDO.TEST','Cumbre2026#');assert.deepEqual(got,['admin.prueba@albedo.test','Cumbre2026#']);assert.equal(result.status,'success');if(result.status==='success')assert.equal(result.destination,'/vendedor.html');assert.equal(validateLoginEmail('a@hotmail.com'),'');assert.notEqual(validateLoginEmail('a@invalid'),'');assert.equal(validateLoginPassword('Cumbre2026#'),'')})
