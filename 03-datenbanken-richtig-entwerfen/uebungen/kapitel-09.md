# Übungen, Kapitel 9: Geschwindigkeit

Aus kapitel-09.tex des Buchs „Datenbanken richtig entwerfen“ von B.Eng. Arthur Hardy Kotsch, Begleitpaket
1.1.0 vom 5.12.2026. Automatisch in Markdown umgesetzt: Quellenangaben sind weggelassen,
Abbildungen nur genannt, Verweise mit ihrem Titel wiedergegeben. Maßgeblich ist das Buch.

1. Ein Planknoten zeigt `actual rows=2 loops=500` und eine Zeit von 0,01 ms. Wie viele Zeilen und wie viel Zeit sind das insgesamt?
2. Die Abfrage `SELECT * FROM ausleihe WHERE mitglied_id = 4711 AND rueckgabe IS NULL ORDER BY faellig` soll ohne Sortierschritt auskommen. Welcher Index leistet das?
3. Warum genügt kein vorhandener Index von `vormerkung`, um beim Löschen eines Mitglieds schnell zu prüfen, ob Vormerkungen bestehen?
4. Eine Tabelle hat 2 000 000 Zeilen, die Vorgaben für den Autovacuum-Dienst sind unverändert. Wie viele veraltete Versionen sammeln sich ungefähr an, bevor er sie bearbeitet?
5. **Messen, ändern, erneut messen.** Die Summe der unbezahlten Gebühren eines Mitglieds ist zu berechnen, aus `gebuehr` und `ausleihe`. Bei 100 000 Ausleihen und 20 000 Gebühren, jede zehnte davon unbezahlt (also 2000), ist der Plan zu messen. Dann sind passende Indizes anzulegen, und die Messung ist zu wiederholen.

Musterlösung: im Buch.
