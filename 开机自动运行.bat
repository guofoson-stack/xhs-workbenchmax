@echo off
chcp 65001 >nul
cd /d "%~dp0"
REM 双击运行：以后开机工作台自己在后台运行，没有黑色窗口。再双击一次可以关掉
where node >nul 2>nul
if errorlevel 1 (
  echo 没有检测到 Node.js，请先双击「启动工作台.bat」，按提示安装。
  pause
  exit /b 1
)
node scripts\auto.mjs
pause
