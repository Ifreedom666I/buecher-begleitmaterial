# Übungen, Kapitel 7: Regeln absichern

Aus kapitel-07.tex des Buchs „Datenbanken richtig entwerfen“ von B.Eng. Arthur Hardy Kotsch, Begleitpaket
1.2.0 vom 7.12.2026. Automatisch in Markdown umgesetzt: Quellenangaben sind weggelassen,
Abbildungen nur genannt, Verweise mit ihrem Titel wiedergegeben. Maßgeblich ist das Buch.

Die erste Aufgabe ist die Abschlussaufgabe des Kapitels, die übrigen vertiefen einzelne Abschnitte.

1. Zur Bücherei mit den Exemplaren 1 bis 3 und einer offenen Ausleihe für Exemplar 1 sind fünf Einfügungen zu schreiben, die alle scheitern müssen, jede an einer anderen Regelart oder einer anderen Spalte.
2. Die Vormerkung aus Aufgabe 2 in Kapitel 4 soll als Verlauf stehen bleiben. Die Bücherei verlangt: Je Mitglied und Werk gibt es höchstens eine Vormerkung, die noch nicht erledigt ist. Der Zeitpunkt der Erledigung steht in einer Spalte `erledigt` vom Typ `date`. Was ist am Schema zu ändern?
3. Die Tabelle `gebuehr` enthält im gemeinsamen Schema die Prüfung `CHECK (bezahlt >= entstanden)`. Warum nimmt sie eine unbezahlte Gebühr an, und ist das gewollt?
4. Zwei Programme ändern in einer Transaktion jeweils die Exemplare 1 und 2, das eine in dieser, das andere in umgekehrter Reihenfolge. Was kann geschehen, und welche Änderung verhindert es?
5. Beide Thekenrechner sperren vor dem Prüfen die Zeile des Exemplars. Ein Importskript trägt Ausleihen ein, ohne zu sperren und ohne zu prüfen, und den Teilindex gibt es nicht. Genügt die Sperre der Thekenrechner, weil das Skript auf sie warten muss?

Musterlösung: im Buch.
