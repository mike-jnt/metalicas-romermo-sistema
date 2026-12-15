@echo off
setlocal
cd /d "%~dp0"
call npm run build || (echo [ERROR] Compilacion fallida. & pause & exit /b 1)
call firebase deploy --only hosting --project metalicas-romero-sistema
pause
