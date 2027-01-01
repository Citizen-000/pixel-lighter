@echo off
cd /d "%~dp0"
if exist "bin\PixelLighter.exe" (
    start "" "bin\PixelLighter.exe" %*
) else if exist "bin\lighter.exe" (
    start "" "bin\lighter.exe" ui %*
) else (
    echo Pixel Lighter binaries not built yet. Run build.ps1 first, or run serve.py for the browser editor.
    pause
)
