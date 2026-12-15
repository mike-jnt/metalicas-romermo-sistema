/* Lógica pura compartida por frontend y pruebas. Horario: hora local de Colombia. */
const asMoney=x=>Math.round(Number(x)||0);
export function calcQuote(payload){
 const q=payload||{};
 if(!String(q.customer_name||'').trim())throw Error('Ingresa el nombre del cliente.');
 if(!Array.isArray(q.items)||q.items.length<1||q.items.length>100)throw Error('La cotización debe tener entre 1 y 100 conceptos.');
 let subtotal=0;
 const items=q.items.map((row,i)=>{
  const item={...row};const n=Number(item.quantity),p=Number(item.unit_price);
  if(!String(item.model||'').trim()||!Number.isFinite(n)||n<=0||n>100000||!Number.isFinite(p)||p<0||p>1e12)throw Error('Producto, cantidad o precio no válido.');
  let billing=n;
  if(item.unit==='m2'){
   const w=Number(item.width_m),h=Number(item.height_m);
   if(!(w>0&&h>0))throw Error('Ingresa ancho y alto para calcular m².');billing=n*w*h;
  }else if(item.unit==='metro_lineal'){
   const len=Number(item.length_m);if(!(len>0))throw Error('Ingresa largo para calcular metros lineales.');billing=n*len;
  }
  if(!Number.isFinite(billing)||billing>1e8)throw Error('Dimensiones demasiado grandes.');
  const line_total=asMoney(p*billing);subtotal+=line_total;
  return {...item,id:i+1,sort_order:i+1,billable_quantity:billing,line_total};
 });
 const discount=Number(q.discount||0),shipping=Number(q.shipping||0),tax_pct=Number(q.tax_pct||0);
 if([discount,shipping,tax_pct].some(x=>!Number.isFinite(x)||x<0)||tax_pct>100||discount>subtotal+shipping)throw Error('Revisa descuentos, transporte e impuestos.');
 const taxed=Math.max(0,subtotal-discount)+shipping,tax_amount=asMoney(taxed*tax_pct/100);
 return {items,subtotal,discount:asMoney(discount),shipping:asMoney(shipping),tax_pct,tax_amount,total:taxed+tax_amount};
}
export function parseDayTime(s){
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(s)))throw Error('Fecha y hora inválidas.');
 const iso=String(s).slice(0,10);
 const d=new Date(iso+'T12:00:00');
 if(Number.isNaN(d.getTime())||`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`!==iso)throw Error('Fecha inválida.');
 const h=Number(s.slice(11,13)),min=Number(s.slice(14,16));
 if(h>23||min>59)throw Error('Hora inválida.');return {day:iso,minutes:h*60+min};
}
export function checkVisit(newVisit,slots={},ignore=null){
 const a=parseDayTime(newVisit.start_at),b=parseDayTime(newVisit.end_at);
 if(a.day!==b.day||a.minutes>=b.minutes)throw Error('Las visitas deben comenzar y terminar el mismo día, en horas válidas.');
 return Object.entries(slots).filter(([id,v])=>id!==String(ignore)&&v.start_at<newVisit.end_at&&v.end_at>newVisit.start_at)
  .map(([id,v])=>({id:Number(id),title:v.title,start_at:v.start_at,end_at:v.end_at}));
}
export function dateKey(v){return `${v.provider_id}_${v.start_at.slice(0,10)}`}
export function cleanPrice(p){
 const rec={};for(const k of ['category','model','material','color','finish','width_m','height_m','length_m','unit','unit_price','notes'])rec[k]=p?.[k]??null;
 rec.category=String(rec.category||'Otros').trim().slice(0,100);rec.model=String(rec.model||'').trim().slice(0,200);
 if(!rec.model)throw Error('Indica el nombre del producto.');
 for(const k of ['material','color','finish','notes'])rec[k]=String(rec[k]||'').trim().slice(0,k==='notes'?900:160);
 rec.unit=['unidad','m2','metro_lineal','servicio'].includes(rec.unit)?rec.unit:'unidad';
 for(const k of ['width_m','height_m','length_m']){
  rec[k]=rec[k]===null||rec[k]===''?null:Number(rec[k]);
  if(rec[k]!==null&&(!Number.isFinite(rec[k])||rec[k]<=0||rec[k]>10000))throw Error('Medidas inválidas.');
 }
 rec.unit_price=rec.unit_price==null||rec.unit_price===''?null:Number(rec.unit_price);
 if(rec.unit_price!==null&&(!Number.isFinite(rec.unit_price)||rec.unit_price<0||rec.unit_price>1e12))throw Error('Precio inválido.');
 return rec;
}
export function cleanQuote(payload){
 const q={};for(const k of ['customer_name','customer_phone','customer_email','customer_address','date','valid_until','status','conditions','notes'])q[k]=String(payload?.[k]||'').trim().slice(0,['conditions','notes'].includes(k)?1800:250);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(q.date)||!/^\d{4}-\d{2}-\d{2}$/.test(q.valid_until))throw Error('Fechas inválidas.');
 if(!['Borrador','Enviada','Aceptada','Rechazada'].includes(q.status))q.status='Borrador';
 return {...q,...calcQuote(payload)};
}
export function cleanVisit(v){
 const p={provider_id:Number(v?.provider_id)};
 if(!Number.isSafeInteger(p.provider_id)||p.provider_id<1)throw Error('Proveedor inválido.');
 for(const k of ['title','customer_name','phone','address','start_at','end_at','type','status','notes'])p[k]=String(v?.[k]||'').trim().slice(0,k==='notes'?1500:250);
 if(!p.title)throw Error('Indica la actividad.');
 if(!['Programada','En proceso','Finalizada','Cancelada'].includes(p.status))p.status='Programada';
 p.quote_id=v?.quote_id==null||v?.quote_id===''?null:Number(v.quote_id);
 checkVisit(p);
 return p;
}
export function validateFileInfo(file){
 const allowed=['application/pdf','image/jpeg','image/png','image/webp'];
 if(!file||!allowed.includes(file.type)||file.size<1||file.size>6*1024*1024)throw Error('Solo PDF, JPG, PNG o WEBP de hasta 6 MiB.');
 return true;
}
export function numQuote(n,date){return `MR-${date.slice(0,4)}-${String(n).padStart(4,'0')}`}
