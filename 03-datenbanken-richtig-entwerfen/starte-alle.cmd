@echo off
rem Alle Pruefprogramme nacheinander; Protokolle nach protokolle\.
rem Aufruf: starte-alle.cmd           alle Programme
rem         starte-alle.cmd 1 7 13    nur die genannten Nummern
rem Vorher setzen: set PGBIN=Ordner-mit-initdb.exe  (PostgreSQL 19)
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 goto keinnode
node -e "process.exit(process.versions.node.split('.')[0]==='24'?0:1)"
if errorlevel 1 echo Hinweis: Geprueft ist nur Node.js 24.
if defined PGLITE_DIR goto pgliteda
if exist vendor\pglite\index.js goto pgliteda
if exist node_modules\@electric-sql\pglite\dist\index.js set "PGLITE_DIR=%~dp0node_modules\@electric-sql\pglite\dist"
:pgliteda
if not defined PGBIN echo Hinweis: PGBIN ist nicht gesetzt. Server-Pruefungen werden uebersprungen oder
if not defined PGBIN echo benutzen die Programme unter C:\Program Files\PostgreSQL\19, siehe INSTALLATION.md.
node pruefprogramme\alle-pruefungen.mjs --protokolle protokolle %*
exit /b %ERRORLEVEL%
:keinnode
echo Node.js wurde nicht gefunden. Bitte Node.js 24 installieren, siehe INSTALLATION.md.
exit /b 1
