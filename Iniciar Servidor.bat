@echo off
title Venda Flow — Servidor Profissional
color 0E
echo.
echo  ==================================================
echo    VENDA FLOW — Iniciando Servidor com Banco de Dados
echo  ==================================================
echo.

:: Descobre o IP local automaticamente
for /f "tokens=2 delims=:" %%A in ('ipconfig ^| findstr /R "IPv4"') do (
    set IP=%%A
    goto :found
)
:found
set IP=%IP: =%

echo  [OK] Servidor Node.js pronto.
echo.
echo  COMO ACESSAR:
echo.
echo  1. Neste computador:
echo     http://localhost:8080
echo.
echo  2. Em outros celulares/tablets (Mesmo Wi-Fi):
echo     http://%IP%:8080
echo.
echo  AVISO: Mantenha esta janela aberta enquanto usa o site!
echo  Os dados sao salvos automaticamente em: data/db.json
echo.
echo  ==================================================
echo.

:: Verifica se o Node.js está instalado
node -v >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERRO] Node.js nao encontrado! 
    echo Por favor, instale o Node.js em: https://nodejs.org/
    pause
    exit
)

:: Inicia o servidor Node.js
cd /d "%~dp0"
node server.js
pause
