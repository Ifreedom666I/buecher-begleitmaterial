# Begleitmaterial zu den Büchern

**B.Eng. Arthur Hardy Kotsch** · Prüfprogramme, SQL, Testdaten und Übungen zum Nachrechnen

[![Prüfung](https://github.com/Ifreedom666I/buecher-begleitmaterial/actions/workflows/pruefung.yml/badge.svg)](https://github.com/Ifreedom666I/buecher-begleitmaterial/actions/workflows/pruefung.yml)
[![Code: MIT](https://img.shields.io/badge/Code-MIT-0F4C5C)](LIZENZ.md)

Wer in einem Buch liest, dass sich eine Datenbank oder ein Netz auf eine bestimmte Weise verhält, soll
das selbst ausprobieren können. Dafür gibt es dieses Repository. Die Programme führen die Beispiele aus
und vergleichen das Ergebnis mit dem, was im Buch steht.

Die Bücher sind in Arbeit und noch nicht erschienen. Programme und Ergebnisse können sich ändern.

## Die Bände

| Band | Titel | Was hier liegt | Du brauchst |
|:---:|---|---|---|
| 1 | **[Das Internet verstehen](01-das-internet-verstehen)** | Prüfprogramme zu Kapitel 1 bis 7 mit ihren Ausgaben | Python ab 3.10 |
| 3 | **[Datenbanken richtig entwerfen](03-datenbanken-richtig-entwerfen)**<br>*Von der ersten Tabelle bis zum laufenden Betrieb* | 465 Prüfungen, Schema, SQL, Testdaten, Übungen, Messdaten, Protokolle | Node.js 24, für Server-Prüfungen PostgreSQL 19 |

Weitere Bände kommen dazu, sobald es zu ihnen etwas Prüfbares gibt.

## In zwei Minuten ausprobieren

```bash
git clone https://github.com/Ifreedom666I/buecher-begleitmaterial.git
cd buecher-begleitmaterial
```

**Band 1**, ohne weitere Pakete:

```bash
python 01-das-internet-verstehen/pruefprogramme/kapitel-03.py
```

**Band 3**:

```bash
cd 03-datenbanken-richtig-entwerfen
npm ci
```

Danach unter Windows `starte-einstieg.cmd`, unter Linux und macOS `sh starte-einstieg.sh`. Die
Einzelheiten stehen in der [Installationsanleitung](03-datenbanken-richtig-entwerfen/INSTALLATION.md).

## Wo es geprüft ist

| | Ubuntu | Windows | macOS |
|---|:---:|:---:|:---:|
| Band 1 (Python 3.13) | ✅ | ✅ | ✅ |
| Band 3, PostgreSQL 19 | ✅ | ✅ | nicht erprobt |
| Band 3, PostgreSQL 18 | ✅ ¹ | nicht erprobt | nicht erprobt |
| Band 3, PostgreSQL 16 und 17 | ❌ ² | nicht erprobt | nicht erprobt |
| Band 3 ohne eigenen Server | | | ✅ ³ |

¹ Nur die Prüfungen mit eigenem Server laufen gegen Version 18. Die übrigen benutzen PGlite, das auf
PostgreSQL 19 beruht.<br>
² 457 Prüfungen bestanden, eine übersprungen, die Programme zu Kapitel 10 und 11 brechen ab. Einige
Beispiele setzen neuere Funktionen voraus, siehe
[Kompatibilitätsmatrix](03-datenbanken-richtig-entwerfen/kompatibilitaet/MATRIX.md). Stand 7.12.2026.<br>
³ 375 Prüfungen bestanden, 88 übersprungen, weil sie einen PostgreSQL-Server brauchen. Übersprungene
zählen nicht als bestanden. Stand 8.12.2026.

Eine bestandene Prüfung heißt: Die geprüfte Aussage traf mit den genannten Versionen zu. Sie beweist
keine allgemeine oder theoretische Aussage.

## Aufbau

```text
.
├── 01-das-internet-verstehen/          Band 1
│   └── pruefprogramme/
├── 03-datenbanken-richtig-entwerfen/   Band 3
│   ├── pruefprogramme/   schema/   sql/   listings/
│   ├── testdaten/   uebungen/   messdaten/
│   └── protokolle/   kompatibilitaet/   werkzeuge/
└── .github/                            automatische Prüfung und Fehlermeldungen
```

Jeder Band hat seinen eigenen Ordner mit eigener Anleitung. Nichts in einem Ordner hängt von einem
anderen Band ab.

## Fehler gefunden?

Bitte [ein Issue anlegen](https://github.com/Ifreedom666I/buecher-begleitmaterial/issues/new/choose) mit
Band, Kapitel, was nicht stimmt und wie du es geprüft hast. Ausgaben bitte vorher auf eigene Adressen,
Benutzernamen und Kennwörter durchsehen.

## Rechte

Der eigene Programmcode steht unter der MIT-Lizenz. Buchtext, Gestaltung, Abbildungen und Übungstexte
bleiben vorbehalten. Genaues steht in [LIZENZ.md](LIZENZ.md).

Mehr über den Autor: <https://arthurkotsch.online>
