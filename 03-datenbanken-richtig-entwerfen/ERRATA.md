# Errata: Korrekturen gegenüber der früheren Manuskriptfassung

Stand 5.12.2026, zur Paketfassung 1.1.0. Verglichen wird mit der Manuskriptfassung, zu der das Paket
1.0.0 gehörte. Diese Fassung wurde nicht veröffentlicht; die Liste dient allen, die sie als Entwurf
gelesen haben. Genannt sind fachliche Fehler und zu starke Aussagen; sprachliche Änderungen und neue
Inhalte fehlen. Fehler in der aktuellen Fassung nimmt eine spätere Fassung dieser Liste auf.

Die Rechtsaussagen des Buchs hat keine Fachperson für Datenschutzrecht geprüft.

## Korrekturen in 1.2.0

| Früher (1.1.0) | Jetzt |
|---|---|
| Der Trigger für R2 sperrte über `SET name = name`; nach der Namensmigration aus Kapitel 10 wäre jede neue Ausleihe gescheitert | eigene Spalte `sperrversion` |
| Das Konto des Löschlaufs durfte jede Gebühr löschen und die Statistik ändern | nur Ausführen einer Funktion |
| Das Änderungsprotokoll hielt beim Löschen den alten Datensatz fest | beim Löschen keine Werte |
| Eine in der 3NF-Synthese enthaltene Relation dürfe nur bei passendem Schlüssel entfallen | Sie entfällt im Verfahren; die Durchsetzung in SQL ist eine eigene Entscheidung |
| 5NF nur über die Zerlegung in drei Teile beschrieben | Definition über Verbundabhängigkeiten und Schlüsselkandidaten |
| "Lesen blockiert Schreiben nicht" ohne Einschränkung | gilt für gewöhnliches Lesen; sperrendes Lesen und Schemaänderungen warten |

## Kapitel 1

| Früher | Jetzt |
|---|---|
| Die Spalten stehen mit dem Anlegen fest | Sie ändern sich nur durch eine eigene Anweisung am Aufbau |
| Gleiche Zeilen lassen sich weder einzeln ändern noch löschen | Keine Bedingung über die Werte trennt sie; `ctid` ändert sich schon beim UPDATE, `rowid` bei VACUUM ohne `INTEGER PRIMARY KEY` |
| UNIQUE hält zwei NULL für verschieden | Gilt für PostgreSQL (Voreinstellung) und SQLite; PostgreSQL kennt `NULLS NOT DISTINCT` |
| UNIQUE mit NOT NULL leistet dasselbe wie ein Primärschlüssel | Unterschied: Der Primärschlüssel ist das Standardziel eines Fremdschlüssels |
| Löschen wird in der Voreinstellung abgewiesen | In SQLite nur bei eingeschalteter Prüfung |
| Unklarer Satz zum Verbinden über den Namen | Berichtigt (`ausleihe` hat keinen Namen) |
| NULL-Werte werden zu einer Zeile zusammen | Sie werden dabei wie gleiche Werte behandelt; Oracle behandelt die leere Zeichenkette als NULL |
| Isolation zu eng bzw. zu stark definiert | Sichtbarkeit zwischen Transaktionen; Aussage auf PostgreSQL und SQLite ohne shared cache begrenzt |
| Dauerhaftigkeit ohne Voraussetzungen | Abhängig von `synchronous_commit`, `synchronous=NORMAL` im WAL-Betrieb und der Hardware |
| Verhalten nach Fehlern unvollständig | SQLite kann bei bestimmten Fehlern selbst zurücksetzen; manche Treiber senden BEGIN selbsttätig |
| Prüfprogramme „werden bereitgestellt“ | „sollen bereitgestellt werden“ |

## Kapitel 2

| Früher | Jetzt |
|---|---|
| Typwechsel ohne Neuschreiben ohne Einschränkung | Indizes können dennoch neu gebaut werden |
| Fester Vorgabewert ohne Neubau | Gegenfälle: `clock_timestamp()`, Identität, gespeicherte berechnete Spalte, Domäne mit Regeln |
| Abfrage mit altem Spaltennamen scheitert in beiden Systemen | Ohne Anführungszeichen; SQLite kann unbekannte doppelt angeführte Namen als Text lesen |

## Kapitel 3

