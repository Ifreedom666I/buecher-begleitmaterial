-- SQL-Listings aus kapitel-05.tex, Buch „Datenbanken richtig entwerfen“ (B.Eng. Arthur Hardy Kotsch),
-- Begleitpaket 1.1.0 vom 5.12.2026. Wortlaut und Reihenfolge wie gedruckt.
-- KEIN Skript zum Durchlaufen: Manche Listings setzen Tabellen oder Daten aus früheren Stellen
-- voraus, manche zeigen absichtlich Fehler oder verworfene Lösungen. Einzeln und mit dem Buch
-- daneben ausführen. Die Prüfprogramme zeigen, in welcher Umgebung ein Listing läuft.

-- ---- lst:k05-schluessel: Künstlicher Schlüssel und eindeutige Fachregel
CREATE TABLE exemplar (
  exemplar_id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  werk_id     int NOT NULL REFERENCES werk,
  signatur    text NOT NULL UNIQUE,
  praesenz    boolean NOT NULL DEFAULT false
);

-- ---- lst:k05-zeit: Ein Tag ist nicht immer 24 Stunden
SET timezone = 'Europe/Berlin';
SELECT timestamptz '2027-03-27 12:00' + interval '1 day';
-- 2027-03-28 12:00:00+02
SELECT timestamptz '2027-03-27 12:00' + interval '24 hours';
-- 2027-03-28 13:00:00+02

-- ---- lst:k05-rest: 1000 Cent auf alle Anteile verteilen
SELECT pos,
  1000 / count(*) OVER ()
  + CASE WHEN pos <= 1000 % count(*) OVER () THEN 1 ELSE 0 END
    AS cent
FROM anteil
ORDER BY pos;

-- ---- lst:k05-notin: NOT IN verliert alles, NOT EXISTS nicht
-- v5.mitglied enthält 1 und NULL, m5.id enthält 1 und 2
SELECT count(*) FROM m5
WHERE id NOT IN (SELECT mitglied FROM v5);          -- 0
SELECT count(*) FROM m5
WHERE NOT EXISTS
  (SELECT 1 FROM v5 WHERE v5.mitglied = m5.id);     -- 1

-- ---- lst:k05-koll: Eine deutsche ICU-Kollation
CREATE COLLATION de_wb (provider = icu, locale = 'de');
CREATE COLLATION de_tb (provider = icu,
                        locale = 'de-u-co-phonebk');

SELECT name FROM mitglied ORDER BY name COLLATE de_wb;
