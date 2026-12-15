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
 * Comprueba un registro de administrador inicial creado con Admin SDK.
 * El cliente no puede inventar ni escribir settings/authBootstrap.
 * No consulta el listado de usuarios (solo Admin SDK tiene esa capacidad).
 */
export function validateBootstrapForLogin(account, bootstrap){
  if(!account?.uid || !account?.email)throw Error('No encontramos una sesión de Firebase Authentication válida.');
  if(!account.active || !['admin','editor','reader'].includes(account.role))throw Error('El correo no tiene un perfil activo y autorizado en Firestore.');
  if(!bootstrap?.first_admin_uid || !bootstrap?.first_admin_email || bootstrap.project_id!=='metalicas-romero-sistema'){
    throw Error('Falta validar el primer administrador. Ejecuta la opción 10 del menú local para sincronizar Authentication con Firestore.');
  }
  const email=String(account.email).trim().toLowerCase();
  const firstEmail=String(bootstrap.first_admin_email).trim().toLowerCase();
  const firstByUid=account.uid===bootstrap.first_admin_uid;
  const firstByEmail=email===firstEmail;
  if(firstByUid!==firstByEmail)throw Error('El correo no coincide con la identidad del primer administrador. Contacta al responsable del sistema.');
  if(account.role==='admin'&&!firstByUid)throw Error('Acceso denegado: este correo no corresponde al primer administrador registrado.');
  if(firstByUid&&account.role!=='admin')throw Error('El primer correo de Authentication aún no tiene permisos de administrador. Ejecuta la opción 10 local.');
  return {firstAdminVerified: firstByUid, role:account.role, authorized:true};
}
