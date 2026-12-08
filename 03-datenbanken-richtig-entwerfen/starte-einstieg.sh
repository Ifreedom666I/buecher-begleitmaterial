#!/bin/sh
# Einstiegslabor (Abschnitt 1.6 des Buchs): leere PostgreSQL-Datenbank im Programm. Ende mit \q
# Dieses Startskript ist unter Linux und macOS noch NICHT ERPROBT.
cd "$(dirname "$0")" || exit 1
command -v node >/dev/null 2>&1 || { echo "Node.js wurde nicht gefunden; siehe INSTALLATION.md." >&2; exit 1; }
if [ -z "$PGLITE_DIR" ] && [ ! -f vendor/pglite/index.js ] && [ -f node_modules/@electric-sql/pglite/dist/index.js ]; then
  PGLITE_DIR="$(pwd)/node_modules/@electric-sql/pglite/dist"
  export PGLITE_DIR
fi
exec node pruefprogramme/einstieg.mjs
