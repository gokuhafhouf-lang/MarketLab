@echo off
setlocal
cd /d "%~dp0"

set "PORT=8765"
set "URL=http://127.0.0.1:%PORT%/"

title MarketLab Server (%URL%)

powershell -NoProfile -Command "try { $c = New-Object Net.Sockets.TcpClient('127.0.0.1', %PORT%); $c.Close(); exit 0 } catch { exit 1 }" >nul 2>&1
if %errorlevel%==0 (
  powershell -NoProfile -Command "try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 '%URL%'; if ($r.Content -match 'MarketLab') { exit 0 } else { exit 2 } } catch { exit 1 }" >nul 2>&1
  if errorlevel 2 (
    echo Port %PORT% is already in use by another application.
    echo Please close that application or change PORT in start-marketlab.bat.
    echo.
    pause
    exit /b 1
  )
  echo MarketLab is already running at %URL%
  start "" "%URL%"
  echo.
  pause
  exit /b 0
)

set "PY_CMD="
where python >nul 2>&1
if %errorlevel%==0 (
  set "PY_CMD=python"
) else (
  where py >nul 2>&1
  if %errorlevel%==0 (
    set "PY_CMD=py -3"
  )
)

if "%PY_CMD%"=="" (
  echo Python was not found on this computer.
  echo Please install Python 3 from https://www.python.org/downloads/ and try again.
  echo.
  pause
  exit /b 1
)

echo Starting MarketLab at %URL%
echo Serving folder: %CD%
echo Close this window or press Ctrl+C to stop the server.
echo.

start "" /b powershell -NoProfile -Command "for ($i = 0; $i -lt 20; $i++) { try { $c = New-Object Net.Sockets.TcpClient('127.0.0.1', %PORT%); $c.Close(); Start-Process '%URL%'; exit 0 } catch { Start-Sleep -Milliseconds 250 } }"
%PY_CMD% -m http.server %PORT% --bind 127.0.0.1

echo.
echo MarketLab server stopped.
pause
