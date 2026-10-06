@echo off
setlocal EnableExtensions
rem HIS preview app: build an APK on this PC and install it on an Android phone via USB.
rem No Expo account, no dev server. The app runs on its own after install.
rem Usage: install_preview.bat           local build (needs Android Studio) + install
rem        install_preview.bat install   install the last built APK only
rem        install_preview.bat clean     regenerate the android folder, then build + install
rem        install_preview.bat eas       build on Expo cloud instead (needs Expo account, no Android Studio)
cd /d "%~dp0"
title HIS preview install
set "APK=%CD%\dist\his-preview.apk"
set "MODEL=%CD%\audition\models\gemma-4-E4B-it-Q4_K_M.gguf"
set "VISION=%CD%\audition\models\mmproj-gemma-4-E4B-it-Q8_0.gguf"
set "EAS=npx --yes eas-cli@latest"
if /i "%~1"=="install" goto :find_adb
if /i "%~1"=="eas" goto :eas

echo.
echo [1/5] Checking tools
where node >nul 2>nul || goto :no_node
where npm >nul 2>nul || goto :no_node
rem "where python" also finds the Microsoft Store stub (WindowsApps), which is not a real Python - run it instead
python -c "import sys" >nul 2>nul || goto :no_python
rem llama.rn builds C++ from source and runs Python scripts; force UTF-8 (Korean Windows cp949 breaks them)
set "PYTHONUTF8=1"
set "PYTHONIOENCODING=utf-8"
if not defined ANDROID_HOME if exist "%LOCALAPPDATA%\Android\Sdk" set "ANDROID_HOME=%LOCALAPPDATA%\Android\Sdk"
if not defined ANDROID_HOME goto :no_sdk
if not defined JAVA_HOME if exist "%ProgramFiles%\Android\Android Studio\jbr\bin\java.exe" set "JAVA_HOME=%ProgramFiles%\Android\Android Studio\jbr"
if defined JAVA_HOME set "PATH=%JAVA_HOME%\bin;%PATH%"
where java >nul 2>nul || goto :no_java
set "PATH=%ANDROID_HOME%\platform-tools;%PATH%"
echo       Android SDK: %ANDROID_HOME%

echo [2/5] Installing packages (builds this folder as-is, no git pull)
call npm install --no-fund --no-audit
if errorlevel 1 goto :fail

echo [3/5] Generating Android project
set "CI=1"
rem Regenerate android\ only when native config changed (app.json, package.json, plugins, assets).
rem prebuild --clean wipes the app's C++ (new arch) and Gradle outputs, so running it every time recompiles everything.
set "HASH="
for /f "usebackq delims=" %%h in (`powershell -NoProfile -Command "(@('app.json','package.json') + @(Get-ChildItem plugins,assets -File | ForEach-Object FullName) | ForEach-Object { (Get-FileHash $_ -Algorithm MD5).Hash }) -join ''"`) do set "HASH=%%h"
set "OLD="
if exist "android\.prebuild-hash" set /p OLD=<"android\.prebuild-hash"
if /i "%~1"=="clean" set "OLD="
if defined HASH if "%OLD%"=="%HASH%" goto :prebuilt
call npx --yes expo prebuild -p android --no-install --clean
if errorlevel 1 goto :fail
if defined HASH >"android\.prebuild-hash" echo %HASH%
goto :build
:prebuilt
echo       Native config unchanged - reusing android folder. Force regenerate: install_preview.bat clean
:build

echo [4/5] Building APK. First build compiles llama.cpp and can take 20-40 minutes.
rem Variants: base + armv8 fallback + dotprod + dotprod/i8mm (CPU) + dotprod/i8mm/OpenCL (Adreno GPU; Hexagon part needs the Qualcomm SDK, skipped if absent)
rem --build-cache: Java/Kotlin/dex outputs are restored from ~/.gradle after the android folder is regenerated
pushd android
call gradlew.bat assembleRelease --build-cache "-PrnllamaVariants=rnllama,rnllama_v8,rnllama_v8_2_dotprod,rnllama_v8_2_dotprod_i8mm,rnllama_v8_2_dotprod_i8mm_hexagon_opencl"
set "RC=%ERRORLEVEL%"
popd
if not "%RC%"=="0" goto :fail
if not exist dist mkdir dist
copy /y "android\app\build\outputs\apk\release\app-release.apk" "%APK%" >nul
if errorlevel 1 goto :fail
echo       Saved: %APK%
goto :find_adb

