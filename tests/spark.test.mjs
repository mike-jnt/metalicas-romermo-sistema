import test from 'node:test';
import assert from 'node:assert/strict';
import {calcQuote,checkVisit,parseDayTime,dateKey,cleanPrice,cleanQuote,cleanVisit,validateFileInfo,numQuote} from '../spark-logic.js';

test('cotización por unidad, m2 y metro lineal con descuento y transporte',()=>{
 const result=calcQuote({customer_name:'Comercial',items:[
  {model:'Puerta',quantity:2,unit:'unidad',unit_price:500000},
  {model:'Ventana',quantity:1,unit:'m2',width_m:2,height_m:1.5,unit_price:100000},
  {model:'Baranda',quantity:2,unit:'metro_lineal',length_m:3,unit_price:50000}
 ],discount:50000,shipping:10000,tax_pct:0});
 assert.equal(result.subtotal,1600000);assert.equal(result.total,1560000);
});
test('una agenda bloquea cruces parciales y permite horas adyacentes',()=>{
 const slots={'13':{title:'Trabajo A',start_at:'2026-12-18T09:15',end_at:'2026-12-18T10:45'}};
 assert.equal(checkVisit({start_at:'2026-12-18T10:00',end_at:'2026-12-18T11:00'},slots).length,1);
 assert.equal(checkVisit({start_at:'2026-12-18T10:45',end_at:'2026-12-18T11:30'},slots).length,0);
 assert.equal(checkVisit({start_at:'2026-12-18T09:15',end_at:'2026-12-18T10:45'},slots,13).length,0);
});
test('no permite visitas de dos días ni intervalos cero o invertidos',()=>{
 assert.throws(()=>checkVisit({start_at:'2026-12-18T23:00',end_at:'2026-12-19T01:00'}),/mismo día/);
 assert.throws(()=>checkVisit({start_at:'2026-12-18T11:00',end_at:'2026-12-18T11:00'}),/mismo día/);
 assert.throws(()=>parseDayTime('2026-12-18T25:01'),/inválida/);
 assert.throws(()=>parseDayTime('2026-02-30T12:00'),/inválida/);
});
test('cada proveedor tiene su propia clave de día',()=>{
 assert.notEqual(dateKey({provider_id:1,start_at:'2026-12-18T09:00'}),dateKey({provider_id:2,start_at:'2026-12-18T09:00'}));
});
test('validación de precios y fecha de cotización',()=>{
 const r=cleanPrice({model:'Portón',category:'Rejas y portones',width_m:2.1,height_m:2.2,unit:'m2',unit_price:95000});
 assert.equal(r.width_m,2.1);assert.equal(r.unit_price,95000);
 assert.throws(()=>cleanPrice({model:'Portón',unit_price:-20}),/inválido/);
 assert.throws(()=>cleanQuote({customer_name:'X',date:'fecha',valid_until:'2026-12-30',items:[{model:'Puerta',quantity:1,unit:'unidad',unit_price:3}]}),/Fechas/);
 assert.equal(numQuote(14,'2026-12-20'),'MR-2026-0014');
});
test('citas, archivos y tipo de archivo',()=>{
 assert.equal(cleanVisit({provider_id:2,title:'Medidas',start_at:'2026-12-20T09:00',end_at:'2026-12-20T09:30'}).provider_id,2);
 assert.throws(()=>validateFileInfo({size:7*1024*1024,type:'application/pdf'}),/6 MiB/);
 assert.ok(validateFileInfo({size:1500,type:'image/png'}));
});
