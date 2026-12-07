# Finde den Fehler

Zu jedem Fall: Was geht schief, bei welchen Daten oder welchem Ablauf, und wie sähe es richtig aus?
Erst begründen, dann ausprobieren.

## 1 Bestellung
Annahmen: Eine Bestellung kann mehrere Produkte enthalten. Preise sind Eurobeträge auf den Cent.
```sql
CREATE TABLE bestellung (
  bestellung_id integer PRIMARY KEY,
  kundenname    text,
  produktname   text,
  produktpreis  real,
  menge         integer
);
```

## 2 Umsatz je Kundin
Es gibt `bestellung(bestellung_id, kunde_id, versandkosten)` und `position(bestellung_id, betrag)`.
```sql
SELECT b.kunde_id, sum(b.versandkosten) AS versand, sum(p.betrag) AS waren
FROM bestellung b JOIN position p USING (bestellung_id)
GROUP BY b.kunde_id;
```

## 3 Verweise
```sql
CREATE TABLE kunde (kunde_id integer PRIMARY KEY);
CREATE TABLE auftrag (auftrag_id integer PRIMARY KEY, kunde_id integer NOT NULL);
```

## 4 Letztes Stück
Das Programm liest den Bestand, prüft `menge > 0` und schreibt dann `menge = <gelesen> - 1`.

## 5 Berichtskonto
```sql
GRANT ALL ON ALL TABLES IN SCHEMA public TO bericht;
```

## 6 Umbenennen im laufenden Betrieb
Montagvormittag: `ALTER TABLE mitglied RENAME COLUMN name TO anzeigename;` Das neue Programm folgt
am Nachmittag.

## 7 Sicherung
Jede Nacht läuft `pg_dump`. Die Datei liegt auf derselben Platte; zurückgespielt wurde sie nie.
