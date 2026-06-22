@echo off
title SkullTrade Dashboard
echo.
echo  =============================================
echo    SkullTrade Dashboard — Starting...
echo  =============================================
echo.

cd /d "%~dp0"

REM Activate virtual environment if it exists
if exist "venv\Scripts\activate.bat" (
    echo [*] Activating virtual environment...
    call venv\Scripts\activate.bat
) else if exist ".venv\Scripts\activate.bat" (
    echo [*] Activating virtual environment...
    call .venv\Scripts\activate.bat
) else (
    echo [*] No venv found — using system Python
)

echo [*] Starting Flask server...
echo [*] Dashboard: http://localhost:5000
echo.
python app.py

pause
