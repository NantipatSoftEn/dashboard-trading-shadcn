@echo off
REM Pull only gold candles from the price-source account (no trade history, no calendar).
REM Extra args pass through, e.g. run_candles.bat --candles-full
cd /d "%~dp0"
call run_sync.bat --candles-only %*
if "%~1"=="" pause
