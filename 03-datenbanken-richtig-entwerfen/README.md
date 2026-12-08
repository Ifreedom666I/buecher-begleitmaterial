# Begleitpaket zu „Datenbanken richtig entwerfen“

*Von der ersten Tabelle bis zum laufenden Betrieb* · B.Eng. Arthur Hardy Kotsch · Paketfassung 1.2.0
vom 7.12.2026

**Stand der Veröffentlichung:** öffentlich unter
<https://github.com/Ifreedom666I/buecher-begleitmaterial>, ohne Konto abrufbar.

**Nutzungsrechte:** Programmcode unter MIT-Lizenz, alles Übrige vorbehalten ([LIZENZ.md](LIZENZ.md)).

## Schnellstart

1. Node.js 24 installieren.
2. PGlite 0.6.1 holen: im Hauptordner `npm ci` (oder wie im Buch, siehe [INSTALLATION.md](INSTALLATION.md)).
3. Windows: `starte-einstieg.cmd`. Linux, macOS: `sh starte-einstieg.sh` (Skript dort noch nicht erprobt).
4. Als erste Probe `SELECT 1 + 1;` eingeben. Ende mit `\q`.

Alle Prüfungen: `starte-alle.cmd` bzw. `sh starte-alle.sh`. Für die Prüfungen mit eigenem Server
vorher `PGBIN` setzen.

## Kapitel und Programme

| Kapitel | Thema | Programm | SQL zum Lesen |
|:---:|---|---|---|
| 1 | Einführung in die Datenbanktheorie | `pruefprogramme/kapitel-01.mjs` | `sql/kapitel-01.sql` |
| 2 | Warum Daten länger leben als Programme | `pruefprogramme/kapitel-02.mjs` | `sql/kapitel-02.sql` |
| 3 | Anforderungen verstehen | `pruefprogramme/kapitel-03.mjs` | `sql/kapitel-03.sql` |
| 4 | Entitäten und Beziehungen | `pruefprogramme/kapitel-04.mjs` | `sql/kapitel-04.sql` |
| 5 | Schlüssel und Datentypen | `pruefprogramme/kapitel-05.mjs` | `sql/kapitel-05.sql` |
| 6 | Normalisierung | `pruefprogramme/kapitel-06.mjs` | `sql/kapitel-06.sql` |
| 7 | Regeln absichern | `pruefprogramme/kapitel-07.mjs` | `sql/kapitel-07.sql` |
| 8 | Abfragen | `pruefprogramme/kapitel-08.mjs` | `sql/kapitel-08.sql` |
| 9 | Geschwindigkeit | `pruefprogramme/kapitel-09.mjs` | `sql/kapitel-09.sql` |
| 10 | Ändern im Betrieb | `pruefprogramme/kapitel-10.mjs` | `sql/kapitel-10.sql` |
| 11 | Sichern und schützen | `pruefprogramme/kapitel-11.mjs` | `sql/kapitel-11.sql` |
| 12 | Welche Datenbank wofür | `pruefprogramme/kapitel-12.mjs` | `sql/kapitel-12.sql` |

## Inhalt

