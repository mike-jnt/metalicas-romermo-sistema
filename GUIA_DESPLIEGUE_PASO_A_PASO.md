# GUÍA DE PUBLICACIÓN · METÁLICAS ROMERO SPARK v3.1

**Objetivo:** publicar en Firebase Hosting (plan Spark) una aplicación JavaScript conectada a Firestore y Authentication. Sin Cloud Functions, Cloud Run, App Hosting ni Firebase Storage.

## 0. Antes de empezar

- Cuenta con acceso de administrador al proyecto Firebase `metalicas-romero-sistema`.
- Instala Node.js 22 o superior: https://nodejs.org
- Para sincronizar con GitHub, instala Git: https://git-scm.com
- Haz respaldo de cotizaciones y precios de versiones anteriores. Este proyecto NO importa automáticamente SQLite ni el contenido de archivos antiguos.
- En Spark los adjuntos almacenados en Firestore consumen el cupo gratuito de base de datos. Hay límite de 6 MiB por archivo y **1 MiB por documento**; cada archivo se divide en fragmentos.

## 1. Abrir la aplicación de Windows (CMD)

Extrae todo el ZIP dentro de una carpeta. Evita abrir los `.cmd` dentro del ZIP sin extraer.

Doble clic en:

`01_INSTALAR_Y_PROBAR.cmd`

Equivale a ejecutar en CMD desde la carpeta del proyecto:

```cmd
npm install
npm run check
npm run build
```

Si las tres acciones funcionan, tendrás la carpeta `dist/` lista para Firebase Hosting.

## 2. Habilitar Firebase Spark

En https://console.firebase.google.com/project/metalicas-romero-sistema/overview :

1. **Build > Authentication > Sign-in method**: habilita `Email/Password`.
2. **Build > Firestore Database**: crea una base **(default)** con las opciones de región que elijas. No dejes reglas de prueba abiertas; las reemplazaremos desde el proyecto.
3. **Build > Hosting**: inicia la configuración de Hosting.
4. **Settings > Usage and billing**: verifica que el proyecto esté en `Spark` si quieres evitar habilitar facturación. Esta implementación no despliega servicios que requieran Blaze.

El archivo `.firebaserc` ya apunta a `metalicas-romero-sistema`. Firebase SDK usa la configuración web que facilitaste.

## 3. Conectar Firebase y publicar reglas

Ejecuta `02_CONECTAR_FIREBASE.cmd` (inicia sesión en el navegador).

Luego ejecuta `03_DESPLEGAR_REGLAS_FIRESTORE.cmd`.

Comandos equivalentes:

```cmd
npm install -g firebase-tools
firebase login
firebase use metalicas-romero-sistema
firebase deploy --only firestore --project metalicas-romero-sistema
```

En esta versión, las reglas solo dan acceso a UIDs previamente autorizados en la colección `users`. Nadie puede registrarse como administrador usando la aplicación.

## 4. Autorizar correos existentes de Firebase Authentication y crear ADMIN (seguro)

**No hay registro público:** la web solamente usa `signInWithEmailAndPassword`, por lo que el correo debe existir previamente en **Firebase Console > Authentication > Users**. Además, las reglas verifican que exista `users/{UID}` en Firestore, activo, con rol permitido y el mismo correo que figura en el token de Authentication.

La v3.1 incluye `10_SINCRONIZAR_USUARIOS_AUTH.cmd`, que hace una configuración inicial segura **desde tu computador**, utilizando el Firebase Admin SDK, no Cloud Functions. Puede usarse con Firebase Spark.

