-- Beispieldaten: Listing lst:k01-schema aus kapitel-01.tex, Begleitpaket 1.2.0. Erfundene Angaben.
-- In eine eigene leere Datenbank laden (nicht zusammen mit schema/buecherei.sql).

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
