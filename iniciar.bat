@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Palpites da Live - Bot

where node >nul 2>nul
if errorlevel 1 (
  echo [ERRO] O Node.js nao esta instalado ou nao esta no PATH.
  echo Baixe a versao LTS em https://nodejs.org e rode este arquivo de novo.
  goto fim
)

if not exist ".env" (
  echo [ERRO] Arquivo .env nao encontrado.
  echo Copie o .env.example para .env e preencha DISCORD_TOKEN e CLIENT_ID.
  goto fim
)

if not exist "node_modules" (
  echo Instalando dependencias, so na primeira vez...
  call npm install
  if errorlevel 1 (
    echo [ERRO] Falha ao instalar as dependencias.
    goto fim
  )
)

echo Iniciando o bot. Feche esta janela para desligar.
call npm start

:fim
echo.
pause
