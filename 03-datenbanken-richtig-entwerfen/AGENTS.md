# Regeln für Coding-Agenten (und für Menschen, die hier ändern)

Dieses Paket gehört zum Buch „Datenbanken richtig entwerfen“. Die verbindlichen Fachregeln R1 bis R5
und S1 bis S5 stehen maschinenlesbar in [regeln.json](regeln.json), ihre Umsetzung in
`pruefprogramme/buecherei.sql`. Entscheidungen mit Alternativen: [docs/entscheidungen.md](docs/entscheidungen.md).

## Wo was liegt

| Frage | Quelle |
|---|---|
| Welche Regel gilt, wie wird sie erzwungen, welche Prüfung belegt sie? | `regeln.json` |
| Wie sieht das Schema aus? | `pruefprogramme/buecherei.sql` (dieselbe Datei in `schema/`) |
| Wie ruft man die Prüfungen auf? | `README.md`, `node pruefprogramme/alle-pruefungen.mjs` |
| Passt `regeln.json` noch zu Schema und Programmen? | `node werkzeuge/regeln-pruefen.mjs` |

`listings/`, `sql/`, `uebungen/`, `schema/` und die Programme werden aus den Quellen des Buchs erzeugt.
Dauerhaft ändern kann man sie nur dort.

## Grundsätze

- Die Korrektheit der Daten geht vor Bequemlichkeit beim Programmieren.
- Keine Datenbankregel entfernen oder abschwächen, damit eine Prüfung wieder besteht.
- Jede neue Fachregel bekommt einen Eintrag in `regeln.json` mit Umsetzung und Prüfung.
- Eine Regel zu ändern ist eine fachliche Entscheidung. Sie wird begründet und von der Person getroffen,
  die für das Schema verantwortlich ist, nicht nebenbei beim Beheben eines Fehlers.
- Verhalten von PostgreSQL nicht ungeprüft auf SQLite oder andere Systeme übertragen.

## Modellieren

- Vor einer neuen Tabelle Entitäten, Beziehungen, Kardinalitäten und funktionale Abhängigkeiten bestimmen.
- Schlüsselkandidaten und fachliche Eindeutigkeit festhalten.
- Denormalisierung begründen und, wenn sie der Geschwindigkeit dient, vorher messen.
- Ein früher gültiger Wert (Preis, Status) ist eine eigene Tatsache und wird nicht von den heutigen
  Stammdaten überschrieben.

## Regeln erzwingen

- `NOT NULL`, `CHECK`, `UNIQUE`, `FOREIGN KEY` und `EXCLUDE` vor eigener Triggerlogik, soweit sie die
  Regel wirklich ausdrücken.
- Regeln über mehrere Zeilen müssen gleichzeitigen Transaktionen standhalten. Ein vorangehendes
  `SELECT` allein genügt nicht.
- Eine Sperre im Trigger nicht an eine fachliche Spalte binden (`sperrversion`, nicht `name`).

## Schema ändern

- Ausgelieferte Migrationen nicht nachträglich ändern.
- Vor dem Entfernen einer Spalte alles auflisten, was sie nennt: Programme, Berichte, Sichten,
  Funktionen, Trigger, Richtlinien, Spaltenrechte.
- Zerstörende Änderungen brauchen Übergangsphasen und ein Kriterium, wann der nächste Schritt beginnt.
- Gegen vorhandene Daten proben; die Fachregeln vorher und nachher prüfen.

## Sicherheit

- Anwendungsrollen bekommen nur die nötigen Rechte; die Anwendung läuft nie als Verwalter.
- Eingaben nur als Parameter; dynamische Bezeichner gesondert absichern.
- Zeilenschutz nur mit benanntem Vertrauensmodell (Buch, Abschnitt 11.3).
- Keine Zugangsdaten ins Repository.
- Prüfungen nur gegen Wegwerf-Datenbanken, nie ungefragt gegen echte Daten.

## Prüfen und belegen

- Jede neue Regel bekommt einen Fall, der gelingt, und einen, der scheitert; bei Gleichzeitigkeit zwei
  Sitzungen.
- Nicht ausgeführte Prüfungen nie als bestanden ausgeben. Das Startprogramm zählt sie getrennt.
- Erwartungen in einer Prüfung nicht lockern, nur damit fehlerhafter Code besteht.
- Nichts erfinden: keine Quellen, Messwerte oder Testergebnisse.

## Wann eine Aufgabe fertig ist

Umsetzung, Beschreibung, Prüfungen und Fachregeln passen zusammen. Ausgeführte Befehle und ihre
Ergebnisse sind genannt, nicht Ausgeführtes ist als solches bezeichnet. Veröffentlichungen und
Lizenzfragen entscheidet der Autor.
