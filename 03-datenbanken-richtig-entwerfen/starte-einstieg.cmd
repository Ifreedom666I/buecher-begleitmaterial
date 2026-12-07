@echo off
rem Einstiegslabor (Abschnitt 1.6 des Buchs): leere PostgreSQL-Datenbank im Programm. Ende mit \q
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 goto keinnode
if defined PGLITE_DIR goto pgliteda
if exist vendor\pglite\index.js goto pgliteda
if exist node_modules\@electric-sql\pglite\dist\index.js set "PGLITE_DIR=%~dp0node_modules\@electric-sql\pglite\dist"
:pgliteda
node pruefprogramme\einstieg.mjs
exit /b %ERRORLEVEL%
:keinnode
echo Node.js wurde nicht gefunden. Bitte Node.js 24 installieren, siehe INSTALLATION.md.
exit /b 1
