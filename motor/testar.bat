@echo off
title Nexus - teste do e-mail selecionado
echo Selecione um e-mail no Outlook antes de rodar este teste.
powershell.exe -NoProfile -ExecutionPolicy Bypass -STA -File "%~dp0nexus.ps1" -TestarSelecionado
pause