1. Habilita **Authentication > Sign-in method > Email/Password**. Comprueba en Authentication > Users que las cuentas deseadas ya estén creadas.
2. Abre **Firebase Console > Configuración del proyecto > Cuentas de servicio > Firebase Admin SDK > Generar nueva clave privada**. Descarga el archivo JSON y guárdalo **fuera de la carpeta del sistema** (por ejemplo, en una carpeta personal protegida). **Jamás lo subas a GitHub, lo compartas por chat ni lo copies dentro del ZIP.** Contiene una credencial con amplios privilegios.
3. Ejecuta `01_INSTALAR_Y_PROBAR.cmd` si todavía no has instalado dependencias.
4. Ejecuta `10_SINCRONIZAR_USUARIOS_AUTH.cmd` y pega la **ruta local** del archivo JSON cuando se solicite. **No pegues el contenido JSON ni lo envíes a nadie.**
5. El programa leerá los usuarios existentes de Authentication, mostrará cuál fue el **primer correo creado por fecha `creationTime`** y propondrá `role: admin, active: true` para su UID.
6. Los restantes correos existentes recibirán perfiles `role: reader, active: true` por defecto (sin acceso a edición). Perfiles de `editor` ya existentes conservan ese rol; usuarios deshabilitados en Authentication quedan inactivos. Escribe `APLICAR` para confirmar.
7. Si deseas que otro trabajador gestione cotizaciones o agendas, cambia **manualmente** `users/{UID}.role` a `editor` en Firestore Console, después de verificar la identidad. No entregues el archivo JSON de cuenta de servicio a trabajadores.

**Precauciones:** si el primer usuario está deshabilitado, hay fechas de creación iguales o ya existe otro perfil con rol `admin`, el script se detiene en lugar de cambiar permisos automáticamente. Revisa las cuentas desde Firebase Console. Si tus usuarios ya estaban autorizados, la sincronización conserva roles `reader/editor` y no modifica a otro administrador.

**Importante:** la interfaz web no puede enumerar las cuentas de Firebase Authentication, ni debe poder hacerlo. La validación de correo y contraseña se hace con Firebase Auth; el aprovisionamiento inicial de roles requiere permisos administrativos, por eso es un paso local separado. El script **no** instala Cloud Functions ni utiliza Firebase Storage.

## 5. Publicar web + reglas (SIN Blaze)

Ejecuta `04_DESPLEGAR_TODO_SPARK.cmd`.

Equivale a:

```cmd
npm run check
npm run build
firebase deploy --only "hosting,firestore" --project metalicas-romero-sistema
```

El proceso NO utiliza el componente `functions`. La dirección prevista, una vez publicado Hosting, es:

https://metalicas-romero-sistema.web.app

Si ya habías desplegado Functions de la versión antigua, **no se borran automáticamente** al quitar las configuraciones del proyecto. Revísalas desde Firebase Console y elimina únicamente las funciones antiguas que tengas identificadas, después de validar que esta versión funciona. Si el proyecto ya está en Blaze, quitar Functions no lo cambia automáticamente a Spark.

## 6. Probar el funcionamiento

1. Inicia sesión con el administrador autorizado.
2. Comprueba que aparezcan los dos proveedores iniciales.
3. Registra una referencia de ventana con ancho, alto, material, color y precio.
4. Genera una cotización y descarga su PDF.
5. Agenda una visita para el primer proveedor, de 9:00 a 10:00.
6. Intenta agendar otra entre 9:30 y 10:30 para el **mismo** proveedor: debe rechazarse.
7. Programa de 9:30 a 10:30 para el **segundo** proveedor: debe permitirse.
8. Adjunta una imagen pequeña a la cotización, comprueba que se pueda descargar y eliminar.
9. Abre en dos navegadores distintos autorizados y prueba una reserva simultánea sobre el mismo proveedor/día.
10. Revisa en Firebase Console los documentos y el panel de uso de Firestore.

**Precaución:** la lógica de conflictos se evaluó localmente, pero la prueba real de dos clientes simultáneos requiere desplegar en el proyecto y es obligatoria antes del uso productivo.

## 7. Actualizaciones

Para actualizar únicamente la interfaz, ejecuta `05_ACTUALIZAR_SOLO_WEB.cmd`.

Si cambiaste reglas, ejecuta `03_DESPLEGAR_REGLAS_FIRESTORE.cmd` o `04_DESPLEGAR_TODO_SPARK.cmd`.

Para verla en tu computador sin publicarla: `06_VER_WEB_EN_LOCAL.cmd`, abre `http://127.0.0.1:5173`.

Si inicias sesión en localhost, comprueba que `localhost` esté autorizado en Authentication > Settings > Authorized domains; según la fecha de creación del proyecto, puede requerir agregarse manualmente.

