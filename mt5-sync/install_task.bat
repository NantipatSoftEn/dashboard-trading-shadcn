@echo off
REM Run mt5-sync every 15 minutes while you are logged in to Windows (replaces an older "MT5 Sync" task).
schtasks /create /tn "MT5 Sync" /sc minute /mo 15 /tr "\"%~dp0run_sync.bat\"" /f
if errorlevel 1 (
  echo Could not create the task.
) else (
  echo Task "MT5 Sync" now runs every 15 minutes.
)
pause
