@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist node_modules (
  echo Первый запуск: устанавливаю нужные файлы, подожди немного...
  call npm install
)
start "" /b npx electron .
