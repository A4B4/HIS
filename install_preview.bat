@echo off
setlocal EnableExtensions
rem HIS preview APK: build on EAS, download, install on Android phone via USB.
rem Usage: install_preview.bat          build + download + install
rem        install_preview.bat skip     skip build, install latest finished preview build
cd /d "%~dp0"
title HIS preview install
set "APK=%CD%\dist\his-preview.apk"
set "MODEL=%CD%\audition\models\gemma-4-E4B-it-Q4_K_M.gguf"
set "EAS=npx --yes eas-cli@latest"

echo.
echo [1/6] Checking tools
where node >nul 2>nul || goto :no_node
where npm >nul 2>nul || goto :no_node

echo [2/6] Installing packages
call npm install --no-fund --no-audit
if errorlevel 1 goto :fail

echo [3/6] Checking Expo account
call %EAS% whoami >nul 2>nul
if not errorlevel 1 goto :logged_in
echo Please log in to your Expo account. Free account is enough.
call %EAS% login
if errorlevel 1 goto :fail
:logged_in
findstr /c:"projectId" app.json >nul 2>nul
if not errorlevel 1 goto :initialized
echo Linking this folder to an EAS project - first time only
call %EAS% init
if errorlevel 1 goto :fail
:initialized

if /i "%~1"=="skip" goto :download
echo [4/6] Building preview APK on EAS cloud. This can take 10 to 40 minutes.
echo       If asked to generate a new Android keystore, answer Y.
call %EAS% build -p android --profile preview
if errorlevel 1 goto :fail

:download
echo [5/6] Downloading latest preview APK
if not exist dist mkdir dist
call %EAS% build:list -p android -e preview --status finished --limit 1 --json --non-interactive > dist\build.json
if errorlevel 1 goto :fail
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue'; $b = @(Get-Content -Raw 'dist\build.json' | ConvertFrom-Json)[0]; $u = $b.artifacts.buildUrl; if (-not $u) { Write-Host 'No finished preview build found.'; exit 2 }; Set-Content -Path 'dist\apk_url.txt' -Value $u; Invoke-WebRequest -Uri $u -OutFile 'dist\his-preview.apk'"
if errorlevel 1 goto :fail
echo       Saved: %APK%

:install
echo [6/6] Installing on phone
set "ADB="
where adb >nul 2>nul && set "ADB=adb"
if not defined ADB if exist "%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe" set "ADB=%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe"
if not defined ADB goto :manual
"%ADB%" start-server >nul 2>nul
"%ADB%" get-state >nul 2>nul
if errorlevel 1 goto :no_device
"%ADB%" install -r "%APK%"
if errorlevel 1 goto :install_failed
echo       Installed.

if not exist "%MODEL%" goto :done
"%ADB%" shell ls /sdcard/Download/gemma-4-E4B-it-Q4_K_M.gguf >nul 2>nul
if not errorlevel 1 goto :done
choice /c YN /m "Copy the 4.6GB model file to the phone Download folder now"
if errorlevel 2 goto :done
"%ADB%" push "%MODEL%" /sdcard/Download/
if errorlevel 1 goto :fail
goto :done

:no_device
echo.
echo No phone found. On the phone: Settings - About phone - tap Build number 7 times,
echo then Developer options - turn on USB debugging. Connect USB and allow this PC.
echo Samsung: Auto Blocker blocks USB commands. Turn it off while testing:
echo Settings - Security and privacy - Auto Blocker.
choice /c RS /m "R = retry, S = skip and install manually"
if errorlevel 2 goto :manual
goto :install

:install_failed
echo.
echo Install failed. If it says UPDATE_INCOMPATIBLE, an app with a different signature is installed.
echo Uninstall HIS on the phone first. Note: this also deletes the model inside the app.
echo Samsung: if Auto Blocker is on, USB install and APK install are blocked. Turn it off while testing.
goto :fail

:manual
echo.
echo adb not available or skipped. Install manually:
echo   1. Copy %APK% to the phone and open it, or
echo   2. Open this link on the phone:
if exist dist\apk_url.txt type dist\apk_url.txt
echo   Allow "install unknown apps" when asked. Samsung: turn off Auto Blocker first.
goto :done

:no_node
echo Node.js is not installed. Install the LTS version from https://nodejs.org and run again.
goto :fail

:fail
echo.
echo FAILED. See the messages above.
pause
exit /b 1

:done
echo.
echo Done. Open HIS on the phone - Settings - AI model - Import from device file.
pause
exit /b 0