## 8. Subir el código a tu repositorio GitHub (error de identidad resuelto)

Repositorio configurado en `07_SUBIR_A_GITHUB.cmd`:

`https://github.com/mike-jnt/metalicas-romermo-sistema.git`

1. Revisa el repositorio privado en GitHub y verifica que tengas permisos para subir código.
2. Ejecuta `07_SUBIR_A_GITHUB.cmd` desde la carpeta extraída. Si Git no tiene identidad configurada, el asistente te preguntará **nombre y correo de GitHub**, y los guardará únicamente para este repositorio.
3. El asistente hace `git add`, crea el commit solo si hay cambios, establece `main` y ejecuta `git push -u origin main`.
4. Los mensajes `LF will be replaced by CRLF` son advertencias de finales de línea, **no errores**. El archivo `.gitattributes` incluido normaliza esos finales.
5. Si GitHub solicita autenticación, autoriza Git Credential Manager o usa las opciones ofrecidas por GitHub. No guardes contraseñas ni tokens en el código.
6. Si aparece `non-fast-forward` porque el repositorio remoto ya tiene otro historial (por ejemplo, agregaste README desde GitHub), NO uses `--force`. Consulta cómo integrar los historiales antes de subir.

Comandos alternativos si prefieres CMD manual, dentro de la carpeta del proyecto:

```cmd
git config --local user.name "Tu nombre de GitHub"
git config --local user.email "tu-correo-verificado-en-github@example.com"
git add .
git commit -m "Metálicas Romero: aplicación Spark y autenticación"
git branch -M main
git remote add origin https://github.com/mike-jnt/metalicas-romermo-sistema.git
git push -u origin main
```

El correo del commit de Git es **independiente** de los correos de Firebase Authentication. No copies claves de servicio ni archivos JSON secretos al repositorio. `node_modules` y `dist` se excluyen.

También puedes configurar publicación de Hosting desde GitHub con `08_CONFIGURAR_GITHUB_HOSTING.cmd`. Esto es opcional; no reemplaza la inicialización de cuentas.

## 9. Enlace GitHub Pages opcional

Ejecuta `09_PREPARAR_GITHUB_PAGES.cmd`. Publica `dist/` con GitHub Pages (por ejemplo con GitHub Actions). El Vite usa `base: './'` para funcionar desde subcarpetas.

**Obligatorio:** en Firebase Console > Authentication > Settings > Authorized domains, agrega `TU-USUARIO.github.io`. GitHub Pages es público; los datos se protegen con Auth y Firestore Rules. Tanto la web de GitHub Pages como Firebase Hosting comparten LA MISMA base de datos y los mismos usuarios.

## 10. Seguridad, límites y respaldo

- No utilices modo de prueba abierto de Firestore.
- Los roles se asignan solamente desde la consola; las reglas prohíben que un cliente cambie su rol.
- Para el bloqueo simultáneo, todos los clientes oficiales ejecutan transacciones sobre `/agendaDays/{proveedor_fecha}` y guardan el documento de visita conjuntamente. Esto evita cruces concurrentes en el flujo normal, pero un **editor con acceso al SDK podría manipular directamente datos**. Para garantías de integridad de servidor se necesitarían Functions o backend propio.
- La verificación matemática de las cotizaciones se ejecuta en JavaScript, no desde un servidor de confianza. Antes de emitir ofertas contractuales debe existir revisión humana.
- Firestore no está diseñado para grandes archivos. Cada archivo (máx. 6 MiB) requiere numerosos documentos, lecturas y escrituras y puede agotar las cuotas Spark.
- El respaldo JSON incluye datos comerciales, pero NO los archivos adjuntos. Guarda copias independientes de las fotografías y PDF importantes.
- El proyecto no incluye Cloud Functions ni Firebase Storage; las imágenes del **diseño de la página** se sirven como archivos estáticos de Hosting.
- El ZIP no trae una compilación `dist` verificada: requiere `npm install`, `npm run build` y desplegar con conexión a internet.

Soporte oficial: https://firebase.google.com/docs/hosting / https://firebase.google.com/docs/firestore / https://firebase.google.com/docs/auth
