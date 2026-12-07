# Kompatibilitätsmatrix: Datenbanken richtig entwerfen

Stand 5.12.2026. Geprüft sind Kapitel, Prüfprogramme und `buecherei.sql` aus `manuskript/` in der
Fassung des Commits `a455f20`. Ändern sie sich, ist der Lauf zu wiederholen.

## Kurzfassung (für das Buch)

Geprüft mit PostgreSQL 16.16, 17.12, 18.7 und 19.0; „geprüft auf“ nennt die Versionen, auf denen die
Funktion mit Erfolg ausgeführt wurde.

| Funktion | ab Version | geprüft auf |
|---|---|---|
| `NULLS NOT DISTINCT`, Sicht mit `security_invoker` | 15 | 16, 17, 18, 19 |
| `transaction_timeout` | 17 | 17, 18, 19 |
| `COPY … ON_ERROR ignore` | 17 | 17, 18, 19 |
| `uuidv7()`, `uuidv4()`; Zeit aus einer UUIDv7 lesen | 18 | 18, 19 |
| `casefold()` | 18 | 18, 19 |
| `WITHOUT OVERLAPS`, Fremdschlüssel mit `PERIOD` | 18 | 18, 19 |
| `CHECK … NOT ENFORCED` | 18 | 18, 19 |
| `NOT NULL … NOT VALID` | 18 | 18, 19 |
| berechnete Spalte `VIRTUAL` | 18 | 18, 19 (nur Syntax) |
| SQLSTATE 23001 bei `RESTRICT` (davor 23503) | 18 | 18, 19 |
| `Buffers` in `EXPLAIN ANALYZE` ohne Option | 18 | 18, 19 |
| Skip Scan im B-Baum | 18 | 18, 19 |
| `autovacuum_vacuum_max_threshold` | 18 | 18, 19 |
| `ON CONFLICT DO SELECT` | 19 | 19 |
| `COPY … ON_ERROR set_null` | 19 | 19 |
| `REPACK` | 19 | 19 (nur Syntax) |

## 1. Systeme und Versionen

| System | getestet | Support laut Hersteller | nicht getestet |
|---|---|---|---|
| PostgreSQL 19 | 19.0 | 19.11.2026 bis 19.11.2031 | – |
| PostgreSQL 18 | 18.7 | 25.9.2025 bis 14.11.2030 | andere Nebenversionen |
| PostgreSQL 17 | 17.12 | 26.9.2024 bis 8.11.2029 | andere Nebenversionen |
| PostgreSQL 16 | 16.16 | 14.9.2023 bis 9.11.2028 | andere Nebenversionen; auch 16.14, das das Buch nennt |
| PostgreSQL 15 und älter | – | nicht ermittelt | alles |
| PGlite | 0.6.1 (meldet PostgreSQL 19.0) | nicht ermittelt | andere Fassungen |
| SQLite (`node:sqlite`) | 3.51.3 | geplant bis 2050 | 3.54.1 (16.10.2026) und alle anderen |
| Node.js | 24.15.0 | Zweig 24: LTS seit 28.10.2025, Ende 30.4.2028 | 22 (Ende 30.4.2027), 26 (Ende 30.4.2029) |
| MariaDB, MySQL, SQL Server u. a. | – | nicht ermittelt | alles; im Buch nur aus Dokumentation |

