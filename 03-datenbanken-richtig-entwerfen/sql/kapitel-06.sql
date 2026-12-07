-- SQL-Listings aus kapitel-06.tex, Buch „Datenbanken richtig entwerfen“ (B.Eng. Arthur Hardy Kotsch),
-- Begleitpaket 1.1.0 vom 5.12.2026. Wortlaut und Reihenfolge wie gedruckt.
-- KEIN Skript zum Durchlaufen: Manche Listings setzen Tabellen oder Daten aus früheren Stellen
-- voraus, manche zeigen absichtlich Fehler oder verworfene Lösungen. Einzeln und mit dem Buch
-- daneben ausführen. Die Prüfprogramme zeigen, in welcher Umgebung ein Listing läuft.

-- ---- lst:k06-1nf: Autoren in eine eigene Tabelle überführen (PostgreSQL)
CREATE TABLE werk_autor (
  werk_id int  NOT NULL,
  autor   text NOT NULL,
  PRIMARY KEY (werk_id, autor)
);

INSERT INTO werk_autor
  SELECT werk_id, string_to_table(autoren, ', ')
  FROM werk_liste;

-- ---- lst:k06-beide: Beide Regeln der Beratung durchsetzen
CREATE TABLE fach (
  beraterin text NOT NULL PRIMARY KEY,
  gebiet    text NOT NULL,
  UNIQUE (beraterin, gebiet)
);
CREATE TABLE beratung (
  mitglied_id int  NOT NULL,
  gebiet      text NOT NULL,
  beraterin   text NOT NULL,
  PRIMARY KEY (mitglied_id, gebiet),
  FOREIGN KEY (beraterin, gebiet)
    REFERENCES fach (beraterin, gebiet)
);

-- ---- lst:k06-zaehler: Kontrollabfrage für den mitgeführten Zähler
SELECT w.werk_id
FROM werk w
WHERE w.exemplare IS DISTINCT FROM
  (SELECT count(*) FROM exemplar e
   WHERE e.werk_id = w.werk_id);
