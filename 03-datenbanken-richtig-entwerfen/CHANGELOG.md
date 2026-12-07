# Änderungen am Begleitpaket

## 1.2.0 (7.12.2026)

Erste öffentliche Fassung. Überarbeitung nach einem Gutachten mit 32 Punkten.

### Verhalten geändert

- Der Trigger für R2 erhöht `mitglied.sperrversion` (neue Spalte) statt `name = name` zu setzen.
- Der Löschlauf ist die Funktion `loesche_abgelaufene()`; das Konto `bib_loeschlauf` hat keine
  Tabellenrechte mehr. Das Protokoll hält beim Löschen keine Werte fest.

### Neu

Ergänzungen zu Idempotenz, Statusverlauf, Zeitpunkten und ISBN; `AGENTS.md`, `regeln.json`,
Entwurfsentscheidungen, Aufgaben zum Übertragen und zur Fehlersuche.

### Prüfungen: 453 auf 465

C41, D27, E62 bis E67, Z9, U9 bis U11. Z8 spielt zusätzlich eine ältere Sicherung zurück und
lässt den Löschlauf erneut laufen; B12 kennt die Spalte `mitglied.sperrversion`. Angepasst: E14, E61, K6, K36, K50, Z5, Z8.

## 1.1.0 (5.12.2026)

Stand nach der dritten Kritik des Manuskripts. Fachliche Korrekturen am Buch stehen in
[ERRATA.md](ERRATA.md).

### Prüfungen: 414 auf 453

| Programm | 1.0.0 | 1.1.0 | neu |
|---|---|---|---|
| kapitel-01 | 34 | 35 | T35 |
| kapitel-02 | 26 | 27 | P27 |
| kapitel-03 | 14 | 14 | – |
| kapitel-04 | 22 | 24 | B23, B24 |
| kapitel-05 | 36 | 40 | C37 bis C40 |
| kapitel-06 | 23 | 26 | D24 bis D26 |
| kapitel-07 | 57 | 61 | E58 bis E61 |
| kapitel-08 | 43 | 44 | F44 |
| kapitel-09 | 38 | 41 | G39 bis G41 |
| kapitel-10 | 41 | 48 | H42 bis H48 |
| kapitel-11 | 47 | 54 | K48 bis K54 |
| kapitel-12 | 17 | 23 | M18 bis M23 |
| gesamtablauf | 8 | 8 | – |
| uebertragen | 8 | 8 | – |

Mehrere bestehende Prüfungen wurden verschärft oder um Gegenfälle ergänzt; die Listings `dump`, `tls`
und `jsonb` werden jetzt so ausgeführt, wie sie gedruckt sind (`tls` mit 127.0.0.1 statt des
Beispielnetzes).

### Neu im Paket

- SQL-Listings je Kapitel (`sql/`) zusätzlich zu den LaTeX-Auszügen
- `schema/`, Beispieldaten aus den Kapiteln 1 und 2
- Übungen und Musterlösungen (`uebungen/`, `loesungen/`)
- Messrohdaten der Kapitel 5, 9 und 10 (`messdaten/`)
- Kompatibilitätsmatrix und ihre Protokolle (`kompatibilitaet/`)
- `README.md`, `INSTALLATION.md`, `ERRATA.md`, `LIZENZ.md`, `ABHAENGIGKEITEN.md`
- `package.json` und `package-lock.json` (PGlite 0.6.1 festgeschrieben)
- Prüfsummen (`SHA256SUMS`), reproduzierbares ZIP (`release/`), CI-Konfiguration (noch nie gelaufen)
- Startskripte auch für das Einstiegslabor

### Geändert

- `LIESMICH.txt` verweist auf die neuen Anleitungen.
- Messläufe der Kapitel 5, 9 und 10 neu, mit Rohdaten.

## 1.0.0 (5.12.2026)

Erste Fassung: Prüfprogramme mit 414 Prüfungen, Listing-Auszüge, Testbestand aus Kapitel 8,
Protokolle, zwei Startdateien, `LIESMICH.txt`. Nicht veröffentlicht.
