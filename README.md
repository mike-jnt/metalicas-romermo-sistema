# METÁLICAS ROMERO · SISTEMA WEB 3.1 — FIREBASE SPARK

**Sin Python · sin Cloud Functions · sin Firebase Storage · sin servicios Blaze obligatorios.**

Aplicación web responsive con identidad de marca MR. Código JavaScript (Vite + Firebase SDK + jsPDF).

## Módulos
- Cotizaciones, control de estado y PDF con logo. Envío a WhatsApp: descargar PDF y adjuntarlo al chat.
- Tabla de precios por producto, medidas, material, acabado, color y unidad de cobro.
- Agendas de dos proveedores iniciales; permite agregar proveedores. Las visitas de cada proveedor se reservan en transacciones sobre `agendaDays`.
- Fotografías, planos y PDF asociados a cotizaciones en Firestore, por fragmentos (hasta 6 MiB por archivo). **No se usa Firebase Storage.**
- Firebase Authentication con correo y contraseña; perfiles `admin`, `editor` y `reader` vinculados a usuarios existentes de Authentication mediante herramienta local de inicialización.
- Respaldo JSON básico para precios, cotizaciones, visitas y proveedores; NO incluye binarios adjuntos.

## Instalación rápida (Windows)
1. Instala Node.js 22+ y Git (Git opcional para publicación en Firebase).
2. Ejecuta `01_INSTALAR_Y_PROBAR.cmd`.
3. En Firebase Console del proyecto `metalicas-romero-sistema` habilita **Authentication > Email/Password** y **Cloud Firestore (base predeterminada)**.
4. Ejecuta `02_CONECTAR_FIREBASE.cmd`.
5. Ejecuta `03_DESPLEGAR_REGLAS_FIRESTORE.cmd`.
6. Ejecuta `10_SINCRONIZAR_USUARIOS_AUTH.cmd` para sincronizar los correos existentes en Firebase Authentication y asignar como administrador al correo con fecha de creación más antigua. Se requiere un archivo de cuenta de servicio privado, guardado fuera del repositorio. Lee la guía.
7. Ejecuta `04_DESPLEGAR_TODO_SPARK.cmd`.
8. Accede a `https://metalicas-romero-sistema.web.app` si Hosting confirmó que ese sitio existe.

> No existe alta pública de administradores, ni se incluyen usuarios/contraseñas en el código. Los demás correos existentes reciben perfil de lectura por defecto; se puede otorgar rol editor desde Firestore Console.

## Arquitectura
- Firebase Hosting: sirve `dist/` (sin backend Python).
- Firebase Auth: acceso autorizado por UID.
- Firestore: `users`, `prices`, `quotes`, `visits`, `providers`, `agendaDays`, `counters`, `settings`, `quoteAttachments` (y subcolecciones `chunks`).
- En el navegador se ejecutan las consultas, transacciones, validaciones y generación de PDF.

## Limitaciones y seguridad
- Esta versión es para un **equipo interno de confianza**: los roles `admin` y `editor` pueden escribir. Las reglas protegen contra visitantes no autorizados, pero, sin backend de confianza, un usuario editor malicioso podría alterar importes o el estado de la agenda usando directamente el SDK. Para control antifraude exigente se necesita una capa de servidor.
- La reserva concurrente se serializa en un documento de agenda por proveedor y día mediante `runTransaction`; se ha probado la función de detección de cruces, pero NO se ha validado contra dos clientes reales de Firestore en esta entrega.
- Las transacciones requieren conexión a internet; no se admiten reservas offline.
- Archivos de 6 MiB usan muchas lecturas/escrituras en Firestore y consumen cuotas Spark. Comprime fotos antes de adjuntar.
- Las fotos del diseño de la web (logo y banners) son archivos estáticos del frontend publicados en Firebase Hosting; las imágenes y los documentos cargados por los usuarios se guardan en Firestore.
- No se migran automáticamente los datos del proyecto anterior; exporta desde v2 antes de reemplazarlo y revisa la migración.
- La importación JSON requiere una base sin cotizaciones ni visitas y no incorpora archivos adjuntos.
- El ZIP no contiene `node_modules`. Se requieren `npm install` y pruebas de despliegue desde una computadora con internet.

**GitHub:** se corrigió `07_SUBIR_A_GITHUB.cmd` para pedir la identidad Git solamente si falta, hacer un commit real antes de subir `main` y reutilizar el repositorio privado que proporcionaste. `.gitattributes` reduce los avisos LF/CRLF.

**Inicialización de usuarios:** `10_SINCRONIZAR_USUARIOS_AUTH.cmd` usa Admin SDK de forma **local**: busca cuentas existentes en Authentication por fecha de creación y crea perfiles en Firestore para ellas. La cuenta de servicio no debe subirse jamás a GitHub.

Lee **`GUIA_DESPLIEGUE_PASO_A_PASO.md`** para instrucciones detalladas de Firebase, GitHub y usuarios.
