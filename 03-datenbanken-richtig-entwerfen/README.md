# Begleitpaket zu „Datenbanken richtig entwerfen“

*Von der ersten Tabelle bis zum laufenden Betrieb* · B.Eng. Arthur Hardy Kotsch · Paketfassung 1.2.0
vom 7.12.2026

**Stand der Veröffentlichung:** öffentlich unter
<https://github.com/Ifreedom666I/buecher-begleitmaterial>, ohne Konto abrufbar.

**Nutzungsrechte:** Programmcode unter MIT-Lizenz, alles Übrige vorbehalten ([LIZENZ.md](LIZENZ.md)).

## Schnellstart

1. Node.js 24 installieren.
2. PGlite 0.6.1 holen: im Hauptordner `npm ci` (oder wie im Buch, siehe [INSTALLATION.md](INSTALLATION.md)).
3. Windows: `starte-einstieg.cmd`. Linux, macOS: `sh starte-einstieg.sh` (nicht erprobt).
4. Als erste Probe `SELECT 1 + 1;` eingeben. Ende mit `\q`.

Alle Prüfungen: `starte-alle.cmd` bzw. `sh starte-alle.sh`. Für die Prüfungen mit eigenem Server
vorher `PGBIN` setzen.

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
| PostgreSQL 16 bis 18 | siehe `kompatibilitaet/MATRIX.md` (dort steht, welcher Stand der Programme geprüft wurde) |
| Linux, macOS | **nicht erprobt**, auch die Shell-Skripte nicht |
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
