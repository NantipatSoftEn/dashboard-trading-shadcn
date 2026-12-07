@echo off
REM Run the MT5 -> Supabase sync. Used by Windows Task Scheduler too.
cd /d "%~dp0"
set PYTHONIOENCODING=utf-8
if exist ".venv\Scripts\python.exe" (
  ".venv\Scripts\python.exe" sync_mt5.py %*
) else (
  python sync_mt5.py %*
)
