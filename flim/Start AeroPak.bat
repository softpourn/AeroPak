@echo off
rem AeroPak: starts No Man's Sky with the AeroPak flight mod. Keep this window open while you play.
title AeroPak launcher
cd /d "%~dp0app"
py -3.13 -u start_flight.py
echo.
echo AeroPak has stopped. You can close this window.
pause
