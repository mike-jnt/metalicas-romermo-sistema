@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul
cd /d "%~dp0"
title METALICAS ROMERO - SINCRONIZAR AUTHENTICATION
 echo =================================================
echo METALICAS ROMERO - AUTORIZAR CUENTAS EXISTENTES
 echo =================================================
echo Este asistente necesita una credencial de cuenta de servicio del proyecto.
echo Descargala en Firebase Console ^> Configuracion ^> Cuentas de servicio.
echo Guardala FUERA de esta carpeta del proyecto y de GitHub.
echo No compartas ni publiques nunca ese archivo JSON.
echo.
where node >nul 2>nul
if errorlevel 1 (echo [ERROR] Instala Node.js 22 o superior. & pause & exit /b 1)
if not exist "node_modules\firebase-admin" (
  echo Instalando dependencias JavaScript...
  call npm install
  if errorlevel 1 (echo [ERROR] Fallo npm install. & pause & exit /b 1)
)
set /p "SERVICE_KEY=Ruta completa al JSON privado fuera del proyecto: "
if not defined SERVICE_KEY (echo Cancelado. & pause & exit /b 1)
set "SERVICE_KEY=%SERVICE_KEY:"=%"
if not exist "%SERVICE_KEY%" (echo [ERROR] El archivo no existe. & pause & exit /b 1)
node scripts/bootstrap-auth-users.mjs --key "%SERVICE_KEY%"
if errorlevel 1 (echo [ERROR] Revisa el detalle anterior. & pause & exit /b 1)
echo.
echo [OK] Revision de cuentas terminada.
pause
