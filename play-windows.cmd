@echo off
chcp 65001 >nul
rem Operation Ash launcher: a double click. Needs Node.js (https://nodejs.org). The game's packages (three.js) are
rem installed here once, only when you answer Y; with N nothing is installed and dist\game.html is offered.
rem This file is plain ASCII on purpose: cmd.exe misreads a batch file that has non-ASCII bytes and Unix line ends
rem (git writes this file with them), so the Russian lines are \u escapes that node prints.
rem No variable is expanded inside a block below: a folder name with a bracket in it would close the block.
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo Node.js not found. Install Node.js LTS from https://nodejs.org and run this file again.
  pause
  exit /b 1
)
echo.
node -e "process.stdout.write('\u041f\u0430\u043f\u043a\u0430 \u0438\u0433\u0440\u044b / Game folder: ')"
echo "%CD%"
echo.
if not exist "node_modules\three" (
  node -e "console.log('\u041f\u0430\u043a\u0435\u0442\u044b \u0438\u0433\u0440\u044b \u043d\u0435 \u0443\u0441\u0442\u0430\u043d\u043e\u0432\u043b\u0435\u043d\u044b: \u043d\u0435\u0442 \u043f\u0430\u043f\u043a\u0438 node_modules\\three.')"
  node -e "process.stdout.write('\u041f\u043e\u0441\u0442\u0430\u0432\u0438\u0442\u044c \u043f\u0430\u043a\u0435\u0442\u044b \u0441\u0435\u0439\u0447\u0430\u0441? (Y/N) ')"
  set "ASH_ANSWER_Y="
  choice /c YN /n
  rem Only the answer Y, which is choice code exactly 1, installs. N is 2, Ctrl+C is 0, an error or no answer to read is 255: all of them refuse.
  if errorlevel 1 if not errorlevel 2 set "ASH_ANSWER_Y=1"
  if not defined ASH_ANSWER_Y (
    echo.
    node -e "console.log('\u041d\u0438\u0447\u0435\u0433\u043e \u043d\u0435 \u043f\u043e\u0441\u0442\u0430\u0432\u043b\u0435\u043d\u043e. \u0418\u0433\u0440\u0443 \u043c\u043e\u0436\u043d\u043e \u043e\u0442\u043a\u0440\u044b\u0442\u044c \u0438 \u0431\u0435\u0437 \u043f\u0430\u043a\u0435\u0442\u043e\u0432: \u0434\u0432\u043e\u0439\u043d\u043e\u0439 \u0449\u0435\u043b\u0447\u043e\u043a \u043f\u043e dist\\game.html \u0432 \u043f\u0430\u043f\u043a\u0435 \u0438\u0433\u0440\u044b.')"
    node -e "console.log('\u041b\u0430\u0443\u043d\u0447\u0435\u0440 \u0441 \u0432\u044b\u0431\u043e\u0440\u043e\u043c \u0432\u0438\u0434\u0435\u043e\u043a\u0430\u0440\u0442\u044b \u0440\u0430\u0431\u043e\u0442\u0430\u0435\u0442 \u0442\u043e\u043b\u044c\u043a\u043e \u043f\u043e\u0441\u043b\u0435 \u0443\u0441\u0442\u0430\u043d\u043e\u0432\u043a\u0438 \u043f\u0430\u043a\u0435\u0442\u043e\u0432.')"
    echo Nothing was installed. The game opens without packages too: double click dist\game.html in the game folder.
    pause
    exit /b 1
  )
  echo.
  rem choice leaves ERRORLEVEL 1 after Y, and an npm that does not set it on success would look failed
  ver >nul
  call npm install --omit=dev
  if errorlevel 1 (
    echo.
    node -e "console.log('\u041d\u0435 \u0443\u0434\u0430\u043b\u043e\u0441\u044c \u043f\u043e\u0441\u0442\u0430\u0432\u0438\u0442\u044c \u043f\u0430\u043a\u0435\u0442\u044b. \u041e\u0442\u043a\u0440\u043e\u0439\u0442\u0435 PowerShell \u0432 \u043f\u0430\u043f\u043a\u0435 \u0438\u0433\u0440\u044b \u0438 \u0432\u044b\u043f\u043e\u043b\u043d\u0438\u0442\u0435: npm install')"
    echo Could not install the packages. Open PowerShell in the game folder and run: npm install
    pause
    exit /b 1
  )
)
node tools\play.mjs
if errorlevel 1 pause
