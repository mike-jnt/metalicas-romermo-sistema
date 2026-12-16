/* METÁLICAS ROMERO · v3 Spark — Solo Firebase Hosting + Auth + Firestore. Sin Functions ni Storage. */
import {initializeApp} from 'firebase/app';
import {getAuth,signInWithEmailAndPassword,sendPasswordResetEmail,signOut,onAuthStateChanged} from 'firebase/auth';
import {getFirestore,collection,doc,getDoc,getDocs,query,where,limit,runTransaction,setDoc,updateDoc,writeBatch,deleteDoc} from 'firebase/firestore';
import {jsPDF} from 'jspdf';
import autoTable from 'jspdf-autotable';
import {calcQuote,cleanQuote,cleanPrice,cleanVisit,checkVisit,dateKey,validateFileInfo,numQuote} from './spark-logic.js';
import {validateBootstrapForLogin} from './scripts/auth-select.mjs';
import {parseApiRoute} from './routing.js';

const firebaseConfig={
 apiKey:'AIzaSyDNysTyzVQgxYZ63W7yTLloCGXhpxD-YVw',
 authDomain:'metalicas-romero-sistema.firebaseapp.com',
 projectId:'metalicas-romero-sistema',
 messagingSenderId:'490747015979',
 appId:'1:490747015979:web:b19a80e51ca15c639ccb6e'
};
const fireapp=initializeApp(firebaseConfig);
const auth=getAuth(fireapp),db=getFirestore(fireapp);
let profile=null,loginValidation=null;
const ready=new Promise(resolve=>onAuthStateChanged(auth,()=>resolve(),()=>resolve()));
const now=()=>new Date().toISOString();
const ref=(c,id)=>doc(db,c,String(id));
const named=(s,max=300)=>String(s??'').trim().slice(0,max);
const userCanWrite=()=>['admin','editor'].includes(profile?.role)&&profile?.active===true;
function assertWrite(){if(!userCanWrite())throw Error('Tu usuario solo tiene permisos de lectura.');}
function assertAdmin(){if(profile?.role!=='admin'||!profile?.active)throw Error('Solo el administrador puede realizar esta acción.');}
async function rows(c){const snap=await getDocs(query(collection(db,c),limit(900)));return snap.docs.map(d=>({...d.data(),id:Number(d.id)||d.id}));}
async function reprofile(){
 if(!auth.currentUser){profile=null;loginValidation=null;return null;}
 let s,b;
 try{
  s=await getDoc(ref('users',auth.currentUser.uid));
  profile=s.exists()?s.data():null;
  if(profile && String(profile.email||'').trim().toLowerCase()!==String(auth.currentUser.email||'').trim().toLowerCase())profile=null;
  if(!profile)throw Error('Este correo existe en Authentication, pero no tiene un perfil autorizado. Ejecuta la opción 10 del menú local.');
  // settings/authBootstrap lo establece exclusivamente Admin SDK local (no se puede escribir desde Hosting).
  b=await getDoc(ref('settings','authBootstrap'));
  loginValidation=validateBootstrapForLogin({...profile,uid:auth.currentUser.uid,email:auth.currentUser.email},b.exists()?b.data():null);
  return profile;
 }catch(e){
  profile=null;loginValidation=null;
  if(e.code==='permission-denied')throw Error('No fue posible verificar los permisos. Publica primero las reglas de Firestore y revisa tu perfil.');
  throw e;
 }
}
async function seqCreate(c,record){
 assertWrite();return runTransaction(db,async t=>{
  const cr=ref('counters',c);const ss=await t.get(cr);const n=Number(ss.data()?.value||0)+1;
  if(n>99999999)throw Error('Se alcanzó el límite de identificadores.');
  t.set(cr,{value:n});t.set(ref(c,n),{...record,id:n});return {id:n};
 });
}
async function ensureDefaultProviders(){
 if(profile?.role!=='admin')return;
 // Se crean únicamente en una base nueva; si los borraste intencionalmente, no se recrean.
 await runTransaction(db,async t=>{
  const sr=ref('settings','initialProviders'),pc=ref('counters','providers');
  const [flag,cnt,p1,p2]=await Promise.all([t.get(sr),t.get(pc),t.get(ref('providers',1)),t.get(ref('providers',2))]);
  if(flag.exists())return;
  t.set(sr,{initialized_at:now(),initialized_by:auth.currentUser.uid});
  if(!cnt.exists()||Number(cnt.data()?.value||0)<2)t.set(pc,{value:2});
  if(!p1.exists())t.set(ref('providers',1),{id:1,name:'Proveedor 1',phone:'',active:true});
  if(!p2.exists())t.set(ref('providers',2),{id:2,name:'Proveedor 2',phone:'',active:true});
 });
}
async function priceWrite(method,path,body){
 assertWrite();const m=path.match(/^\/prices\/(\d+)$/);
 if(path==='/prices'&&method==='POST')return {...await seqCreate('prices',{...cleanPrice(body),active:1,created_at:now()}),ok:true};
 if(!m)throw Error('Operación de precios no válida.');
 const target=ref('prices',m[1]),snap=await getDoc(target);
 if(!snap.exists())throw Error('El precio ya no existe.');
 if(method==='DELETE'){await updateDoc(target,{active:0,updated_at:now()});return {ok:true};}
 if(method==='PUT'){await setDoc(target,{...snap.data(),...cleanPrice(body),active:1,updated_at:now()});return {ok:true,id:Number(m[1])};}
 throw Error('Acción no admitida.');
}
async function providerWrite(method,path,body){
 assertWrite();const m=path.match(/^\/providers\/(\d+)$/);
 const record={name:named(body?.name,120),phone:named(body?.phone,80),active:body?.active!==false};
 if(!record.name)throw Error('El proveedor necesita un nombre.');
 if(path==='/providers'&&method==='POST')return {...await seqCreate('providers',record),ok:true};
 if(m&&method==='PUT'){
  const r=ref('providers',m[1]);if(!(await getDoc(r)).exists())throw Error('El proveedor no existe.');
  await updateDoc(r,record);return {ok:true};
 }
 throw Error('Operación de proveedor no admitida.');
}
async function quoteCatalog(lines){
 for(const item of lines){
  if(item.save_to_catalog!==true||!(Number(item.unit_price)>0))continue;
  try{
   const newP=cleanPrice(item);
   const original=item.price_entry_id?ref('prices',item.price_entry_id):null;
   if(original&&(await getDoc(original)).exists())await updateDoc(original,{...newP,updated_at:now()});
   else await seqCreate('prices',{...newP,active:1,created_at:now()});
  }catch(err){console.warn('No se agregó una referencia al tarifario:',err)}
 }
}
async function quoteWrite(method,path,body){
 assertWrite();const m=path.match(/^\/quotes\/(\d+)(\/status)?$/);
 if(path==='/quotes'&&method==='POST'){
  const q=cleanQuote(body);const created=await runTransaction(db,async t=>{
   const cr=ref('counters','quotes'),c=await t.get(cr),id=Number(c.data()?.value||0)+1;
   const number=numQuote(id,q.date);t.set(cr,{value:id});
   t.set(ref('quotes',id),{...q,id,number,created_at:now(),updated_at:now()});
   return {id,number};
  });await quoteCatalog(q.items);return {ok:true,...created};
 }
 if(!m)throw Error('Operación de cotización no válida.');
 const r=ref('quotes',m[1]),old=await getDoc(r);
 if(!old.exists())throw Error('No encontramos esa cotización.');
 if(method==='PATCH'&&m[2]==='/status'){
  if(!['Borrador','Enviada','Aceptada','Rechazada'].includes(body?.status))throw Error('Estado no válido.');
  await updateDoc(r,{status:body.status,updated_at:now()});return {ok:true};
 }
 if(method==='PUT'&&!m[2]){
  const q=cleanQuote(body);await setDoc(r,{...q,id:Number(m[1]),number:old.data().number,created_at:old.data().created_at,updated_at:now()});
  await quoteCatalog(q.items);return {ok:true,id:Number(m[1])};
 }
 throw Error('Operación de cotización no permitida.');
}
function dayFields(raw,provider,key){return {provider_id:provider,date:key.split('_').slice(1).join('_'),slots:raw,updated_at:now()}}
async function visitWrite(method,path,body){
 assertWrite();const m=path.match(/^\/visits\/(\d+)$/),isNew=path==='/visits'&&method==='POST',isCancel=m&&method==='DELETE';
 if(!isNew&&!m)throw Error('Operación de agenda no válida.');
 const v=isCancel?null:cleanVisit(body);
 try{return await runTransaction(db,async t=>{
  const oldRef=m?ref('visits',m[1]):null;
  const previousSnap=oldRef?await t.get(oldRef):null;
  if(oldRef&&!previousSnap.exists())throw Error('No se encontró la visita.');
  const previous=previousSnap?.data()||null;
  const current=isCancel?{...previous,status:'Cancelada'}:v;
  const provider=await t.get(ref('providers',current.provider_id));
  if(!provider.exists()||(!isCancel&&!provider.data().active))throw Error('El proveedor no está activo.');
  const previousDay=previous?ref('agendaDays',dateKey(previous)):null;
  const currentDay=ref('agendaDays',dateKey(current));
  const allDayRefs=previousDay&&previousDay.path!==currentDay.path?[previousDay,currentDay]:[currentDay];
  const daySnapshots=[];for(const d of allDayRefs)daySnapshots.push(await t.get(d));
  const dayEntries=Object.fromEntries(daySnapshots.map((snap,i)=>[allDayRefs[i].path,{...(snap.data()?.slots||{})}]));
  const counterRef=isNew?ref('counters','visits'):null;
  const counterSnap=counterRef?await t.get(counterRef):null;
  const visitId=isNew?Number(counterSnap.data()?.value||0)+1:Number(m[1]);
  const oldSlots=previousDay?dayEntries[previousDay.path]:null;
  const newSlots=dayEntries[currentDay.path];
  if(oldSlots)delete oldSlots[String(visitId)];
  if(current.status!=='Cancelada'){
   const conflicts=checkVisit(current,newSlots,visitId);
   if(conflicts.length)throw Error(`Horario ocupado: ${conflicts[0].title} (${conflicts[0].start_at.slice(11,16)} a ${conflicts[0].end_at.slice(11,16)}).`);
   newSlots[String(visitId)]={start_at:current.start_at,end_at:current.end_at,title:current.title};
  }
  // Se escriben agendaDays y visita en la misma transacción; dos clientes en paralelo
  // leen y actualizan el MISMO documento de día y Firestore reintenta conflictos.
  if(counterRef)t.set(counterRef,{value:visitId});
  if(previousDay&&previousDay.path!==currentDay.path)t.set(previousDay,dayFields(oldSlots,previous.provider_id,dateKey(previous)));
  t.set(currentDay,dayFields(newSlots,current.provider_id,dateKey(current)));
  t.set(ref('visits',visitId),{...previous,...current,day_key:dateKey(current),id:visitId,created_at:previous?.created_at||now(),updated_at:now()});
  return {ok:true,id:visitId};
 });}catch(err){throw Error(err?.message||'No se pudo guardar la cita. Comprueba si el horario sigue libre.');}
}
async function readOp(path){
 const {path:p,query:q}=parseApiRoute(path);
 if(p==='/prices'){
  let r=(await rows('prices')).filter(x=>x.active!==0),needle=named(q.get('q')).toLowerCase(),cat=q.get('category');
  if(needle)r=r.filter(x=>[x.model,x.material,x.color].some(v=>String(v||'').toLowerCase().includes(needle)));
  if(cat)r=r.filter(x=>x.category===cat);
  return r.sort((a,b)=>String(a.category).localeCompare(String(b.category))||String(a.model).localeCompare(String(b.model)));
 }
 if(p==='/providers')return (await rows('providers')).filter(x=>x.active!==false).sort((a,b)=>a.id-b.id);
 if(p==='/quotes'){
  const term=named(q.get('q')).toLowerCase();let r=await rows('quotes');
  if(term)r=r.filter(x=>[x.number,x.customer_name].some(v=>String(v||'').toLowerCase().includes(term)));
  return r.sort((a,b)=>b.id-a.id).slice(0,400);
 }
 const quote=p.match(/^\/quotes\/(\d+)$/);
 if(quote){const snap=await getDoc(ref('quotes',quote[1]));if(!snap.exists())throw Error('Cotización no encontrada.');return snap.data();}
 if(p==='/visits/availability/check'){
  const start=q.get('start_at'),end=q.get('end_at'),provider=Number(q.get('provider_id'));
  checkVisit({start_at:start,end_at:end});
  const snap=await getDoc(ref('agendaDays',`${provider}_${start.slice(0,10)}`));
  const conflicts=checkVisit({start_at:start,end_at:end},snap.data()?.slots||{},q.get('exclude_id'));
  return {available:conflicts.length===0,conflicts};
 }
 if(p==='/visits'){
  let vis=await rows('visits'),pid=Number(q.get('provider_id')||0),from=q.get('from_date'),to=q.get('to_date');
  if(pid)vis=vis.filter(x=>x.provider_id===pid);
  if(from)vis=vis.filter(x=>x.start_at.slice(0,10)>=from);
  if(to)vis=vis.filter(x=>x.start_at.slice(0,10)<=to);
  const names=new Map((await rows('providers')).map(x=>[x.id,x.name]));
  return vis.map(x=>({...x,provider_name:names.get(x.provider_id)||''})).sort((a,b)=>a.start_at.localeCompare(b.start_at));
 }
 if(p==='/dashboard'){
  const [quotes,prices,visits,providers]=await Promise.all(['quotes','prices','visits','providers'].map(rows));
  const date=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Bogota',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const upcoming=visits.filter(x=>!['Cancelada','Finalizada'].includes(x.status)&&x.start_at.slice(0,10)>=date).sort((a,b)=>a.start_at.localeCompare(b.start_at));
  const names=new Map(providers.map(x=>[x.id,x.name]));
  return {quote_count:quotes.length,open_quotes:quotes.filter(x=>['Borrador','Enviada'].includes(x.status)).length,quote_total:quotes.filter(x=>x.status==='Aceptada').reduce((a,x)=>a+(Number(x.total)||0),0),price_count:prices.filter(x=>x.active!==0).length,unpriced_count:prices.filter(x=>x.active!==0&&x.unit_price==null).length,pending_visits:upcoming.length,recent_quotes:quotes.sort((a,b)=>b.id-a.id).slice(0,5),next_visits:upcoming.slice(0,6).map(x=>({...x,provider:names.get(x.provider_id)||'Proveedor'}))};
 }
 throw Error('Ruta desconocida: '+p);
}
async function exportBackup(){
 assertAdmin();const [prices,quotes,visits,providers]=await Promise.all(['prices','quotes','visits','providers'].map(rows));
 const data={format:'metalicas-romero-firebase-v2',exported_at:now(),data:{prices,quotes,visits,providers}};
 const link=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
 link.href=url;link.download=`Respaldo_Romero_Spark_${now().slice(0,10)}.json`;link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
async function importBackup(text){
 assertAdmin();let data;try{data=JSON.parse(text)}catch{throw Error('Archivo JSON inválido.');}
 if(!['metalicas-romero-github-local-v1','metalicas-romero-firebase-v2'].includes(data?.format))throw Error('Versión de respaldo no compatible.');
 if(!['prices','quotes','visits','providers'].every(k=>Array.isArray(data?.data?.[k])))throw Error('Faltan colecciones en el respaldo.');
 const collections=['prices','quotes','visits','providers'];
 if((await getDocs(query(collection(db,'quotes'),limit(1)))).size||(await getDocs(query(collection(db,'visits'),limit(1)))).size)throw Error('Por seguridad, importa solamente en una base sin cotizaciones ni visitas.');
 const total=collections.reduce((n,k)=>n+data.data[k].length,0);if(total>160)throw Error('Respaldo demasiado grande para la importación directa: solicita migración administrada.');
 const daySlots={};
 for(const item of data.data.visits){
  if(item.status==='Cancelada')continue;
  const valid=cleanVisit(item),key=dateKey(valid);daySlots[key]??={};
  if(checkVisit(valid,daySlots[key]).length)throw Error('El respaldo contiene visitas superpuestas.');
  daySlots[key][String(item.id)]={start_at:valid.start_at,end_at:valid.end_at,title:valid.title};
 }
 const batch=writeBatch(db);
 for(const type of collections){let max=0;
  for(const item of data.data[type]){
   const n=Number(item.id);if(!Number.isSafeInteger(n)||n<=0)throw Error('Identificadores inválidos.');
   max=Math.max(max,n);batch.set(ref(type,n),{...item,...(type==='visits'?{day_key:dateKey(item)}:{}),id:n});
  }
  if(max){const old=await getDoc(ref('counters',type));batch.set(ref('counters',type),{value:Math.max(max,Number(old.data()?.value||0))});}
 }
 for(const [key,slots] of Object.entries(daySlots)){const [provider_id]=key.split('_');batch.set(ref('agendaDays',key),dayFields(slots,Number(provider_id),key));}
 await batch.commit();return {ok:true,imported:total};
}
function message(err){
 const code=String(err?.code||'');
 const map={
  'auth/invalid-credential':'Firebase no pudo validar esos datos (auth/invalid-credential). Verifica el correo en Authentication del proyecto metalicas-romero-sistema y restablece su contraseña si es necesario.',
  'auth/invalid-login-credentials':'Firebase no pudo validar el correo o la contraseña (auth/invalid-login-credentials). Comprueba los datos o restablece la contraseña.',
  'auth/wrong-password':'Firebase no pudo validar el correo o la contraseña (auth/wrong-password). Usa la opción de restablecimiento si hace falta.',
  'auth/user-not-found':'Firebase no pudo validar el correo o la contraseña (auth/user-not-found). Revisa el proyecto y el usuario registrado.',
  'auth/invalid-email':'La dirección de correo no tiene un formato válido (auth/invalid-email).',
  'auth/user-disabled':'Esta cuenta está deshabilitada en Firebase Authentication (auth/user-disabled).',
  'auth/operation-not-allowed':'El método Correo electrónico/Contraseña no está habilitado en Firebase Authentication (auth/operation-not-allowed).',
  'auth/invalid-api-key':'Firebase rechazó la configuración de la app (auth/invalid-api-key). Revisa el proyecto de Firebase.',
  'auth/app-not-authorized':'La aplicación no está autorizada para usar este proyecto Firebase (auth/app-not-authorized).',
  'auth/unauthorized-domain':'El dominio actual no está autorizado en Authentication (auth/unauthorized-domain).',
  'auth/network-request-failed':'No fue posible contactar a Firebase. Revisa tu conexión a Internet.',
  'auth/too-many-requests':'Firebase bloqueó temporalmente los intentos de acceso. Inténtalo más tarde o recupera la contraseña.',
  'permission-denied':'La contraseña fue aceptada, pero Firestore no permitió validar el perfil. Revisa las reglas publicadas y la opción 10 del CMD.',
  'unavailable':'Sin conexión con Firestore. Revisa internet.'
 };
 return new Error(map[code]||err?.message||'No fue posible completar la solicitud en Firebase.');
}
window.romeroCloudApi=async function(endpoint,{method='GET',body=null}={}){
 await ready;
 if(endpoint==='/session'){
  await reprofile();
  if(auth.currentUser && loginValidation?.authorized && loginValidation.role==='admin')await ensureDefaultProviders();
  return {authenticated:Boolean(auth.currentUser&&loginValidation?.authorized),needs_setup:false,setup_token_required:false,username:auth.currentUser?.email||'',role:loginValidation?.role||null,firstAdminVerified:loginValidation?.firstAdminVerified||false};
 }
 if(endpoint==='/password-reset'&&method==='POST'){
  const email=String(body?.email||'').trim();
  if(!email||!email.includes('@'))throw Error('Escribe primero tu correo electrónico para recuperar la contraseña.');
  try{
   await sendPasswordResetEmail(auth,email);
   return {ok:true};
  }catch(e){
   // Evitar revelar si una cuenta existe: mismo resultado cuando el proveedor
   // devuelve user-not-found en proyectos sin protección contra enumeración.
   if(e?.code==='auth/user-not-found')return {ok:true};
   throw message(e);
  }
 }
 if(endpoint==='/login'&&method==='POST'){
  try{
   await signInWithEmailAndPassword(auth,String(body?.username||'').trim(),String(body?.password||''));
   await reprofile();
   if(profile.role==='admin')await ensureDefaultProviders();
   return {ok:true,role:loginValidation.role,firstAdminVerified:loginValidation.firstAdminVerified};
  }catch(e){
   await signOut(auth).catch(()=>{});profile=null;loginValidation=null;
   throw message(e);
  }
 }
 if(endpoint==='/setup')throw Error('Spark: el administrador se autoriza desde Firebase Console, no desde el navegador.');
 if(endpoint==='/logout'&&method==='POST'){await signOut(auth);profile=null;loginValidation=null;return {ok:true};}
 if(!auth.currentUser||!loginValidation?.authorized)throw Error('Debes iniciar sesión con una cuenta autorizada.');
 try{
  if(method==='GET')return await readOp(endpoint);
  if(endpoint.startsWith('/prices'))return await priceWrite(method,endpoint,body);
  if(endpoint.startsWith('/providers'))return await providerWrite(method,endpoint,body);
  if(endpoint.startsWith('/quotes'))return await quoteWrite(method,endpoint,body);
  if(endpoint.startsWith('/visits'))return await visitWrite(method,endpoint,body);
  throw Error('Operación no soportada.');
 }catch(e){throw message(e)}
};
window.romeroExportBackup=exportBackup;
window.romeroImportBackup=importBackup;

// Archivos guardados en Firestore como metadatos y fragmentos Base64, NO en Firebase Storage.
const allowedMime=['application/pdf','image/jpeg','image/png','image/webp'];
const FILE_LIMIT=6*1024*1024,CHUNK_CHARS=200000;
async function sha256(bytes){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('')}
function toB64(bytes){let s='';for(let i=0;i<bytes.length;i+=32768)s+=String.fromCharCode(...bytes.subarray(i,i+32768));return btoa(s)}
function fromB64(s){const raw=atob(s),a=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)a[i]=raw.charCodeAt(i);return a}
function signature(a,m){if(m==='application/pdf')return a.slice(0,5).every((x,i)=>x===[37,80,68,70,45][i]);if(m==='image/jpeg')return a[0]===255&&a[1]===216&&a[2]===255;if(m==='image/png')return a.slice(0,8).every((x,i)=>x===[137,80,78,71,13,10,26,10][i]);if(m==='image/webp')return String.fromCharCode(...a.slice(0,4))==='RIFF'&&String.fromCharCode(...a.slice(8,12))==='WEBP';return false;}
window.romeroUploadAttachment=async(quoteId,file,onProgress=()=>{})=>{
 assertWrite();validateFileInfo(file);
 const quote=await getDoc(ref('quotes',quoteId));if(!quote.exists())throw Error('La cotización no existe.');
 const buff=await file.arrayBuffer(),bytes=new Uint8Array(buff);
 if(!signature(bytes,file.type))throw Error('El contenido del archivo no coincide con su formato.');
 const b64=toB64(bytes),hash=await sha256(buff),count=Math.ceil(b64.length/CHUNK_CHARS);
 const fileId=crypto.randomUUID(),meta=ref('quoteAttachments',fileId);
 const record={quote_id:Number(quoteId),name:named(file.name,120),mime:file.type,size:file.size,sha256:hash,chunk_count:count,status:'uploading',created_by:auth.currentUser.uid,created_at:now()};
 await setDoc(meta,record);
 let completed=false;
 try{
  for(let i=0;i<count;i++){
   const piece=b64.slice(i*CHUNK_CHARS,(i+1)*CHUNK_CHARS);
   await setDoc(doc(meta,'chunks',String(i).padStart(4,'0')),{index:i,data:piece,owner:auth.currentUser.uid});
   onProgress(Math.round((i+1)/count*100));
  }
  await updateDoc(meta,{status:'ready'});completed=true;
  return {ok:true,id:fileId};
 }finally{if(!completed){console.warn('Carga interrumpida. Se intentará limpiar el archivo incompleto.');
  try{for(let i=0;i<count;i++)await deleteDoc(doc(meta,'chunks',String(i).padStart(4,'0')));await deleteDoc(meta)}catch(e){console.warn('No se pudo limpiar totalmente:',e)}
 }}
};
window.romeroListAttachments=async quoteId=>{
 const s=await getDocs(query(collection(db,'quoteAttachments'),where('quote_id','==',Number(quoteId))));
 return s.docs.map(x=>({id:x.id,...x.data()})).filter(x=>x.status==='ready').sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)));
};
window.romeroOpenAttachment=async id=>{
 const metaSnap=await getDoc(ref('quoteAttachments',id));if(!metaSnap.exists()||metaSnap.data().status!=='ready')throw Error('Archivo no disponible.');
 const meta=metaSnap.data(),parts=await getDocs(collection(db,'quoteAttachments',id,'chunks'));
 const sorted=parts.docs.map(x=>x.data()).sort((a,b)=>a.index-b.index);
 if(sorted.length!==meta.chunk_count||sorted.some((x,i)=>x.index!==i))throw Error('El archivo está incompleto.');
 const bytes=fromB64(sorted.map(x=>x.data).join(''));
 if(bytes.length!==meta.size||await sha256(bytes.buffer)!==meta.sha256)throw Error('El archivo no superó la revisión de integridad.');
 const link=document.createElement('a'),url=URL.createObjectURL(new Blob([bytes],{type:meta.mime}));
 link.href=url;link.download=meta.name;link.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
};
window.romeroDeleteAttachment=async id=>{
 assertWrite();const refMeta=ref('quoteAttachments',id),s=await getDoc(refMeta);
 if(!s.exists())throw Error('Archivo no encontrado.');
 const chunks=await getDocs(collection(db,'quoteAttachments',id,'chunks'));
 const batch=writeBatch(db);for(const chunk of chunks.docs)batch.delete(chunk.ref);batch.delete(refMeta);await batch.commit();return {ok:true};
};

