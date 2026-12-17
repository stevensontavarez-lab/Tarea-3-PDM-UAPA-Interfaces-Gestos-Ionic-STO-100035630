@echo off
setlocal
cd /d "%~dp0"

powershell -NoProfile -Command "try { $null = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:5173/' -TimeoutSec 1; exit 0 } catch { exit 1 }"
if errorlevel 1 (
  start "CarNest Vite" cmd /k "cd /d ""%~dp0"" && npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort"
  for /L %%i in (1,1,30) do (
    powershell -NoProfile -Command "try { $null = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:5173/' -TimeoutSec 1; exit 0 } catch { exit 1 }"
    if not errorlevel 1 goto open_chrome
    timeout /t 1 /nobreak >nul
  )
  echo CarNest no pudo iniciar. Comprueba Node.js y las dependencias con npm.cmd install.
  pause
  exit /b 1
)

:open_chrome
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" (
  start "" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" "http://127.0.0.1:5173/?screen=location"
) else if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" (
  start "" "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" "http://127.0.0.1:5173/?screen=location"
) else (
  echo No se encontro Google Chrome. Abre http://127.0.0.1:5173/?screen=location en tu navegador.
  start "" "http://127.0.0.1:5173/?screen=location"
)
