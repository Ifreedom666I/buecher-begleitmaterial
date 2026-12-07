#!/bin/sh
# Alle Prüfprogramme nacheinander; Protokolle nach protokolle/.
# NICHT ERPROBT unter Linux und macOS (dort ist kein einziger Lauf ausgeführt worden).
# Aufruf: sh starte-alle.sh [nummer ...]
# Vorher setzen: export PGBIN=<Ordner mit initdb, PostgreSQL 19>
cd "$(dirname "$0")" || exit 1
command -v node >/dev/null 2>&1 || { echo "Node.js wurde nicht gefunden; siehe INSTALLATION.md." >&2; exit 1; }
node -e "process.exit(process.versions.node.split('.')[0]==='24'?0:1)" || echo "Hinweis: Geprüft ist nur Node.js 24."
if [ -z "$PGLITE_DIR" ] && [ ! -f vendor/pglite/index.js ] && [ -f node_modules/@electric-sql/pglite/dist/index.js ]; then
  PGLITE_DIR="$(pwd)/node_modules/@electric-sql/pglite/dist"
  export PGLITE_DIR
fi
[ -n "$PGBIN" ] || echo "Hinweis: PGBIN ist nicht gesetzt; die Server-Prüfungen werden übersprungen."
exec node pruefprogramme/alle-pruefungen.mjs --protokolle protokolle "$@"
