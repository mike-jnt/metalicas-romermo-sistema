@echo off
setlocal
cd /d "%~dp0"
title METALICAS ROMERO - SPARK - CONECTAR FIREBASE
where node >nul 2>nul || (echo Instala Node.js. & pause & exit /b 1)
call npm install -g firebase-tools || (echo No se pudo instalar Firebase CLI. & pause & exit /b 1)
call firebase login || (echo Inicio de sesion fallido. & pause & exit /b 1)
call firebase use metalicas-romero-sistema || (echo Revisa permisos y proyecto Firebase. & pause & exit /b 1)
call firebase projects:list
echo.
echo [OK] Proyecto conectado. Habilita Authentication correo y clave y Firestore.
pause
