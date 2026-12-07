# Übungen, Anlage VII: Zwei Aufgaben außerhalb der Bücherei

Aus anlage-ablauf.tex des Buchs „Datenbanken richtig entwerfen“ von B.Eng. Arthur Hardy Kotsch, Begleitpaket
1.1.0 vom 5.12.2026. Automatisch in Markdown umgesetzt: Quellenangaben sind weggelassen,
Abbildungen nur genannt, Verweise mit ihrem Titel wiedergegeben. Maßgeblich ist das Buch.

## Aufgabe 1: Raumbuchung im Vereinsheim

**Schwierigkeit: mittel.** Verlangt sind eine Zerlegung, eine Ausschlussregel über Zeiträume und eine Regel gegen die Kapazität eines Raums.

**Lage.** Ein Sportverein vergibt drei Räume seines Vereinsheims stundenweise an seine Gruppen. Bisher führt eine Tabellenkalkulation die Buchungen mit den Spalten Raum, Gruppe, Tag, von, bis, Ansprechperson und Telefon. Zweimal stand am selben Abend eine zweite Gruppe vor der Tür. Im Gespräch nennt der Vorstand diese Regeln:

- **V1** Ein Raum ist zu jeder Zeit höchstens einmal gebucht. Eine Buchung bis 20 Uhr und eine ab 20 Uhr vertragen sich.
- **V2** Eine Buchung endet nach ihrem Beginn.
- **V3** Abgesagte Buchungen bleiben zur Nachverfolgung stehen, halten den Raum aber nicht mehr belegt.
- **V4** Ansprechperson und Telefon gehören zur Gruppe, nicht zur einzelnen Buchung.
- **V5** Die Uhrzeiten gelten am Ort des Vereins, auch in der Nacht der Zeitumstellung.

**Gesucht** sind die Tabellen mit Schlüsseln und Regeln, zu jeder Regel das Mittel, und eine Abfrage: Welche Räume sind am Freitag, 4. Dezember 2026, von 18 bis 20 Uhr frei?

**Hinweise.** V4 ist eine Abhängigkeit, die nicht vom Schlüssel der Buchung ausgeht (Abschnitt „Dritte Normalform“). Für V1 hilft die Ausschlussregel aus Abschnitt „Zeiträume ohne Überschneidung“, hier mit Zeitpunkten statt Tagen; die halboffene Form `[beginn,ende)` erlaubt den Anschluss. Für V3 genügt keine zweite Tabelle: Eine Ausschlussregel kann wie ein Index nur für einen Teil der Zeilen gelten. Für V5 lohnt ein Blick auf `timestamptz` und Zeitzonen in Abschnitt „Zeit“.

## Aufgabe 2: Kursanmeldung bei einer Volkshochschule

**Schwierigkeit: schwer.** Zu den Regeln kommt eine Grenze über viele Zeilen, die auch bei gleichzeitigen Anmeldungen halten muss.

**Lage.** Eine Volkshochschule nimmt Anmeldungen zu ihren Kursen bisher in einer Liste an: Kursnummer, Kurstitel, Plätze, Name, E-Mail, angemeldet am, abgemeldet am. Für einen Töpferkurs mit zwei Plätzen standen drei Namen ohne Abmeldung in der Liste, und eine Teilnehmerin stand zweimal darin, einmal mit großem Anfangsbuchstaben in der E-Mail-Adresse. Die Regeln:

- **W1** Eine Person ist für einen Kurs höchstens einmal angemeldet. Nach einer Abmeldung darf sie sich wieder anmelden.
- **W2** Ein Kurs hat nie mehr Anmeldungen ohne Abmeldung, als er Plätze hat.
- **W3** Eine Abmeldung löscht nichts, sondern hält den Zeitpunkt fest; sie liegt nicht vor der Anmeldung.
- **W4** Eine E-Mail-Adresse gehört zu höchstens einer Person, gleich in welcher Schreibweise.

**Gesucht** sind die Tabellen mit Regeln und eine Abfrage, die je Kurs die freien Plätze nennt, auch für Kurse ohne Anmeldung. Zusatzfrage: Was geschieht, wenn die Volkshochschule die Plätze eines vollen Kurses verringert?

**Hinweise.** W1 gleicht R1 der Bücherei: höchstens eine offene Zeile je Paar, dafür reicht ein Teilindex (Abschnitt „Anspruchsvolle Regeln“). W2 zählt Zeilen wie R2; der Trigger muss vor dem Zählen die Zeile des Kurses sperren, sonst zählen zwei gleichzeitige Anmeldungen denselben Stand (Abschnitt „Datenbank oder Anwendung“). Für W4 hilft ein eindeutiger Index über einen Ausdruck (Abschnitt „Sortierung und Zeichen“). Bei der Abfrage lauert der Unterschied zwischen `count(*)` und `count(spalte)` beim äußeren Verbund (Abschnitt „Zusammenfassen“).

Musterlösung: im Buch.
