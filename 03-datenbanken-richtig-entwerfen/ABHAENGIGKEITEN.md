# Abhängigkeiten, festgeschrieben

Keine davon liegt dem Paket bei.

| Programm | Fassung | wozu | Lizenz | Bezug |
|---|---|---|---|---|
| Node.js | 24, geprüft mit 24.15.0 | alle Programme; `node:sqlite` bringt SQLite 3.51.3 mit | MIT und Lizenzen der Bestandteile | <https://nodejs.org> |
| PGlite (`@electric-sql/pglite`) | genau 0.6.1 (meldet PostgreSQL 19.0) | PostgreSQL im Programm, ohne Server | doppelt lizenziert: Apache License 2.0 oder PostgreSQL License, nach Wahl des Nutzers (README des Pakets) | npm, <https://www.npmjs.com/package/@electric-sql/pglite> |
| PostgreSQL (Programme `initdb`, `pg_ctl`, `psql`, `pg_dump` u. a.) | 19, geprüft mit 19.0 | Prüfungen, die einen echten Server brauchen | PostgreSQL License | <https://www.postgresql.org/download/> |
| OpenSSL (`openssl`) | geprüft laut Kompatibilitätsmatrix mit 3.5.6 | Zertifikate für die TLS-Prüfungen in Kapitel 11 | Apache License 2.0 (ab OpenSSL 3.0) | Betriebssystem oder Git für Windows |

PGlite 0.6.1 hat laut seiner `package.json` keine weiteren Abhängigkeiten.

## PGlite festnageln

- Archiv: `electric-sql-pglite-0.6.1.tgz` (so nennt es `npm pack`), 9 525 024 Byte
- SHA-256: `6eaf3e270abaa8619721afce0d75bc4530fc7ee4120c541cc84584be61923777`
- npm-Integrität: in `package-lock.json` (SHA-512)

Prüfen unter Windows (PowerShell): `Get-FileHash electric-sql-pglite-0.6.1.tgz`;
unter Linux: `sha256sum electric-sql-pglite-0.6.1.tgz`; unter macOS: `shasum -a 256 electric-sql-pglite-0.6.1.tgz`.

Der Archivwert wurde an dem Archiv berechnet, das am 5.12.2026 aus der npm-Registry geladen wurde.

## Zwei Wege zu PGlite

1. wie im Buch (Abschnitt 1.6): `npm pack`, entpacken, `package/dist` nach `vendor/pglite` kopieren;
2. `npm ci` im Hauptordner: installiert die Fassung aus `package-lock.json` nach `node_modules/`. Die
   Startskripte finden sie dort. Wer ein Programm direkt mit `node` startet, setzt dafür `PGLITE_DIR`
   auf `node_modules/@electric-sql/pglite/dist`.