| Früher | Jetzt |
|---|---|
| Zweckbindung nur zur Hälfte | Verbot unvereinbarer Weiterverarbeitung ergänzt (Art. 6 Abs. 4 DSGVO) |
| Jede Verarbeitung braucht eine Rechtsgrundlage | Mindestens eine Bedingung aus Art. 6 Abs. 1; Art. 9 ergänzt |
| Datenschutz durch Technikgestaltung ungenau | Pflicht zu Maßnahmen und Voreinstellungen genauer |
| SQLite-Schematext als reine Kopie | Vereinheitlicht und durch ALTER TABLE fortgeschrieben |
| Lücken | Kennnummer ist personenbezogen; Pseudonymisierung ist keine Anonymisierung; eine Löschmarke löscht nichts; Aufbewahrungspflicht; britische Aufsichtsbehörde als andere Rechtsordnung gekennzeichnet |

## Kapitel 4

| Früher | Jetzt |
|---|---|
| Schwache Entität nur über die identifizierende Beziehung erklärt; „Teilschlüssel“ nie definiert | Identifizierende Beziehung, verpflichtende Teilnahme und Teilschlüssel definiert; Existenzabhängigkeit allein macht nicht schwach |
| n:m lässt sich nicht in einer Entitätstabelle unterbringen | Nicht mit einem Wert je Feld |
| Zielschema: Regeln zu Name, ISBN und Zahlung ungenau | Name des Mitglieds; ISBN beginnt mit 978 oder 979; Zahlung nicht vor Entstehen der Gebühr |

## Kapitel 5

| Früher | Jetzt |
|---|---|
| Gedruckte Messwerte zu `uuidv4` passten zu keinem Rohdatensatz | Neue Messreihe (5 Läufe, Median) mit neuer Abbildung; Rohdaten in `messdaten/` |
| EU-Verordnung 1103/97 als allgemeine Rundungsregel | Sie gilt für die Währungsumrechnung |
| Verteilung des Rundungsrests ohne Einschränkung | Nicht für negative Beträge |
| Unbelegte Gegenprobe mit PostgreSQL 16.14 | Ausgeführter Lauf mit 16.16 |
| Lücken | `varchar(n)` zählt Codepunkte; Oracle: leerer Text ist NULL; SQLite erlaubt NULL im Primärschlüssel; `BY DEFAULT`: ein Handwert führt zu späterer Kollision; nicht existierende und doppelte Ortszeiten |

## Kapitel 6

| Früher | Jetzt |
|---|---|
| Synthese: Eine in einer anderen enthaltene Relation kann entfallen | Nur, wenn die größere die Regel sichert (sonst geht etwa `beraterin → gebiet` verloren) |
| Armstrong-Axiome und minimale Überdeckung unvollständig | Korrekt und vollständig; die minimale Überdeckung ist nicht eindeutig |
| Doppelung „spart Lesezeit“ | „kann“ Lesezeit sparen |

## Kapitel 7

| Früher | Jetzt |
|---|---|
| Ein Importskript, das nicht sperrt, bleibt ungebremst | Es wartet in PostgreSQL, trägt nach dem COMMIT aber ungeprüft ein (E58) |
| Beleg zum unbemerkten Altbestand bei Triggern trug den Satz nicht | Beleg nur für die Prüfung im Augenblick der Änderung; Altbestand durch E15 |
| Belegliste: `int4range` ohne `btree_gist` | `int8range`, wie in Listing und Schema |
| Regeln gelten für jede Verbindung | Für jede gewöhnliche Verbindung; mit besonderen Rechten außer Kraft zu setzen |
| Prüfungen allein im Programm halten unter Gleichzeitigkeit nicht | Nicht von selbst (Sperren aller Schreiber oder SERIALIZABLE) |
| Erst prüfen, dann schreiben genügt nicht | Genügt ohne Regel, Sperre oder passende Isolationsstufe nicht |
| POST darf nicht selbsttätig wiederholt werden (zu knapp) | „nicht ohne Weiteres“ (RFC 9110) |

## Kapitel 8

| Früher | Jetzt |
|---|---|
| SQLite wählt bei einer freien Spalte den Wert aus irgendeiner Zeile | Dokumentierte Ausnahme bei genau einem `min()` oder `max()` ergänzt (F44) |
| Regeln zu Aggregaten und Summen ungenau | Aggregat nicht unmittelbar in der WHERE-Klausel derselben Abfrage; Summenregel neu gefasst |

## Kapitel 9

