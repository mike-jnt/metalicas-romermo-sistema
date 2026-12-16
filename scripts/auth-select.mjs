/* Funciones puras para el aprovisionamiento seguro y determinista de usuarios. */
export function pickFirstEmailUser(users) {
  const emailUsers = users.filter(u=>typeof u.email==='string' && u.email.trim());
  if (!emailUsers.length) throw Error('Authentication no contiene usuarios con correo.');
  const ordered = emailUsers.map(u=>({
    ...u,
    createdMs: Date.parse(u.metadata?.creationTime||'')
  })).sort((a,b)=>a.createdMs-b.createdMs || a.uid.localeCompare(b.uid));
  if(ordered.some(u=>!Number.isFinite(u.createdMs)))throw Error('Un usuario no tiene fecha de creación válida; selección manual necesaria.');
  if(ordered.length>1 && ordered[0].createdMs===ordered[1].createdMs)throw Error('Empate en la fecha de creación; verifica los usuarios manualmente.');
  if(ordered[0].disabled)throw Error(`El primer correo (${ordered[0].email}) está deshabilitado. Actívalo en Authentication antes de asignar admin.`);
  return {first:ordered[0],ordered};
}
/** Re-sincronizar NO reasigna admin al correo más antiguo después de una rotación. */
export function pickAuthorizedAdmin(users, marker){
  if(!marker || marker.project_id!=='metalicas-romero-sistema')throw Error('Marcador de administrador inválido.');
  const uid=marker.admin_uid||marker.first_admin_uid;
  const email=String(marker.admin_email||marker.first_admin_email||'').trim().toLowerCase();
  if(!uid||!email)throw Error('Marcador sin UID/correo del administrador vigente.');
  const ordered=users.filter(u=>u?.email).sort((a,b)=>Date.parse(a.metadata?.creationTime||'')-Date.parse(b.metadata?.creationTime||'') || a.uid.localeCompare(b.uid));
  const first=ordered.find(u=>u.uid===uid);
  if(!first || first.email.trim().toLowerCase()!==email)throw Error('El administrador vigente del marcador no coincide con Authentication.');
  if(first.disabled)throw Error('El administrador vigente está deshabilitado en Authentication.');
  return {first,ordered:[first,...ordered.filter(u=>u.uid!==first.uid)]};
}
export function desiredProfile(authUser,firstUid,existing){
  const first = authUser.uid===firstUid;
  if(!first && existing?.role==='admin')throw Error(`Existe otro admin: ${authUser.email}. Revisa roles antes de sincronizar.`);
  return {
    email:authUser.email,
    role:first?'admin':(existing?.role==='editor'?'editor':'reader'),
    active:first?true:authUser.disabled?false:(typeof existing?.active==='boolean'?existing.active:true)
  };
}
export function needsChange(existing,desired){
  return !existing || Object.entries(desired).some(([k,v])=>existing[k]!==v);
}

/**
 * Comprueba el administrador VIGENTE (puede haberse transferido desde CMD).
 * Nunca asigna roles desde el navegador; estos vienen del Admin SDK local.
 */
export function validateBootstrapForLogin(account, bootstrap){
  if(!account?.uid || !account?.email)throw Error('No encontramos una sesión de Firebase Authentication válida.');
  if(!account.active || !['admin','editor','reader'].includes(account.role))throw Error('El correo no tiene un perfil activo y autorizado en Firestore.');
  if(!bootstrap || bootstrap.project_id!=='metalicas-romero-sistema'){
    throw Error('Falta configurar el administrador. Ejecuta la opción 10 del menú local para sincronizar Authentication con Firestore.');
  }
  const uid=bootstrap.admin_uid||bootstrap.first_admin_uid;
  const adminEmail=bootstrap.admin_email||bootstrap.first_admin_email;
  if(!uid || !adminEmail)throw Error('Falta configurar el administrador. Ejecuta la opción 10 del menú local.');
  const email=String(account.email).trim().toLowerCase();
  const expected=String(adminEmail).trim().toLowerCase();
  const adminByUid=account.uid===uid;
  const adminByEmail=email===expected;
  if(adminByUid!==adminByEmail)throw Error('El correo no coincide con la identidad del administrador autorizado. Contacta al responsable del sistema.');
  if(account.role==='admin'&&!adminByUid)throw Error('Acceso denegado: este correo no corresponde al administrador autorizado.');
  if(adminByUid&&account.role!=='admin')throw Error('El administrador autorizado aún no tiene su rol registrado. Ejecuta la opción 10 local.');
  return {firstAdminVerified: adminByUid, role:account.role, authorized:true};
}
