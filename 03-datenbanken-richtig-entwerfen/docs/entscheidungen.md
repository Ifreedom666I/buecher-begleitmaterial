# Entscheidungen im Lehrbeispiel (Architecture Decision Records)

Jede Entscheidung gilt für das Beispiel der Bücherei und ist im Buch begründet. Wer eine ändert,
ändert Eintrag, Buch und Prüfungen gemeinsam. Status überall: angenommen.

## 001 PostgreSQL als erstes System, SQLite zum Vergleich
- **Kontext:** Das Buch braucht ein System mit Ausschlussregeln, Rollen und Zeilenschutz und zeigt, was anderswo abweicht.
- **Entscheidung:** PostgreSQL 19; SQLite, wo der Unterschied lehrreich ist.
- **Alternativen:** MariaDB/MySQL als erstes System; nur Standard-SQL.
- **Folgen:** Mehrere Beispiele laufen unverändert erst ab PostgreSQL 19; die Abweichungen stehen in `kompatibilitaet/MATRIX.md`.
- **Buch:** Kapitel 1 und 12. **Prüfungen:** M1 bis M23.

## 002 Werk und Exemplar getrennt
- **Kontext:** Von einem Titel gibt es mehrere Bücher im Regal.
- **Entscheidung:** `werk` und `exemplar` sind eigene Tabellen; ausgeliehen wird ein Exemplar, vorgemerkt ein Werk (R5).
- **Alternativen:** eine Tabelle mit Anzahl.
- **Folgen:** Ausleihen verweisen auf ein bestimmtes Stück; „verfügbar“ ist eine Abfrage.
- **Buch:** Kapitel 4. **Prüfungen:** B1 bis B24, E51.

## 003 Künstliche Primärschlüssel, natürliche Eindeutigkeit zusätzlich
- **Kontext:** Namen, Signaturen und ISBN ändern sich oder sind nicht für alles vorhanden.
- **Entscheidung:** `GENERATED ALWAYS AS IDENTITY`; fachliche Eindeutigkeit als `UNIQUE` (S3).
- **Alternativen:** natürlicher Schlüssel; UUID (Messung zur Indexgröße in Kapitel 5).
- **Folgen:** Doppelte Erfassung verhindert nur die zusätzliche Regel.
- **Buch:** Kapitel 5. **Prüfungen:** C1 bis C41.

## 004 Geld als exakte Dezimalzahl
- **Kontext:** Gebühren werden summiert.
- **Entscheidung:** `numeric`, keine Sonderzahl `NaN`.
- **Alternativen:** Gleitkomma; Cent als Ganzzahl.
- **Folgen:** Rundung ist ausdrücklich zu regeln.
- **Buch:** Kapitel 5.

## 005 Offene Ausleihe ist `rueckgabe IS NULL`
- **Entscheidung:** Ein partieller eindeutiger Index sichert R1; der Bereich `belegt` sichert S5. Der Rückgabetag gehört nicht mehr zur Ausleihe, eine Ausleihe am selben Tag belegt diesen Tag.
- **Alternativen:** eigene Tabelle für offene Ausleihen; Zeitpunkte (`ergaenzung-zeitpunkte.sql`).
- **Folgen:** Mehrere Ausleihen eines Exemplars am selben Tag sind nicht darstellbar.
- **Buch:** Kapitel 7. **Prüfungen:** E10, E11, E52, E65.

## 006 Gleichzeitigkeit über eine Zeilenänderung ordnen
- **Kontext:** R2 zählt mehrere Zeilen.
- **Entscheidung:** Der Trigger erhöht `mitglied.sperrversion`, bevor er zählt.
- **Alternativen:** `SELECT ... FOR UPDATE` (unter REPEATABLE READ andere Garantie); `SERIALIZABLE` mit Wiederholung; `SET name = name` (bindet an ein Fachattribut).
- **Folgen:** eine Zeilenversion je Ausleihe; das Konto braucht `UPDATE` auf die Spalte; unter höheren Stufen 40001 und Wiederholung.
- **Buch:** Kapitel 7. **Prüfungen:** E14, E50, E55, E61, Z9.

## 007 Präsenzstatus streng, Verlauf nur als Ergänzung
- **Entscheidung:** Das gemeinsame Schema sichert R4 über einen zweispaltigen Fremdschlüssel; ein Exemplar mit Ausleihen wird nicht zum Präsenzexemplar.
- **Alternativen:** `ON UPDATE CASCADE`; Statusverlauf (`ergaenzung-statushistorie.sql`).
- **Folgen:** Wer den Status im Lauf der Zeit ändern muss, braucht den Verlauf.
- **Buch:** Abschnitt 7.2. **Prüfungen:** E40, E53, E64, E67.

## 008 Rollen mit geringsten Rechten
- **Entscheidung:** Besitzer ohne Anmeldung, eigene Rollen für Programm, Bericht, Portal und Löschlauf; Zeilenschutz im Portal nach dem Modell „vertrauenswürdiges Programm“.
- **Alternativen:** eine Rolle für alles; Rolle je Mitglied.
- **Folgen:** Der Zeilenschutz hält kein übernommenes Programm auf.
- **Buch:** Kapitel 11. **Prüfungen:** K1 bis K54.

## 009 Löschlauf als Funktion, Protokoll ohne Werte beim Löschen
- **Entscheidung:** Das Konto darf nur `loesche_abgelaufene()` aufrufen; ältere Protokolleinträge gelöschter Ausleihen entfallen im selben Lauf. 180 und 365 Tage sind angenommene Fristen.
- **Alternativen:** direkte `DELETE`-Rechte mit Richtlinien; vollständiges Protokoll mit eigener Frist.
- **Folgen:** Nach jedem Zurückspielen läuft der Löschlauf erneut. Rechtlich ist das Konzept nicht geprüft.
- **Buch:** Kapitel 11. **Prüfungen:** K36, K50, Z5, Z8.

## 010 Schemaänderungen in Phasen
- **Entscheidung:** erweitern, doppelt schreiben, nachziehen, umstellen, entfernen; Abhängigkeiten vor dem Entfernen auflisten.
- **Alternativen:** ein Schritt mit Wartungsfenster; `RENAME`.
- **Folgen:** mehrere Auslieferungen; zeitweise doppelte Daten.
- **Buch:** Kapitel 10. **Prüfungen:** H1 bis H48, Z9.
