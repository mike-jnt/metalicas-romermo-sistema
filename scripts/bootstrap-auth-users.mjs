/**
 * METÁLICAS ROMERO - INICIALIZACIÓN LOCAL, NO WEB.
 * Lee usuarios reales de Firebase Authentication con Admin SDK (credenciales externas),
 * selecciona el correo con fecha de creación más antigua y registra roles en Firestore.
 * No se ejecuta desde Firebase Hosting, no usa Functions ni Storage.
 */
import path from 'node:path';
import {readFile,realpath} from 'node:fs/promises';
import {createInterface} from 'node:readline/promises';
import {stdin as input,stdout as output} from 'node:process';
import {initializeApp,cert,deleteApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
import {pickFirstEmailUser,desiredProfile,needsChange} from './auth-select.mjs';

const PROJECT='metalicas-romero-sistema';
const keyPos=process.argv.indexOf('--key');
const file=keyPos>=0 ? process.argv[keyPos+1] : '';
if(!file){console.error('Uso: node scripts/bootstrap-auth-users.mjs --key "C:\\ruta\\credencial-privada.json"');process.exit(2)}
const projectRoot=path.resolve(import.meta.dirname,'..');
let app;
let rl;
try {
  const keyFile=await realpath(path.resolve(file));
  if(keyFile===projectRoot || keyFile.startsWith(projectRoot+path.sep))throw Error('La clave privada está DENTRO de la carpeta del proyecto. Muévela a una carpeta externa antes de continuar para no subirla a GitHub.');
  const key=JSON.parse(await readFile(keyFile,'utf8'));
  if(key.project_id!==PROJECT || key.type!=='service_account' || !key.private_key || !key.client_email)throw Error(`JSON incorrecto: requiere cuenta de servicio del proyecto ${PROJECT}.`);
  app=initializeApp({credential:cert(key),projectId:PROJECT});
  const adminAuth=getAuth(app);
  const db=getFirestore(app);
  const users=[];
  let pageToken;
  do {
    const page=await adminAuth.listUsers(1000,pageToken);
    users.push(...page.users);
    pageToken=page.pageToken;
  }while(pageToken);
  const {first,ordered}=pickFirstEmailUser(users);
  const adminExisting=await db.collection('users').where('role','==','admin').get();
  for(const existing of adminExisting.docs){
    if(existing.id!==first.uid)throw Error(`Ya existe un perfil admin distinto (${existing.id}). No se cambió ningún permiso. Revísalo desde Firebase Console.`);
  }
  console.log('\nPROYECTO: '+PROJECT);
  console.log('Cuentas con correo encontradas: '+ordered.length);
  console.log('PRIMER CORREO EN AUTHENTICATION (por creationTime):');
  console.log('  '+first.email+'  |  '+first.metadata.creationTime+'  |  UID '+first.uid);
  console.log('\nOtros correos:');
  for(const u of ordered.slice(1))console.log(`  ${u.email} | ${u.disabled?'deshabilitado':'activo'} | ${u.metadata.creationTime}`);
  console.log('\nSe asignará admin SOLO al primer correo. Los demás perfiles nuevos serán reader (solo lectura).');
  console.log('Los perfiles existentes de editor conservarán su rol; los usuarios deshabilitados se desactivarán.');
  const docs=await Promise.all(ordered.map(u=>db.collection('users').doc(u.uid).get()));
  const changes=[];
  for(let i=0;i<ordered.length;i++){
    const u=ordered[i], old=docs[i].exists?docs[i].data():null;
    const desired=desiredProfile(u,first.uid,old);
    if(needsChange(old,desired))changes.push({uid:u.uid,desired,new:!old});
  }
  console.log(`\nPerfiles a crear o actualizar: ${changes.length}.`);
  if(!changes.length){console.log('No hay cambios. Los correos ya están sincronizados.');process.exitCode=0}
  else {
    rl=createInterface({input,output});
    const answer=(await rl.question('Para aplicar en FIRESTORE escribe exactamente APLICAR: ')).trim();
    if(answer!=='APLICAR'){console.log('Cancelado sin modificar Firestore.');process.exitCode=0}
    else {
      for(let i=0;i<changes.length;i+=400){
        const batch=db.batch();
        for(const row of changes.slice(i,i+400)){
          const dref=db.collection('users').doc(row.uid);
          batch.set(dref,{...row.desired,synced_at:new Date().toISOString()},{merge:true});
        }
        await batch.commit();
      }
      console.log('\n[OK] Usuarios sincronizados. ADMIN: '+first.email);
      console.log('Los demás pueden iniciar sesión; para permitirles modificar cotizaciones y agenda, cambia role a editor en Firestore Console.');
    }
  }
}catch(error){console.error('\n[ERROR] '+(error?.message||error));process.exitCode=1}
finally{if(rl)rl.close();if(app)await deleteApp(app)}
