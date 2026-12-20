@echo off
setlocal
cd /d "%USERPROFILE%" || exit /b 1
set "PY=%LocalAppData%\Programs\Python\Python312\python.exe"
if exist "%PY%" goto direct
py -3.12 -V >nul 2>&1 && goto launcher
echo Installing Python 3.12 for this user. Review any Windows prompts.
winget install --exact --id Python.Python.3.12 --source winget --scope user
if exist "%PY%" goto direct
py -3.12 -V >nul 2>&1 && goto launcher
echo Install Python 3.12 with the Python launcher from python.org and reopen Brain.cmd.
goto finish
:launcher
py -3.12 -I "%~dp0brain.py" %*
goto finish
:direct
"%PY%" -I "%~dp0brain.py" %*
:finish
pause
