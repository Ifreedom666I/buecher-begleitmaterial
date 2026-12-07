# Übungen, Kapitel 10: Ändern im Betrieb

Aus kapitel-10.tex des Buchs „Datenbanken richtig entwerfen“ von B.Eng. Arthur Hardy Kotsch, Begleitpaket
1.2.0 vom 7.12.2026. Automatisch in Markdown umgesetzt: Quellenangaben sind weggelassen,
Abbildungen nur genannt, Verweise mit ihrem Titel wiedergegeben. Maßgeblich ist das Buch.

1. In der Tabelle `mitglied` soll die Spalte `eintritt` künftig `mitglied_seit` heißen. Wie in der Lösung zu Kapitel 5 hat `eintritt` die Vorgabe `CURRENT_DATE`, und wie im gemeinsamen Schema verlangt eine Prüfregel ein endliches Datum. Das laufende Programm schreibt weiter `eintritt`, bis es ersetzt ist. Zu planen sind die Schritte; dabei ist festzulegen, welche Spalte in der Übergangszeit führt und wo der Standardwert entsteht.
2. Eine Migration baut einen eindeutigen Index mit `CONCURRENTLY IF NOT EXISTS`, scheitert, wird wiederholt und meldet Erfolg. Was ist zu prüfen?
3. Warum kann eine Änderung, die selbst nur Millisekunden braucht, die Theke für Minuten aufhalten?
4. In einem früheren Stand ohne diese Regel soll `rueckgabe` gegen Rückgaben vor der Ausleihe geschützt werden; im Bestand stehen bereits einige solche Fälle. Wie geht man vor?

Musterlösung: im Buch.