:eas
echo.
echo Building on Expo cloud. Log in with your Expo account if asked.
call npm install --no-fund --no-audit
if errorlevel 1 goto :fail
call %EAS% whoami >nul 2>nul
if not errorlevel 1 goto :eas_logged_in
call %EAS% login
if errorlevel 1 goto :fail
:eas_logged_in
findstr /c:"projectId" app.json >nul 2>nul
if not errorlevel 1 goto :eas_build
call %EAS% init
if errorlevel 1 goto :fail
:eas_build
echo If asked to generate a new Android keystore, answer Y.
call %EAS% build -p android --profile preview
if errorlevel 1 goto :fail
if not exist dist mkdir dist
call %EAS% build:list -p android -e preview --status finished --limit 1 --json --non-interactive > dist\build.json
if errorlevel 1 goto :fail
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue'; $b = @(Get-Content -Raw 'dist\build.json' | ConvertFrom-Json)[0]; $u = $b.artifacts.buildUrl; if (-not $u) { Write-Host 'No finished preview build found.'; exit 2 }; Invoke-WebRequest -Uri $u -OutFile 'dist\his-preview.apk'"
if errorlevel 1 goto :fail
echo       Saved: %APK%

:find_adb
echo [5/5] Installing on phone
if not exist "%APK%" goto :no_apk
set "ADB="
where adb >nul 2>nul && set "ADB=adb"
if not defined ADB if exist "%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe" set "ADB=%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe"
if not defined ADB goto :manual

:install
"%ADB%" start-server >nul 2>nul
"%ADB%" get-state >nul 2>nul
if errorlevel 1 goto :no_device
"%ADB%" install -r "%APK%"
if errorlevel 1 goto :install_failed
echo       Installed.
if not exist "%MODEL%" goto :vision
"%ADB%" shell ls /sdcard/Download/gemma-4-E4B-it-Q4_K_M.gguf >nul 2>nul
if not errorlevel 1 goto :vision
choice /c YN /m "Copy the 4.6GB model file to the phone Download folder now"
if errorlevel 2 goto :vision
"%ADB%" push "%MODEL%" /sdcard/Download/
if errorlevel 1 goto :fail
:vision
rem Optional photo-understanding file (mmproj): Settings - AI model - Photo understanding - import
if not exist "%VISION%" goto :done
"%ADB%" shell ls /sdcard/Download/mmproj-gemma-4-E4B-it-Q8_0.gguf >nul 2>nul
if not errorlevel 1 goto :done
choice /c YN /m "Copy the 534MB photo-understanding file to the phone Download folder now"
if errorlevel 2 goto :done
"%ADB%" push "%VISION%" /sdcard/Download/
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
echo Install failed. If it says UPDATE_INCOMPATIBLE, an app with a different signature is installed
echo (for example an earlier Expo cloud build). Uninstall HIS on the phone first.
echo Note: this also deletes the model inside the app.
echo Samsung: if Auto Blocker is on, USB install is blocked. Turn it off while testing.
goto :fail

:manual
echo.
echo adb not available or skipped. Copy this file to the phone and open it:
echo   %APK%
echo   Allow "install unknown apps" when asked. Samsung: turn off Auto Blocker first.
goto :done

:no_apk
echo No APK found at %APK%. Run install_preview.bat without arguments first.
goto :fail

:no_python
echo Python 3 is not installed. llama.rn needs it to build. Install from https://www.python.org/downloads/
echo Check "Add python.exe to PATH" during setup, then run again.
goto :fail

:no_node
echo Node.js is not installed. Install the LTS version from https://nodejs.org and run again.
goto :fail

:no_sdk
echo.
echo Android SDK not found. Choose one:
echo   1. Install Android Studio from https://developer.android.com/studio
echo      Open it once and finish the setup wizard so the SDK is installed, then run this again.
echo   2. Or build on Expo cloud without Android Studio: install_preview.bat eas
goto :fail

:no_java
echo.
echo Java not found. Install Android Studio - it includes Java - and run this again,
echo or set JAVA_HOME to a JDK 17 folder.
goto :fail

:fail
echo.
echo FAILED. See the messages above.
pause
exit /b 1

:done
echo.
echo Done. Open HIS on the phone - Settings - AI model - Import from device file.
echo Photo understanding: Settings - AI model - Photo understanding - Import, pick mmproj-gemma-4-E4B-it-Q8_0.gguf
pause
exit /b 0
