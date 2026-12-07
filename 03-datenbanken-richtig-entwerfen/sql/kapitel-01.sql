-- SQL-Listings aus kapitel-01.tex, Buch „Datenbanken richtig entwerfen“ (B.Eng. Arthur Hardy Kotsch),
-- Begleitpaket 1.2.0 vom 7.12.2026. Wortlaut und Reihenfolge wie gedruckt.
-- KEIN Skript zum Durchlaufen: Manche Listings setzen Tabellen oder Daten aus früheren Stellen
-- voraus, manche zeigen absichtlich Fehler oder verworfene Lösungen. Einzeln und mit dem Buch
-- daneben ausführen. Die Prüfprogramme zeigen, in welcher Umgebung ein Listing läuft.
-- Nicht als SQL ausgezeichnet und deshalb nur in listings/kapitel-01.tex: lst:k01-abgelehnt, lst:k01-einrichten

-- ---- lst:k01-schema: Zwei Tabellen mit Schlüsseln und ihr erster Inhalt
CREATE TABLE mitglied (
  mitglied_id integer PRIMARY KEY,
  name        text,
  ort         text,
  ausweis     text NOT NULL UNIQUE
);

CREATE TABLE ausleihe (
  ausleihe_id integer PRIMARY KEY,
  mitglied_id integer NOT NULL REFERENCES mitglied(mitglied_id),
  titel       text
);

INSERT INTO mitglied VALUES
  (1, 'Ada Berg', 'Mittweida', 'A-1'),
  (2, 'Ben Roth', 'Mittweida', 'A-2');
INSERT INTO ausleihe VALUES
  (10, 1, 'Der Garten'), (11, 1, 'Das Meer');

-- ---- lst:k01-abfragen: Die drei Grundoperationen; ORDER BY sortiert die Ausgabe
SELECT titel FROM ausleihe WHERE mitglied_id = 1
ORDER BY ausleihe_id;
-- Der Garten
-- Das Meer

SELECT ort FROM mitglied;
-- Mittweida
-- Mittweida

SELECT DISTINCT ort FROM mitglied;
-- Mittweida

SELECT name, titel
FROM ausleihe
JOIN mitglied ON mitglied.mitglied_id = ausleihe.mitglied_id
ORDER BY ausleihe_id;
-- Ada Berg | Der Garten
-- Ada Berg | Das Meer

-- ---- lst:k01-labor: Einstiegslabor: fünf Schritte nach Listing „Zwei Tabellen mit Schlüsseln und ihr erster Inhalt“
-- 1. Ein Mitglied ohne Wohnort
INSERT INTO mitglied VALUES (3, 'Dora Lang', NULL, 'A-3');
--> (1 Zeile betroffen)
SELECT * FROM mitglied ORDER BY mitglied_id;
--> 1 | Ada Berg | Mittweida | A-1
--> 2 | Ben Roth | Mittweida | A-2
--> 3 | Dora Lang | NULL | A-3
-- 2. Zeilen wählen: Wer fehlt?
SELECT name FROM mitglied WHERE ort <> 'Chemnitz'
ORDER BY mitglied_id;
--> Ada Berg
--> Ben Roth
-- 3. Zwei Regeln greifen
INSERT INTO mitglied VALUES (4, 'Eva Kern', 'Chemnitz', 'A-1');
--> Fehler 23505: duplicate key value violates unique ...
INSERT INTO ausleihe VALUES (12, 9, 'Der Berg');
--> Fehler 23503: insert or update on table "ausleihe" ...
-- 4. Tabellen verbinden
SELECT name, titel FROM ausleihe
JOIN mitglied ON mitglied.mitglied_id = ausleihe.mitglied_id
ORDER BY ausleihe_id;
--> Ada Berg | Der Garten
--> Ada Berg | Das Meer
-- 5. Ganz oder gar nicht
BEGIN;
--> (ausgeführt)
DELETE FROM ausleihe;
--> (2 Zeilen betroffen)
ROLLBACK;
--> (ausgeführt)
SELECT count(*) FROM ausleihe;
--> 2

-- ---- lst:k01-loesung: Lösung zu Aufgabe 3
SELECT name, ausweis, titel
FROM ausleihe
JOIN mitglied ON mitglied.mitglied_id = ausleihe.mitglied_id
WHERE ort = 'Mittweida'
ORDER BY ausleihe_id;