function cop(v){return '$'+Math.round(Number(v)||0).toLocaleString('es-CO')}
function toDataUrl(blob){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(blob)})}
async function logoData(){try{const response=await fetch(new URL('./assets/logo-full.png',document.baseURI));if(!response.ok)return null;return await toDataUrl(await response.blob())}catch{return null}}
async function createQuotePDF(quote){
 const q=quote && typeof quote==='object'?quote:{};
 const doc=new jsPDF({unit:'mm',format:'a4'});
 const pageWidth=doc.internal.pageSize.getWidth();
 doc.setFillColor(18,24,32);doc.rect(0,0,pageWidth,38,'F');
 doc.setFillColor(203,22,50);doc.rect(0,37,pageWidth,2,'F');
 const logo=await logoData();
 if(logo){try{doc.addImage(logo,'PNG',13,6,29,27,undefined,'FAST')}catch{}}
 doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(18);doc.text('METÁLICAS ROMERO',47,17);
 doc.setFont('helvetica','normal');doc.setFontSize(9);doc.text('Herrería, soldadura y soluciones en metal',47,24);
 doc.setFontSize(9);doc.text('WhatsApp +57 315 164 8989',47,30);
 doc.setTextColor(35,44,58);doc.setFont('helvetica','bold');doc.setFontSize(18);doc.text('COTIZACIÓN',14,53);
 doc.setFont('helvetica','normal');doc.setFontSize(10);doc.text(q.number||'MR',195,49,{align:'right'});
 doc.text('Fecha: '+(q.date||'')+'    Vigencia: '+(q.valid_until||''),195,55,{align:'right'});
 doc.setDrawColor(224,225,230);doc.line(14,61,195,61);
 doc.setFontSize(9);doc.setFont('helvetica','bold');doc.text('CLIENTE',14,69);
 doc.setFont('helvetica','normal');doc.text(String(q.customer_name||''),14,75);
 doc.text(String(q.customer_phone||''),14,80);doc.text(String(q.customer_email||''),14,85);
 const addr=doc.splitTextToSize(String(q.customer_address||''),90);doc.text(addr,14,90);
 doc.setFont('helvetica','bold');doc.text('ESTADO',140,69);
 doc.setFont('helvetica','normal');doc.text(String(q.status||''),140,75);
 let start=Math.max(100,93+(addr.length-1)*4);
 const cols=q.items.map(i=>{
  const labels=[String(i.model||''),[i.material,i.color,i.finish].filter(Boolean).join(' · '),[i.width_m?'An '+i.width_m+' m':'',i.height_m?'Al '+i.height_m+' m':'',i.length_m?'La '+i.length_m+' m':''].filter(Boolean).join(' / ')].filter(Boolean).join('\n');
  return [labels,String(i.quantity||1),i.unit==='m2'?'m²':i.unit==='metro_lineal'?'m':String(i.unit||'unidad'),cop(i.unit_price),cop(i.line_total)];
 });
 autoTable(doc,{startY:start,head:[['PRODUCTO / DESCRIPCIÓN','CANT.','UNID.','PRECIO','TOTAL']],body:cols,margin:{left:14,right:14},styles:{font:'helvetica',fontSize:8,cellPadding:3,overflow:'linebreak'},headStyles:{fillColor:[29,37,50],textColor:[255,255,255],fontStyle:'bold'},alternateRowStyles:{fillColor:[246,247,249]},columnStyles:{0:{cellWidth:78},1:{cellWidth:17,halign:'right'},2:{cellWidth:18},3:{cellWidth:29,halign:'right'},4:{cellWidth:34,halign:'right'}},didDrawPage:()=>{}});
 let y=doc.lastAutoTable.finalY+10;
 const rows=[['Subtotal',cop(q.subtotal)]];
 if(q.discount)rows.push(['Descuento','- '+cop(q.discount)]);
 if(q.shipping)rows.push(['Transporte',cop(q.shipping)]);
 if(q.tax_pct)rows.push(['Impuestos ('+q.tax_pct+'%)',cop(q.tax_amount)]);
 rows.push(['TOTAL',cop(q.total)]);
 const height=rows.length*7+12;
 if(y+height>273){doc.addPage();y=18}
 for(const [key,value] of rows){const isTotal=key==='TOTAL';if(isTotal){doc.setDrawColor(205,24,49);doc.setLineWidth(0.8);doc.line(112,y-3,195,y-3);doc.setFont('helvetica','bold');doc.setFontSize(12)}else{doc.setFont('helvetica','normal');doc.setFontSize(9)}doc.setTextColor(30,39,50);doc.text(key,117,y);doc.text(value,195,y,{align:'right'});y+=isTotal?9:7}
 for(const [title,txt] of [['CONDICIONES COMERCIALES',q.conditions],['OBSERVACIONES',q.notes]]){
  if(!txt)continue;const lines=doc.splitTextToSize(String(txt),180);
  if(y+lines.length*4.5+15>275){doc.addPage();y=20}
  doc.setFont('helvetica','bold');doc.setFontSize(9);doc.text(title,14,y);y+=6;
  doc.setFont('helvetica','normal');doc.setFontSize(9);doc.text(lines,14,y);y+=lines.length*4.5+7;
 }
 const n=doc.internal.getNumberOfPages();
 for(let p=1;p<=n;p++){doc.setPage(p);doc.setFont('helvetica','normal');doc.setTextColor(105,111,120);doc.setFontSize(8);doc.line(14,283,195,283);doc.text('METÁLICAS ROMERO · Cotización sujeta a condiciones indicadas.',14,289);doc.text(`${p} / ${n}`,195,289,{align:'right'})}
 const name=`Cotizacion_${String(q.number||'MR').replace(/[^A-Za-z0-9_-]/g,'_')}.pdf`;
 return {blob:doc.output('blob'),name};
}
window.romeroPrintQuote=async quote=>{const {blob,name}=await createQuotePDF(quote);const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),60000)};
window.romeroArchiveQuotePDF=async(quote,onProgress=()=>{})=>{const {blob,name}=await createQuotePDF(quote);return window.romeroUploadAttachment(quote.id,new File([blob],name,{type:'application/pdf'}),onProgress)};
