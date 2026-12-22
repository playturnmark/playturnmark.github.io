@echo off
title Turnmark (close this window to stop)
cd /d "%~dp0"
start "" /b cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:8080"
py -m http.server 8080 --bind 127.0.0.1 -d site || python -m http.server 8080 --bind 127.0.0.1 -d site
pause
