# Änderungen am Begleitpaket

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
