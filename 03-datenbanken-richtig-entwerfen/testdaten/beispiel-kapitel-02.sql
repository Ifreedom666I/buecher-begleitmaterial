-- Beispieldaten: Listing lst:k02-anlegen aus kapitel-02.tex, Begleitpaket 1.1.0. Erfundene Angaben.
-- In eine eigene leere Datenbank laden (nicht zusammen mit schema/buecherei.sql).

CREATE TABLE ausleihliste (
  mitglied  text,
  anschrift text,
  titel     text,
  von       date
);

INSERT INTO ausleihliste VALUES
  ('Ada Berg', 'Hauptstr. 3', 'Der Garten', '2026-10-01'),
  ('Ben Roth', 'Am Markt 1',  'Der Garten', '2026-11-01');
