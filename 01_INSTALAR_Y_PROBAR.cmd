@echo off
setlocal
cd /d "%~dp0"
title METALICAS ROMERO - SPARK - INSTALAR Y PROBAR
chcp 65001 >nul
echo ================================================
echo METALICAS ROMERO - SPARK v3.0

echo ================================================
where node >nul 2>nul || (echo [ERROR] Instala Node.js 22 o superior desde https://nodejs.org & pause & exit /b 1)
node --version
where npm >nul 2>nul || (echo [ERROR] No se encontro npm. & pause & exit /b 1)
call npm install || (echo [ERROR] Fallo npm install. Comprueba internet. & pause & exit /b 1)
call npm run check || (echo [ERROR] Fallaron las pruebas. No despliegues. & pause & exit /b 1)
call npm run build || (echo [ERROR] Fallo la compilacion. No despliegues. & pause & exit /b 1)
echo.
echo [OK] Pruebas y compilacion terminadas.
pause
