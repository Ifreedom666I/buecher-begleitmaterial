# Entwerfen außerhalb der Bücherei

Sechs kurze Aufträge. Je Auftrag: Tabellen mit Schlüsseln entwerfen, jede Regel einem Mittel zuordnen
(Regel in der Datenbank, Transaktion, Programm) und die Grenzfälle durchspielen.

## 1 Onlineshop
Eine Bestellung hat mehrere Positionen. Preise ändern sich; eine alte Rechnung muss denselben Betrag
zeigen wie am Bestelltag.
Grenzfälle: dasselbe Produkt zweimal in einer Bestellung; Menge 0; Produkt wird aus dem Sortiment
genommen.

## 2 Hotel
Zimmer werden für Nächte gebucht. Abreise und neue Anreise am selben Tag sind erlaubt, Überschneidungen
nicht. Stornierte Buchungen bleiben sichtbar.
Grenzfälle: Buchung über null Nächte; Storno wird zurückgenommen, obwohl das Zimmer neu vergeben ist.

## 3 Lager
Bestände werden gleichzeitig von mehreren Plätzen ausgebucht und dürfen nie negativ werden. Jede
Bewegung soll nachvollziehbar sein.
Grenzfälle: zwei Entnahmen vom letzten Stück; Umbuchung zwischen zwei Lagerorten bricht in der Mitte ab.

## 4 Vereinskasse
Beträge auf den Cent genau. Gebuchtes wird nicht geändert, sondern durch eine Gegenbuchung berichtigt.
Jede Buchung hat Soll und Haben in gleicher Höhe.
Grenzfälle: Buchung mit nur einer Seite; nachträgliches Ändern eines Betrags.

## 5 Verwaltungsdienst für mehrere Vereine (Mandanten)
Mehrere Vereine teilen sich die Tabellen. Kein Verein sieht oder verändert Daten eines anderen, auch
nicht über Verweise.
Grenzfälle: Termin eines Vereins verweist auf den Raum eines anderen; eine Verbindung wird für den
nächsten Verein wiederverwendet.

## 6 Terminverwaltung
Wöchentliche Serien in der Zeitzone Europe/Berlin, einzelne Termine lassen sich verschieben oder
streichen.
Grenzfälle: die Wochen der Zeitumstellung; die Serie wird geändert, nachdem Termine verschoben wurden.
