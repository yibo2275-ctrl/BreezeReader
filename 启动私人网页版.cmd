@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist "dist\build\h5\index.html" (
  echo 首次启动正在构建网页版...
  call npm run build:h5
)
node scripts\serve-web.mjs
pause
