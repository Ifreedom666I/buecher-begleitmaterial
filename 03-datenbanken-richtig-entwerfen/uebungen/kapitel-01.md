# Übungen, Kapitel 1: Einführung in die Datenbanktheorie

Aus kapitel-01.tex des Buchs „Datenbanken richtig entwerfen“ von B.Eng. Arthur Hardy Kotsch, Begleitpaket
1.2.0 vom 7.12.2026. Automatisch in Markdown umgesetzt: Quellenangaben sind weggelassen,
Abbildungen nur genannt, Verweise mit ihrem Titel wiedergegeben. Maßgeblich ist das Buch.

1. Die Begriffe Relation, Tupel, Attribut, Domäne, Schlüsselkandidat, Primärschlüssel und Fremdschlüssel an zwei eigenen Tabellen wiederfinden, etwa an einer Liste von Kursen und ihren Anmeldungen.
2. Was liefert `SELECT name FROM mitglied WHERE ort <> 'Chemnitz'`, wenn Ada Berg und Ben Roth in Mittweida wohnen und bei Dora Lang kein Ort eingetragen ist? Wie bekommt man alle drei?
3. Gesucht ist eine Abfrage, die zu jeder Ausleihe von Mitgliedern aus Mittweida den Namen, die Nummer des Ausweises und den Titel liefert.
4. Ist das Paar aus `name` und `ort` ein Schlüssel der Tabelle `mitglied`?
5. Eine Transaktion fügt zwei Ausleihen ein, die zweite für Mitglied 99. Was steht nach `COMMIT` in der Tabelle, in PostgreSQL und in SQLite mit eingeschalteter Prüfung? Die Prüfung wirkt bei jeder Anweisung sofort, sie ist nicht aufgeschoben.

Musterlösung: im Buch.
