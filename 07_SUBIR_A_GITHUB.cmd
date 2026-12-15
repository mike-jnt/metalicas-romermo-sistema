@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul
cd /d "%~dp0"
title METALICAS ROMERO - SUBIR A GITHUB
set "REPO_URL=https://github.com/mike-jnt/metalicas-romermo-sistema.git"
echo =================================================
echo METALICAS ROMERO - ENVIO A GITHUB
 echo Repositorio: %REPO_URL%
echo =================================================
where git >nul 2>nul
if errorlevel 1 goto NO_GIT

if not exist ".git" (
  git init
  if errorlevel 1 goto FAIL
)

git config --local user.name >nul 2>nul
if errorlevel 1 (
  call :CONFIG_NAME
  if errorlevel 1 goto FAIL
)
git config --local user.email >nul 2>nul
if errorlevel 1 (
  call :CONFIG_EMAIL
  if errorlevel 1 goto FAIL
)

git remote get-url origin >nul 2>nul
if errorlevel 1 (
  git remote add origin "%REPO_URL%"
) else (
  git remote set-url origin "%REPO_URL%"
)
if errorlevel 1 goto FAIL

REM Es importante tener la lista de credenciales privadas excluidas en .gitignore.
git add .
if errorlevel 1 goto FAIL

git diff --cached --quiet
if errorlevel 1 (
  git commit -m "Metálicas Romero v3.1 - Git corregido y usuarios Firebase Authentication"
  if errorlevel 1 goto FAIL
) else (
  echo No hay cambios nuevos para commit.
)

git rev-parse --verify HEAD >nul 2>nul
if errorlevel 1 (
  echo [ERROR] No existe ningun commit. No se puede publicar la rama main.
  goto FAIL
)
git branch -M main
if errorlevel 1 goto FAIL

echo.
echo Enviando rama main a GitHub...
git push -u origin main
if errorlevel 1 (
  echo [ERROR] No se pudo subir. Verifica acceso a GitHub y si el repositorio remoto ya tiene otro historial.
  echo No uses --force para sobreescribir informacion remota.
  goto FAIL
)
echo.
echo [OK] Codigo guardado en GitHub: %REPO_URL%
pause
exit /b 0
:NO_GIT
echo [ERROR] Instala Git: https://git-scm.com/
:FAIL
echo [ERROR] No se completo el proceso. Copia el mensaje de error si necesitas ayuda.
pause
exit /b 1
:CONFIG_NAME
echo.
echo No se ha configurado el nombre de autor para este repositorio.
set /p "GIT_AUTHOR_NAME=Nombre que usaras en GitHub: "
if not defined GIT_AUTHOR_NAME exit /b 1
git config --local user.name "%GIT_AUTHOR_NAME%"
exit /b %errorlevel%
:CONFIG_EMAIL
echo.
echo Puedes usar tu correo de GitHub o tu direccion privada noreply.
set /p "GIT_AUTHOR_EMAIL=Correo de GitHub para los commits: "
if not defined GIT_AUTHOR_EMAIL exit /b 1
git config --local user.email "%GIT_AUTHOR_EMAIL%"
exit /b %errorlevel%
