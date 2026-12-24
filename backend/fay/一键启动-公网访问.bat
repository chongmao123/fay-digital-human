@echo off
chcp 65001 >nul
title Fay 数字人 - 一键启动公网访问

echo ============================================
echo   Fay 数字人 - 一键启动公网访问
echo   用途: 启动后端 / ASR / 合并代理, 并申请临时公网地址
echo ============================================
echo.

set "FAY=E:\DSH\3D数字人开发\fay\backend\fay"
set "PY=E:\DSH\3D数字人开发\fay\.venv\Scripts\python.exe"
set "CACHE=E:\DSH\_caches\tmp"
set "LTLOG=%CACHE%\lt.log"
set "NPX=F:\35368\新建文件夹 (2)\node.js\npx.exe"

:: 1. 合并代理 8899 (HTTP 5000 + WS 10003 都走它)
netstat -ano | findstr ":8899" | findstr LISTENING >nul 2>&1
if errorlevel 1 (
  echo [启动] 合并代理 8899
  start "" /min cmd /c ""%PY%" "%FAY%\tools\fay_proxy.py" > "%CACHE%\fay_proxy.log" 2>&1"
) else (
  echo [跳过] 合并代理 8899 已运行
)

:: 2. Fay 后端 5000
netstat -ano | findstr ":5000" | findstr LISTENING >nul 2>&1
if errorlevel 1 (
  echo [启动] Fay 后端 5000
  start "" /min /D "%FAY%" cmd /c ""%PY%" main.py start > "%FAY%\logs\backend_console.log" 2>&1"
) else (
  echo [跳过] Fay 后端 5000 已运行
)

:: 3. SenseVoice ASR 10197 (首次启动需下载/加载模型, 约 1-2 分钟)
netstat -ano | findstr ":10197" | findstr LISTENING >nul 2>&1
if errorlevel 1 (
  echo [启动] SenseVoice ASR 10197
  start "" /min /D "%FAY%\test\FunAudioLLM\SenseVoice" cmd /c "set MODELSCOPE_CACHE=E:\DSH\asr_models&& ""%PY%" -u server.py --host 0.0.0.0 --port 10197 > "%CACHE%\sensevoice.log" 2>&1""
) else (
  echo [跳过] SenseVoice ASR 10197 已运行
)

:: 4. 等后端就绪再申请隧道
echo.
echo 等待服务就绪 (ASR 首次启动较慢)...
timeout /t 25 /nobreak >nul

echo [启动] 申请 localtunnel 公网地址 ...
if exist "%LTLOG%" del "%LTLOG%" /f /q
start "" /min cmd /c ""%NPX%" -y localtunnel --port 8899 > "%LTLOG%" 2>&1"

set "URL="
for /L %%i in (1,1,30) do (
  timeout /t 2 /nobreak >nul
  for /f "tokens=4" %%a in ('type "%LTLOG%" 2^>nul ^| findstr /c:"your url is:"') do set "URL=%%a"
  if defined URL goto :found
)

:found
echo.
echo ============================================
if defined URL (
  echo   公网地址: %URL%
) else (
  echo   未获取到地址, 请查看日志: %LTLOG%
)
echo   首次访问密码: 本机公网IP, 到 https://api.ipify.org 查询
echo ============================================
echo.
echo 前端配置:
echo   API_BASE = 上面的地址
echo   fetch 需带请求头: Bypass-Tunnel-Reminder: true
echo   WS_URL   = wss:// 加上上面的域名部分
echo.
echo 检查端口:
echo   5000=Fay后端  10002/10003=WebSocket  10197=ASR  8899=合并代理
echo.
pause
