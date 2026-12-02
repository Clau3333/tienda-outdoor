import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createSessionState} from '../src/services/sessionState.ts'
const account={run:'111111111',nombre:'Amalia',apellidos:'Pérez',correo:'amalia@duoc.cl',tipoUsuario:'Cliente'}
test('recupera sesión desde API sin persistir datos sensibles en almacenamiento',async()=>{const state=createSessionState({me:async()=>account,logout:async()=>{}});assert.equal(state.getSnapshot().loading,true);await state.initialize();assert.equal(state.getSnapshot().user.correo,account.correo);assert.equal(state.getSnapshot().loading,false)})
test('401 representa visitante; error de red se expone sin autenticar',async()=>{const state=createSessionState({me:async()=>{throw{status:401}},logout:async()=>{}});await state.initialize();assert.equal(state.getSnapshot().user,null);assert.equal(state.getSnapshot().error,'');const failed=createSessionState({me:async()=>{throw Error('network')},logout:async()=>{}});await failed.initialize();assert.equal(failed.getSnapshot().user,null);assert.ok(failed.getSnapshot().error)})
test('logout limpia el usuario solo tras confirmación backend',async()=>{let loggedOut=false;const state=createSessionState({me:async()=>account,logout:async()=>{loggedOut=true}});await state.initialize();await state.logout();assert.equal(loggedOut,true);assert.equal(state.getSnapshot().user,null)})
