@echo off
cd /d "%~dp0"
where git >nul 2>nul || (echo Git topilmadi: git-scm.com & pause & exit /b 1)
where gh >nul 2>nul || (echo GitHub CLI topilmadi: cli.github.com & pause & exit /b 1)
gh auth status >nul 2>nul || gh auth login --web
gh auth setup-git
if not exist .git git init -b main
git add .
git commit -m "DarkChat"
gh repo create darkchat --private --source=. --push
if errorlevel 1 (echo Yuklanmadi. Yuqoridagi xatoni screenshot qiling.) else (echo Tayyor!)
pause