| Früher | Jetzt |
|---|---|
| Weitere Indexspalten grenzen den Bereich nicht mehr ein | Sie werden im Index geprüft und sparen Tabellenzugriffe, verkleinern den durchsuchten Teil aber nicht unbedingt |
| Kosten 0,0025 je geprüfter Bedingung | Je ausgewertetem Operator (`cpu_operator_cost`) |
| Ohne HOT bekommt jeder Index einen neuen Eintrag | In der Regel jeder Index, der die neue Version erfasst; zusammenfassende Indizes wie BRIN zählen nicht |
| Execution Time einschließlich ausgelöster Trigger | Aufgeschobene Prüfungen am Transaktionsende fehlen darin |
| Teilindex wird bei Änderungen an übrigen Zeilen nicht nachgeführt | Zeilen, die die Bedingung nicht erfüllen, erzeugen keine Einträge |
| INSERT schreibt in jeden Index | In jeden, in den die Zeile gehört |
| Ein Index, den keine Abfrage braucht, kostet nur | Den weder eine Abfrage noch eine Regel braucht |
| Eine einzige lange Transaktion hält alle alten Versionen fest | Mit alter Momentaufnahme; eine nur lesende unter READ COMMITTED hält nichts fest |
| Abschnitt 9.6 „Fremdschlüssel brauchen eigene Indizes“ | „Wann Fremdschlüssel einen eigenen Index benötigen“ |
| Vergleiche mit PostgreSQL 16.14 | Entfernt (nicht erneut belegbar) |

Die Zeitmessungen der Kapitel 9 und 10 wurden neu erhoben; ihre Rohdaten liegen in `messdaten/`.

## Kapitel 10

| Früher | Jetzt |
|---|---|
| **Fehler in der Lösung zu Prüfaufgabe 1:** Mit dem Löschen von `eintritt` verschwand `CHECK (isfinite(eintritt))` | `mitglied_seit` erhält eine eigene Regel, sonst würde `infinity` angenommen |
| Eine alte, fehlerhafte Zeile wird bei jeder Änderung geprüft | Gilt für CHECK; beim Fremdschlüssel bleibt sie bei unverändertem Schlüssel änderbar |
| Nach dem Umbenennen scheitern alle Abfragen mit dem alten Namen | Abfragen der Programme; Sichten folgen der Umbenennung |
| Nach dem COMMIT hilft nur eine weitere Änderung | Oder eine Sicherung; `DROP COLUMN` entfernt Werte nicht sofort physisch |

## Kapitel 11

| Früher | Jetzt |
|---|---|
| Art. 32 Abs. 1 d: Verfahren zur Überprüfung | Überprüfung, Bewertung und Evaluierung der Wirksamkeit |
| Listing `tls`: `hostnossl all all 0.0.0.0/0 reject` | `all` als Adresse, damit auch IPv6 erfasst ist; die erste passende Zeile gilt |
| Löschlauf und Änderungsprotokoll nur knapp | Das DELETE schreibt selbst einen Protokolleintrag mit Mitgliedsnummer; Falle und Abhilfe beschrieben (das Listing `frist` selbst ist nicht erweitert) |
| Eigentümer der `SECURITY DEFINER`-Funktion war der Anlegende | Eigentum auf `bib_besitzer` übertragen |
| Benachrichtigung ohne Schwelle (Art. 34) | Bei voraussichtlich hohem Risiko; Art. 33 Abs. 2 und 5 ergänzt |
| Ausnahme in Art. 30 Abs. 5 unvollständig | Vollständiger wiedergegeben |
| Zweck je Spalte klang wie eine Rechtspflicht | Empfehlung des Buchs |
| Sicherungen und Löschpflicht auf britisches Recht gestützt | Zuerst die deutschen Aufsichtsbehörden; die Pflicht betrifft grundsätzlich auch Sicherungen |
| Pseudonymisierung als offene Rechtsfrage | Urteil des EuGH C-413/23 P eingearbeitet |
| Erwägungsgrund 26 verkürzt | Mittel „des Verantwortlichen oder einer anderen Person“ |

## Kapitel 12

| Früher | Jetzt |
|---|---|
| Listing `jsonb`: `CHECK (merkmale ? 'sprache')` ließ eine JSON-Zeichenkette und eine Liste durch | Zusätzlich `jsonb_typeof(merkmale) = 'object'` |
| `\|\|` ohne Hinweis | Fügt nur die oberste Ebene zusammen |
| SQLite-Sperren unvollständig | Ohne WAL halten Leser und Schreiber sich auf; eine Wartezeit rettet das Hochstufen einer Lesetransaktion nicht |
| Lesen blockiert Schreiben nicht und umgekehrt (PostgreSQL) | Mit Ausnahme der Tabellensperren |
