@echo off
title Nexus
powershell.exe -NoProfile -ExecutionPolicy Bypass -STA -File "%~dp0nexus.ps1"
pause