| Ordner oder Datei | Inhalt |
|---|---|
| `pruefprogramme/` | Prüfprogramme der Kapitel 1 bis 12, `gesamtablauf.mjs` (Anlage VI), `uebertragen.mjs` (Anlage VII), `einstieg.mjs`, `alle-pruefungen.mjs`, `umgebung.mjs`, `buecherei.sql` |
| `schema/buecherei.sql` | Datenbankschema der Bücherei (Anlage III); dieselbe Datei wie in `pruefprogramme/` |
| `listings/` | alle Listings des Buchs als LaTeX-Auszug; die Programme lesen ihre Anweisungen von hier |
| `sql/` | dieselben SQL-Listings als `.sql` je Kapitel, zum Lesen und Abschreiben |
| `testdaten/` | Testbestand aus Kapitel 8, Beispieldaten aus Kapitel 1 und 2 |
| `uebungen/` | Aufgaben der Kapitel und der Anlage VII |
| `messdaten/` | Rohdaten der Messungen (Kapitel 5, 9, 10) |
| `protokolle/` | Protokolle des Schlusslaufs und ältere Messläufe |
| `kompatibilitaet/` | Kompatibilitätsmatrix PostgreSQL 16 bis 19, Ersatzformulierungen, Protokolle |
| `werkzeuge/` | Prüfsummen vergleichen |
| `.github/workflows/` | CI-Konfiguration für dieses Paket als eigenes Repository; im öffentlichen Repository liegt die Fassung in dessen Wurzel |
| `INSTALLATION.md` | Einrichtung Schritt für Schritt |
| `ERRATA.md` | Korrekturen gegenüber der früheren Manuskriptfassung |
| `CHANGELOG.md`, `VERSION` | Fassungen des Pakets |
| `ABHAENGIGKEITEN.md`, `package.json`, `package-lock.json` | festgeschriebene Abhängigkeiten |
| `AGENTS.md`, `regeln.json` | Regeln für Coding-Agenten; Fachregeln R1 bis R5 und S1 bis S5 maschinenlesbar (`node werkzeuge/regeln-pruefen.mjs`) |
| `docs/entscheidungen.md` | zehn Entwurfsentscheidungen mit Alternativen und Folgen |
| `pruefprogramme/ergaenzung-*.sql` | lauffähige Ergänzungen: Idempotenz, Statusverlauf, Zeitpunkte, ISBN-Prüfziffer |
| `SHA256SUMS` | Prüfsummen aller Dateien |

## Umfang der Prüfungen

465 Prüfungen: T1–T35, P1–P27, A1–A14, B1–B24, C1–C41, D1–D27, E1–E67, F1–F44, G1–G41, H1–H48,
K1–K54, M1–M23, Z1–Z9, U1–U11. Ergebnis des Schlusslaufs: `protokolle/zusammenfassung.txt`.

Eine bestandene Prüfung heißt: Die geprüfte Aussage traf mit den genannten Versionen zu. Sie beweist
keine allgemeine oder theoretische Aussage, und nicht jedes der Listings wird wörtlich ausgeführt.

## Geprüft und nicht geprüft

| | Stand |
|---|---|
| Windows 11, Node.js 24.15.0, PGlite 0.6.1, SQLite 3.51.3, PostgreSQL 19.0 | vollständiger Lauf aus dem entpackten Paket |
| Ubuntu und Windows in der CI, PostgreSQL 19 | 465 Prüfungen bestanden (Lauf vom 7.12.2026) |
| PostgreSQL 16 bis 18 | siehe `kompatibilitaet/MATRIX.md` (dort steht, welcher Stand der Programme geprüft wurde) |
| macOS in der CI, ohne eigenen Server | 375 bestanden, 88 übersprungen (Lauf vom 8.12.2026) |
| macOS mit PostgreSQL-Server; Shell-Skripte unter Linux und macOS | **nicht erprobt** |
| CI | läuft im öffentlichen Repository; Ergebnisse dort unter "Actions" |
| Einrichtung auf einem fremden, leeren Rechner | nicht erprobt |

## Bekannte Eigenheiten der Programme

- `alle-pruefungen.mjs` legt die Ports der Wegwerf-Server fest (54401 bis 54414, Kapitel 11 zusätzlich
  den folgenden); Umgebungsvariablen wirken dort nicht. Die Ports müssen frei sein. Beim Einzelstart
  eines Programms gelten dessen Variablen (siehe Kopf der Datei).
- Ohne `PGBIN` suchen die Programme zu den Kapiteln 1, 5, 7, 9, 11 und 12 die Server-Programme unter
  `C:\Program Files\PostgreSQL\19\bin` und benutzen sie, falls vorhanden (für eigene Wegwerf-Cluster,
  nicht den installierten Dienst). Andernfalls werden die betreffenden Prüfungen übersprungen.
- Übersprungene Prüfungen gelten nicht als bestanden.

## Daten und Sicherheit

Alle Personen, Vereine, Kurse und Daten sind erfunden. Die Programme erzeugen Kennwörter für die
Wegwerf-Server zufällig und legen alle Server nur unter 127.0.0.1 an. Nie gegen eine produktive
Datenbank richten.

## Das ZIP neu bauen

Nur im Buch-Repo: `node begleitpaket-bauen.mjs` im Ordner `manuskript/`.
