@echo off
setlocal
cd /d "%~dp0"
title METALICAS ROMERO - SPARK - DESPLEGAR TODO
where firebase >nul 2>nul || (echo Ejecuta 02_CONECTAR_FIREBASE.cmd & pause & exit /b 1)
call npm run check || (echo [ERROR] Pruebas fallidas. & pause & exit /b 1)
call npm run build || (echo [ERROR] No se pudo compilar. & pause & exit /b 1)
call firebase deploy --only "hosting,firestore" --project metalicas-romero-sistema
if errorlevel 1 (echo [ERROR] No se completo el despliegue. & pause & exit /b 1)
echo.
echo [OK] Verifica https://metalicas-romero-sistema.web.app
pause
