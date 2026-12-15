import test from 'node:test';
import assert from 'node:assert/strict';
import {pickFirstEmailUser,desiredProfile,needsChange} from '../scripts/auth-select.mjs';
const u=(uid,email,created,disabled=false)=>({uid,email,disabled,metadata:{creationTime:created}});
test('admin es el correo más antiguo por fecha, no el primero retornado por listUsers',()=>{
 const first=u('a','primero@example.com','2025-01-01T00:00:00Z');
 const later=u('b','segundo@example.com','2025-01-02T00:00:00Z');
 assert.equal(pickFirstEmailUser([later,first]).first.uid,'a');
});
test('se rechaza un empate en la fecha o un primer correo deshabilitado',()=>{
 assert.throws(()=>pickFirstEmailUser([u('a','a@a.co','2025-01-01'),u('b','b@b.co','2025-01-01')]));
 assert.throws(()=>pickFirstEmailUser([u('a','a@a.co','2025-01-01',true)]));
});
test('solo primer correo admin; secundarios nuevos reader',()=>{
 const first=u('a','a@a.co','2025-01-01');
 const second=u('b','b@b.co','2025-01-02');
 assert.deepEqual(desiredProfile(first,'a',null),{email:'a@a.co',role:'admin',active:true});
 assert.deepEqual(desiredProfile(second,'a',null),{email:'b@b.co',role:'reader',active:true});
});
test('conserva editor actual y desactiva cuentas deshabilitadas',()=>{
 const second=u('b','b@b.co','2025-01-02',true);
 assert.deepEqual(desiredProfile(second,'a',{role:'editor',active:true}),{email:'b@b.co',role:'editor',active:false});
 assert.throws(()=>desiredProfile(second,'a',{role:'admin',active:true}));
});
test('solo escribe perfiles modificados',()=>{
 const want={email:'a@a.co',role:'reader',active:true};
 assert.equal(needsChange(want,want),false);
 assert.equal(needsChange(null,want),true);
 assert.equal(needsChange({...want,active:false},want),true);
});
