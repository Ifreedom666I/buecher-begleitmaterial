# Übungen, Kapitel 6: Normalisierung

Aus kapitel-06.tex des Buchs „Datenbanken richtig entwerfen“ von B.Eng. Arthur Hardy Kotsch, Begleitpaket
1.1.0 vom 5.12.2026. Automatisch in Markdown umgesetzt: Quellenangaben sind weggelassen,
Abbildungen nur genannt, Verweise mit ihrem Titel wiedergegeben. Maßgeblich ist das Buch.

Erst selbst lösen, dann mit den Lösungen vergleichen.

1. Die große Ausleihliste (`signatur`, `von`, `mitglied_id`, `name`, `anschrift`, `werk_id`, `titel`, `autoren`) ist schrittweise in die dritte Normalform zu bringen. Es gelten die Abhängigkeiten aus Abbildung „Abhängigkeiten der großen Ausleihliste; ein Pfeil bedeutet „bestimmt““.
2. Eine Tabelle (`teilnehmer`, `kurs`, `raum`, `note`) führt die Anmeldungen zu Kursen. Je Teilnehmer und Kurs gibt es eine Note, jeder Kurs hat einen Raum. Schlüssel, Normalform und Zerlegung sind anzugeben.
3. In welcher Normalform ist (`vormerkung_id`, `mitglied_id`, `werk_id`, `titel`), wenn wie im gemeinsamen Schema ein Mitglied dasselbe Werk nur einmal vormerken kann?
4. Soll der Betrag einer Mahngebühr gespeichert werden, obwohl er sich aus den Tagen und dem Satz ergibt?
5. Bekannt sind `signatur` → `werk_id` und `werk_id` → `titel`, `autoren`. Folgt daraus `signatur` → `titel`? Folgt `werk_id` → `signatur`?
6. In (`werk_id`, `autor`, `schlagwort`) sind Autoren und Schlagwörter eines Werks unabhängig voneinander. Ist die Tabelle in BCNF, und ist sie in 4NF?

Musterlösung: im Buch.
