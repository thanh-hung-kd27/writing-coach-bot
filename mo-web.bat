@echo off
cd /d "%~dp0"
where node >nul 2>nul
if %errorlevel% neq 0 (
  echo Khong tim thay Node.js. Vui long cai dat Node.js ^>= 20 roi thu lai.
  pause
  exit /b 1
)
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":3050 " ^| findstr "LISTENING"') do (
  taskkill /PID %%a /F >nul 2>nul
)
timeout /t 1 /nobreak >nul
start "IELTS Writing Examiner Server" node server.js --open
