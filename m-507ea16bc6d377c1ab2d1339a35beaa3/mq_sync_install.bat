@echo off
setlocal
title MenthorQ levels voor MT5
set "BASE=https://hefbundie.github.io/bots-d049b409e7/m-507ea16bc6d377c1ab2d1339a35beaa3"
set "APP=%LOCALAPPDATA%\MenthorQ"
set "PS1=%APP%\mq_sync.ps1"
set "POWERSHELL=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"

echo.
echo MenthorQ-levels voor je eigen MT5
echo.

if not exist "%APP%" mkdir "%APP%"

if exist "%~dp0mq_sync.ps1" (
  copy /Y "%~dp0mq_sync.ps1" "%PS1%" >nul
) else (
  echo Bestand downloaden van de beveiligde map...
  "%POWERSHELL%" -NoProfile -ExecutionPolicy Bypass -Command ^
    "[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; Invoke-WebRequest -UseBasicParsing -Uri '%BASE%/mq_sync.ps1' -OutFile '%PS1%'"
  if errorlevel 1 (
    echo Downloaden is niet gelukt. Controleer je internetverbinding en probeer het opnieuw.
    pause
    exit /b 1
  )
)

"%POWERSHELL%" -NoProfile -ExecutionPolicy Bypass -File "%PS1%" -Install
set "RC=%ERRORLEVEL%"
echo.
if not "%RC%"=="0" (
  echo Er ging iets mis. Kijk in het logbestand: %APP%\mq_sync.log
  pause
  exit /b %RC%
)

echo Klaar. De levels staan in je MT5-map MQL5\Files en worden elke 5 minuten ververst.
echo In MT5, bij de MenthorQ-indicator, zet je File Name op:
echo   XAUUSD  -  MQ_XAUUSD.txt
echo   USTEC   -  MQ_USTEC.txt
echo   BTCUSD  -  MQ_BTC.txt
echo.
echo Je kunt dit venster sluiten.
pause
endlocal
