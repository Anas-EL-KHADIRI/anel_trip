@echo off
title ANEL Trips Full-Stack Server
cd /d "%~dp0"
echo ===================================================
echo   Starting ANEL Trips Full-Stack Server
echo   Web App:   http://localhost:8000
echo   Admin UI:  http://localhost:8000/admin.html
echo   API Docs:  http://localhost:8000/docs
echo ===================================================
echo.
start "" "http://localhost:8000"
py -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --reload
pause
