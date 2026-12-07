-- SQL-Listings aus kapitel-02.tex, Buch „Datenbanken richtig entwerfen“ (B.Eng. Arthur Hardy Kotsch),
-- Begleitpaket 1.2.0 vom 7.12.2026. Wortlaut und Reihenfolge wie gedruckt.
-- KEIN Skript zum Durchlaufen: Manche Listings setzen Tabellen oder Daten aus früheren Stellen
-- voraus, manche zeigen absichtlich Fehler oder verworfene Lösungen. Einzeln und mit dem Buch
-- daneben ausführen. Die Prüfprogramme zeigen, in welcher Umgebung ein Listing läuft.

-- ---- lst:k02-anlegen: Anlegen und Füllen der Ausleihliste
CREATE TABLE ausleihliste (
  mitglied  text,
  anschrift text,
  titel     text,
  von       date
);

INSERT INTO ausleihliste VALUES
  ('Ada Berg', 'Hauptstr. 3', 'Der Garten', '2026-10-01'),
  ('Ben Roth', 'Am Markt 1',  'Der Garten', '2026-11-01');

-- ---- lst:k02-abfragen: Zwei Fragen an die Liste
SELECT mitglied, titel, von FROM ausleihliste ORDER BY von;

SELECT titel, count(*) AS ausleihen
FROM ausleihliste
GROUP BY titel;

-- ---- lst:k02-zwei: Mitglieder und Ausleihen getrennt
CREATE TABLE mitglied (
  name      text PRIMARY KEY,
  anschrift text
);
CREATE TABLE ausleihe (
  mitglied text,
  titel    text,
  von      date
);

INSERT INTO mitglied
  SELECT DISTINCT mitglied, anschrift FROM ausleihliste;
INSERT INTO ausleihe
  SELECT mitglied, titel, von FROM ausleihliste;

-- ---- lst:k02-widerspruch: Mitglieder mit widersprüchlichen Anschriften
SELECT mitglied
FROM ausleihliste
GROUP BY mitglied
HAVING count(DISTINCT anschrift) > 1;
-- Ada Berg

-- ---- lst:k02-sicht: Eine Sicht führt die alten Namen weiter
ALTER TABLE ausleihliste RENAME TO liste_neu;
ALTER TABLE liste_neu RENAME COLUMN titel TO werktitel;

CREATE VIEW ausleihliste AS
  SELECT mitglied, anschrift, werktitel AS titel, von
  FROM liste_neu;
