@echo off
setlocal
cd /d "%~dp0"
echo Opcion adicional: configurar CI/CD de Firebase Hosting con GitHub.
echo ATENCION: Firebase puede modificar firebase.json o crear workflows.
echo Haz una copia/commit antes de continuar.
pause
call firebase init hosting:github --project metalicas-romero-sistema
pause
