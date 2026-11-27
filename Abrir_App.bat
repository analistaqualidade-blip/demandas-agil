@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Iniciando Controle de Demandas - Padrao IEP...
echo Acesse http://localhost:8080 no seu navegador.
echo Para encerrar o servidor depois, feche esta janela.
echo.

start "" "http://localhost:8080"

where py >nul 2>nul
if %errorlevel%==0 (
    py -m http.server 8080 --directory public
    goto :eof
)

where python >nul 2>nul
if %errorlevel%==0 (
    python -m http.server 8080 --directory public
    goto :eof
)

echo [ERRO] Python nao encontrado no sistema.
pause
