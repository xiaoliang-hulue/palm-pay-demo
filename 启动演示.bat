@echo off
rem One-click launcher for the palm-vein payment demo.
rem Keep this file pure ASCII: cmd.exe parses .bat with the system ANSI
rem code page, and any non-ASCII byte (e.g. a Chinese path) would be
rem split into bogus commands. All Chinese output lives in launcher.py.

cd /d "%~dp0"

where python >nul 2>nul
if errorlevel 1 goto trypy

python launcher.py
goto end

:trypy
where py >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Python 3 not found in PATH.
    echo         Install Python 3.7+ and add it to PATH.
    pause
    exit /b 1
)
py -3 launcher.py

:end
if errorlevel 1 pause
