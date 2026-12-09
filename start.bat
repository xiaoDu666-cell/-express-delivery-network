@echo off
chcp 65001 >nul
title 快递中转网络与配送路线 - 调度中心
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo [错误] 未找到 Node.js，请先安装 Node.js 18 以上版本。
  pause
  exit /b 1
)
echo 正在启动本地服务，2 秒后自动打开浏览器...
start "" /min cmd /c "timeout /t 2 >nul & start http://127.0.0.1:4580"
node "server\index.js"
pause
