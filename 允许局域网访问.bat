@echo off
chcp 65001 >nul
cd /d "%~dp0"
REM 双击运行：让同事能通过局域网打开工作台，弹窗问要不要允许更改时点「是」
node scripts\lan.mjs
pause
