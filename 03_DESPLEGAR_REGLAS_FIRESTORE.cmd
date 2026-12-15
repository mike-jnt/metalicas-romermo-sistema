@echo off
setlocal
cd /d "%~dp0"
title METALICAS ROMERO - REGLAS FIRESTORE
where firebase >nul 2>nul || (echo Ejecuta primero 02_CONECTAR_FIREBASE.cmd & pause & exit /b 1)
call firebase deploy --only "firestore" --project metalicas-romero-sistema
if errorlevel 1 (echo [ERROR] Reglas no publicadas. & pause & exit /b 1)
echo [OK] Reglas de Firestore publicadas.
pause
