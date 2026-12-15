@echo off
setlocal
cd /d "%~dp0"
echo Compilando SPA para GitHub Pages (se debe publicar la carpeta dist).
call npm run build || (echo [ERROR] Fallo compilacion. & pause & exit /b 1)
echo.
echo [OK] Carpeta dist creada. Autoriza TU-USUARIO.github.io en Authentication > Settings > Authorized domains.
echo ADVERTENCIA: NO ES UNA BASE SEPARADA. Usa el MISMO proyecto Firestore.
pause