Quellen: <https://www.postgresql.org/support/versioning/> (erstes Datum: erste Veröffentlichung des
Zweigs, zweites: letzte), <https://sqlite.org/lts.html>, <https://sqlite.org/changes.html>,
<https://raw.githubusercontent.com/nodejs/Release/main/schedule.json>. `node:sqlite` gibt es ab
Node.js 22.5.0, ohne Schalter ab 22.13.0 bzw. 23.4.0; in Zweig 24 führt die Dokumentation das Modul
als „release candidate“ (<https://nodejs.org/docs/latest-v24.x/api/sqlite.html>).

Umgebung: Windows 11 (10.0.26300), x64, Intel Core Ultra 7 155H, 63 GiB; OpenSSL 3.5.6 für die
Zertifikate in Kapitel 11. Linux und macOS sind nicht getestet.

Erweiterungen (Vorgabefassung der benutzten Binärpakete):

| Erweiterung | 16 | 17 | 18 | 19 |
|---|---|---|---|---|
| `btree_gist` | 1.7 | 1.7 | 1.8 | 1.9 |
| `pg_trgm` | 1.6 | 1.6 | 1.6 | 1.6 |
| `pgcrypto` | 1.3 | 1.3 | 1.4 | 1.4 |

## 2. Ausgeführter Testumfang

453 Prüfungen: 437 in `kapitel-01.mjs` bis `kapitel-12.mjs`, 16 in `gesamtablauf.mjs` und
`uebertragen.mjs`.

### PostgreSQL 19.0 mit `alle-pruefungen.mjs` (PGlite und `PGBIN` 19)

**453 bestanden, 0 übersprungen, 0 gescheitert**
(`protokolle/19-alle-pruefungen-zusammenfassung.txt`, Ausgaben in `protokolle/19-pglite.txt`).

| Kapitel | 1–3 | 4–6 | 7–8 | 9–10 | 11–12 | Gesamtablauf | Übertragen |
|---|---|---|---|---|---|---|---|
| Prüfungen | 76 | 90 | 105 | 89 | 77 | 8 | 8 |

### Je Version (PGlite-Teile gegen den Server der Version)

| | 16.16 | 17.12 | 18.7 | 19.0 |
|---|---|---|---|---|
| Programme unverändert: bestanden | 290 | 290 | 391 | 453 |
| Programme unverändert: gescheitert (Programm bricht ab) | 5 | 5 | 2 | 0 |
| nach dem Abbruch im unveränderten Lauf nicht ausgeführt | 158 | 158 | 60 | 0 |
| davon im angepassten Lauf unverändert bestanden | 142 | 145 | 60 | 0 |
| davon nur angepasst bestanden (eine Teilaussage fehlt) | 10 | 9 | 0 | 0 |
| davon nicht ausführbar (Funktion fehlt) | 10 | 8 | 2 | 0 |
| davon vom Programm selbst übersprungen (C37) | 1 | 1 | 0 | 0 |
| **bestanden insgesamt** | **442** | **444** | **451** | **453** |
| davon ohne jede Änderung an der Prüfung | 432 | 435 | 451 | 453 |

Liste je Prüfung: `protokolle/pruefungen.md`.

### Gescheiterte Prüfungen im unveränderten Lauf

Jedes Programm bricht bei der ersten gescheiterten Prüfung ab.

| Prüfung | Programm | Version | Meldung |
|---|---|---|---|
| C7 | `kapitel-05.mjs` | 16, 17 | `function uuidv7() does not exist` (42883) |
| E5 | `kapitel-07.mjs` | 16, 17 | `syntax error at or near "ENFORCED"` (42601) |
| G1 | `kapitel-09.mjs` | 16, 17 | `The input did not match the regular expression /Buffers: shared/` |
| H20 | `kapitel-10.mjs` | 16, 17 | `syntax error at or near "NOT"` (42601) |
| K41 | `kapitel-11.mjs` | 16, 17 | `Serverstart fehlgeschlagen, siehe Protokoll` (`log_connections = 'all'`, Probe: 22023) |
| E21 | `kapitel-07.mjs` | 18 | `syntax error at or near "SELECT"` (42601) |
| H46 | `kapitel-10.mjs` | 18 | `COPY ON_ERROR "set_null" not recognized` (22023) |

Unter 16 und 17 scheitern danach noch weitere Prüfungen an fehlenden Funktionen; sie sind in der
angepassten Kopie ausgelassen oder angepasst (die beiden folgenden Absätze).

| nur angepasst bestanden | Unterschied | 16 | 17 |
|---|---|---|---|
| C22 | ohne `casefold()` und `pg_unicode_fast` | ja | ja |
| E5 | ohne `NOT ENFORCED` | ja | ja |
| E9 | `RESTRICT` meldet 23503 statt 23001 | ja | ja |
| G1 | ohne `Buffers` als Vorgabe von `EXPLAIN ANALYZE` | ja | ja |
| G3 | ohne die Planzeile `Index Searches` | ja | ja |
| G15 | ohne `transaction_timeout` | ja | läuft unverändert |
| G32 | `BUFFERS` ausdrücklich verlangt | ja | ja |
| G38 | ohne `autovacuum_vacuum_max_threshold` | ja | ja |
| H38 | ohne die Messung von `NOT NULL … NOT VALID` | ja | ja |
| K44 | `log_connections = on` statt `'all'` | ja | ja |

Nicht ausführbar: C7, C8 (`uuidv7()`), E17 (`WITHOUT OVERLAPS`; der Teil zur Ausschlussregel in E17
lief damit auch nicht), E18 (`PERIOD`), G8 (Skip Scan), H20 (`NOT NULL … NOT VALID`) unter 16 und 17;
H24, H25 (`COPY … ON_ERROR ignore`) nur unter 16; E21 (`ON CONFLICT DO SELECT`) und H46
(`ON_ERROR set_null`) unter 16, 17 und 18. C37 (Indexmessung mit `uuidv7()`) überspringt
`kapitel-05.mjs` unter 16 und 17 selbst.

K41 bis K47 liefen unter 16 und 17 nur in der angepassten Kopie, weil `kapitel-11.mjs`
`log_connections = 'all'` in die Serverkonfiguration schreibt.

Außerdem: `harness/alternativen.mjs` hat je Version 33 Funktionsproben (nur: wird die Syntax oder der
Aufruf angenommen?) und 19 Ersatzformulierungen ausgeführt; alle 19 bestanden auf 16 bis 19.

## 3. Mindestversion und Status je Funktion

Status je getesteter Version:

- **voll**: vollständig getestet. Die Prüfungen des Buchs zu dieser Funktion bestanden unverändert
  (auch im angepassten Lauf, wenn nur eine andere Prüfung davor abbrach). „Voll“ heißt: so weit die
  Prüfungen des Buchs reichen, nicht die ganze Funktion.
- **teil**: teilweise getestet (nur Teilaussagen, nur Syntaxprobe oder anderer Weg).
- **nein**: nicht unterstützt; der Server lehnt ab oder verhält sich nachweislich anders.
- **–**: nicht getestet.

Für Versionen vor 16 gilt durchweg: **durch Herstellerdokumentation belegt**, soweit eine
Mindestversion mit Release Note angegeben ist, sonst **nicht getestet**. Ob die SQL-Befehle des Buchs
dort laufen, ist allenfalls **theoretisch kompatibel**; ausgeführt ist nichts. Dasselbe gilt für
nicht getestete Nebenversionen von 16 bis 19.

RN n = <https://www.postgresql.org/docs/release/n.0/> bzw. `docs/n/release-n.html`.

| Funktion | ab | Quelle | 16 | 17 | 18 | 19 | Beleg |
|---|---|---|---|---|---|---|---|
| Identitätsspalten | 10 | RN 10 | voll | voll | voll | voll | C4 |
| Ausschlussregel (`EXCLUDE`) mit `btree_gist` | 9.0 (Regel); Erweiterung nicht ermittelt | RN 9.0 | voll | voll | voll | voll | E11, E27 |
| Zeilenschutz (RLS) | 9.5 | RN 9.5 | voll | voll | voll | voll | K4, K7 |
| `ON CONFLICT` | 9.5 | RN 9.5 | voll | voll | voll | voll | Listing `lst:k07-anfrage` |
| `SKIP LOCKED` | 9.5 | RN 9.5 | teil | teil | teil | teil | nur Probe |
| berechnete Spalte `STORED` | 12 | RN 12 | voll | voll | voll | voll | Listing `lst:k07-belegt` |
| nichtdeterministische ICU-Kollation | 12 | RN 12 | voll | voll | voll | voll | C29, C30 |
| `REINDEX CONCURRENTLY` | 12 | RN 12 | teil | teil | teil | teil | A10 |
| `CREATE INDEX CONCURRENTLY` | vor 16, nicht ermittelt | – | voll | voll | voll | voll | G17, H14, H33 |
| `CHECK … NOT VALID`, `VALIDATE` | vor 16, nicht ermittelt | – | voll | voll | voll | voll | H17, H19 |
| Multirange, `range_agg` | 14 (Multirange) | RN 14 | teil | teil | teil | teil | A2, A3 |
| `gen_random_uuid()` | 13 | RN 13 | teil | teil | teil | teil | A5 |
| `pg_verifybackup` | 13 | RN 13 | voll | voll | voll | voll | K22 |
| SCRAM-SHA-256 | 10 | RN 10 | voll | voll | voll | voll | Z2 |
| `NULLS NOT DISTINCT` | 15 | RN 15 | voll | voll | voll | voll | E4, B19 |
| Sicht mit `security_invoker` | 15 | RN 15 | voll | voll | voll | voll | K8 |
| `pg_input_is_valid()` | 16 | RN 16 | voll | voll | voll | voll | A16 |
| `transaction_timeout` | 17 | RN 17 | nein | voll | voll | voll | G15 |
| `COPY … ON_ERROR ignore` | 17 | RN 17 | nein | voll | voll | voll | H24, H25 |
| `uuid_extract_version()`, `uuid_extract_timestamp()` | 17 | RN 17 | nein | teil | voll | voll | C7; Probe |
| Zeit aus UUIDv7 mit `uuid_extract_timestamp()` | 18 | Probe | nein | nein | voll | voll | C7; unter 17 `NULL` |
| `uuidv7()`, `uuidv4()` | 18 | RN 18 | nein | nein | voll | voll | C7, C8 |
| `casefold()`, `pg_unicode_fast` | 18 | RN 18 | nein | nein | voll | voll | C22 |
| `WITHOUT OVERLAPS` | 18 | RN 18 | nein | nein | voll | voll | E17 |
| Fremdschlüssel mit `PERIOD` | 18 | RN 18 | nein | nein | voll | voll | E18 |
| `CHECK … NOT ENFORCED` | 18 | RN 18 | nein | nein | voll | voll | E5 |
| `NOT NULL … NOT VALID` | 18 | RN 18 | nein | nein | voll | voll | H20 |
| berechnete Spalte `VIRTUAL` (ab 18 Vorgabe) | 18 | RN 18 | nein | nein | teil | teil | nur Probe |
| SQLSTATE 23001 bei `RESTRICT` | 18 | RN 18, „Migration“ | nein | nein | voll | voll | E9 |
| `BUFFERS` als Vorgabe von `EXPLAIN ANALYZE` | 18 | RN 18 | nein | nein | voll | voll | G1, G32 |
| Skip Scan, Planzeile `Index Searches` | 18 | RN 18 | nein | nein | voll | voll | G3, G8 |
| `autovacuum_vacuum_max_threshold` | 18 | RN 18 | nein | nein | voll | voll | G38 |
| `log_connections` als Liste (`'all'`) | 18 | RN 18 | nein | nein | voll | voll | K44 |
| `COPY … ON_ERROR set_null` | 19 | RN 19 | nein | nein | nein | voll | H46 |
| `pg_stat_statements` | vor 16, nicht ermittelt | – | voll | voll | voll | voll | G39 |
| `ON CONFLICT DO SELECT` | 19 | RN 19 | nein | nein | nein | voll | E21 |
| `REPACK` | 19 | RN 19 | nein | nein | nein | teil | nur Probe |
| `OLD`/`NEW` in `RETURNING` | 18 | RN 18 | nein | nein | teil | teil | nur Probe |
| `MERGE` | 15 | RN 15 | teil | teil | teil | teil | nur Probe |
| `MERGE … RETURNING`, Recht `MAINTAIN` | 17 | RN 17 | nein | teil | teil | teil | nur Probe |
| `IGNORE NULLS` | 19 | RN 19 | nein | nein | nein | teil | nur Probe |

Ohne eigene Zeile, auf 16 bis 19 unverändert bestanden: Schlüssel, Fremdschlüssel (auch
`MATCH FULL`), Teilindizes, Trigger, Isolationsstufen und Versuche mit zwei Sitzungen,
Fensterfunktionen, `jsonb`, deutsche Volltextsuche, `pg_trgm`, `pgcrypto`, TLS mit
`pg_hba.conf`, `pg_dump`/`pg_restore`/`pg_dumpall`, Basissicherung und Wiederherstellung auf einen
Zeitpunkt, asynchroner Standby (K49), `buecherei.sql` im Gesamtablauf.

### SQLite

Getestet ist nur 3.51.3. Mindestversionen laut <https://sqlite.org/changes.html>:
`RENAME COLUMN` 3.25.0, `VACUUM INTO` 3.27.0, `NULLS FIRST/LAST` 3.30.0, berechnete Spalten 3.31.0,
`RETURNING`, `DROP COLUMN` und `MATERIALIZED` 3.35.0, `STRICT` 3.37.0
(<https://sqlite.org/stricttables.html>), `->>` 3.38.0, `RIGHT JOIN` und `IS DISTINCT FROM` 3.39.0,
`jsonb()` 3.45.0, Datumszusatz `floor` 3.46.0. Status für diese Versionen selbst: durch
Herstellerdokumentation belegt.

## 4. Bekannte Abweichungen zwischen den Systemen (ausgeführt)

PostgreSQL 16 bis 19 gegen SQLite 3.51.3; Prüfnummer in Klammern.

- SQLite speichert Text in einer `integer`-Spalte, mit `STRICT` nicht (T2, M14); ein Datum mit Monat 13
  nimmt es an (P2).
- `NULL` im Primärschlüssel ist in SQLite je nach Tabellenform erlaubt (T9).
- Fremdschlüssel prüft SQLite nur mit eingeschalteter Prüfung; `node:sqlite` schaltet sie ein (T10, E6, M1).
- `MATCH FULL` setzt SQLite nicht durch (E41).
- Nach einem Fehler verwirft PostgreSQL die Transaktion, SQLite nur die Anweisung (T25, E13).
- Zweiter Schreiber: SQLite meldet `SQLITE_BUSY` (E45, M2).
- `ORDER BY` aufsteigend: `NULL` bei PostgreSQL hinten, bei SQLite vorn (F5).
- Spalte ohne `GROUP BY` und skalare Unterabfrage mit mehreren Zeilen: PostgreSQL meldet Fehler,
  SQLite wählt einen Wert (F19, F30).
- SQLite vergibt ohne `AUTOINCREMENT` die höchste Nummer neu (C5); ein Monat nach dem 31.3. ist ohne
  `floor` der 1.5. (C24); `NOCASE` faltet nur ASCII (C21).
- Kein `COMMENT`, kein `GRANT`/`REVOKE`, keine materialisierte Sicht (A7, M4, D16).

Zwischen den PostgreSQL-Versionen: siehe Abschnitt 3. Die in Kapitel 1 gedruckten Fehlermeldungen
lauten auf 16 bis 19 gleich.

## 5. Bekannte Einschränkungen und nicht Getestetes

- PostgreSQL vor 16, andere Nebenversionen, Linux, macOS, andere Node.js- und SQLite-Versionen.
- `REPACK` (auch `CONCURRENTLY`): nur angenommen bzw. abgelehnt, Verhalten nicht geprüft.
- `WITHOUT OVERLAPS`, `PERIOD`, `ON CONFLICT DO SELECT` unter Gleichzeitigkeit.
- Listing `lst:k11-injektion`: Das SQL wird geprüft (K37), das Paket `node-postgres` selbst nicht.
- Inkrementelle Sicherung (17), `pg_combinebackup`, `pg_receivewal`; synchrone Replikation.
- `SKIP LOCKED`: nur Syntaxprobe.
- Messwerte (Zeiten, Größen) wurden nicht zwischen den Versionen verglichen; bestanden heißt nur, dass
  die Aussagen der Prüfungen zutreffen. Die Läufe liefen teils gleichzeitig auf demselben Rechner.
- `kapitel-01.mjs` unter 17.12: Im ersten Lauf endete Node nach T35 mit dem Code 3221226505 ohne
  Meldung; der zweite Lauf bestand vollständig. Ursache nicht untersucht.
- Eine vollständige Zuordnung aller Listings zu Prüfungen ist nicht erstellt. Aus „453 Prüfungen
  bestanden“ folgt nicht, dass jedes der 77 Listings wörtlich ausgeführt wurde.
- `alle-pruefungen.mjs` mit `PGBIN` auf eine ältere Version testet die PGlite-Teile **nicht** gegen
  diese Version; mehrere Programme nehmen ohne `PGBIN`
  `C:\Program Files\PostgreSQL\19\bin` an.

## 6. Listings, die eine Versionsangabe am Beispiel brauchen

Durchsucht sind die 77 Listings der Kapitel und Anlagen nach versionsgebundenen Wörtern; ergänzt um
das Ergebnis der Läufe.

| Datei | Label | Angabe | Grund | Stand |
|---|---|---|---|---|
| `kapitel-07.tex` | `lst:k07-overlaps` | ab PostgreSQL 18 | `WITHOUT OVERLAPS` | steht in der Beschriftung |
| `kapitel-09.tex` | `lst:k09-plan` | `Buffers` ohne Option erst ab 18 | gedruckte Planausgabe | Beschriftung nennt 19.0; Hinweis nur im Text |

Alle anderen Listings enthalten keine der gesuchten Konstruktionen mit einer Mindestversion über 16.
`lst:k09-rollback` verlangt `BUFFERS` ausdrücklich, `lst:k10-notvalid` ist `CHECK … NOT VALID`; beide
brauchen keine Angabe.

## 7. Verfahren

Die Programme laufen unverändert; `PGLITE_DIR` zeigt auf `harness/pglite-ersatz`. Der Ersatz benutzt
den Code von PGlite 0.6.1 für Typwandlung, Protokoll und Fehlerobjekte und tauscht nur den Transport:
Jede Instanz spricht mit einem eigenen Wegwerf-Cluster der gewünschten Version auf 127.0.0.1.

Nachweis, dass der Ersatz keine Unterschiede vortäuscht: Mit PGlite und Server 19.0 bestehen 453 von
453 (`protokolle/19-pglite.txt`), mit dem Ersatz für alle PGlite-Teile gegen 19.0 ebenfalls 453 von
453 (`protokolle/19-server.txt`). Fehler des Ersatzes, die in früheren Läufen auffielen, sind
behoben: Aufräumen beim Schließen, `COPY` aus und nach `/dev/blob` und die Zeilenenden dabei (ein
Server unter Windows schreibt CR LF, PGlite LF; der Ersatz wandelt sie um).

Bekannte Abweichungen des Ersatzes von PGlite: `LC_CTYPE` ist `C` statt `C.UTF-8` (Windows verlangt
gleiche Werte für Sortierung und Zeichenklassen); `fsync`, Autovacuum und parallele Arbeiter sind
abgeschaltet. Läuft eine Prüfung mit dem Ersatz auf 19.0, aber nicht auf einer älteren Version, liegt
das damit an der Version.

Wiederholen (aus `kompatibilitaet/`, Node.js 24, `<bin>` = Ordner `pgsql/bin` der Version, `<pglite>` =
`beispiele/gemeinsam/vendor/pglite`, `<arbeit>` = leerer Ordner unter dem Temp-Verzeichnis; für
Kapitel 11 `OPENSSL` setzen, falls `openssl` nicht im Pfad liegt):

```
node harness/lauf.mjs --pgbin <bin> --version 16 --transport server \
  --programme ../manuskript/pruefprogramme --pglite <pglite> --arbeit <arbeit> \
  --ausgabe protokolle/16-server.txt --port 55000
node harness/anpassen.mjs 16 ../manuskript <arbeit>/manuskript
node harness/lauf.mjs ... --programme <arbeit>/manuskript/pruefprogramme \
  --ausgabe protokolle/16-angepasst.txt 05 07 09 10 11
node harness/alternativen.mjs --pgbin <bin> --version 16 --pglite <pglite> \
  --arbeit <arbeit> --ausgabe protokolle/alternativen-16.txt
node harness/auswerten.mjs protokolle
```

Für den Bezugslauf `pruefprogramme/alle-pruefungen.mjs --protokolle <ordner>` mit `PGBIN` 19 (oder
`lauf.mjs --transport pglite`). `anpassen.mjs` bricht ab, wenn eine
anzupassende Stelle in den Programmen nicht mehr gefunden wird.

Ersatzformulierungen für ältere Versionen: [ALTERNATIVEN.md](ALTERNATIVEN.md).
