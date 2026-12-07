-- SQL-Listings aus kapitel-12.tex, Buch „Datenbanken richtig entwerfen“ (B.Eng. Arthur Hardy Kotsch),
-- Begleitpaket 1.2.0 vom 7.12.2026. Wortlaut und Reihenfolge wie gedruckt.
-- KEIN Skript zum Durchlaufen: Manche Listings setzen Tabellen oder Daten aus früheren Stellen
-- voraus, manche zeigen absichtlich Fehler oder verworfene Lösungen. Einzeln und mit dem Buch
-- daneben ausführen. Die Prüfprogramme zeigen, in welcher Umgebung ein Listing läuft.

-- ---- lst:k12jsonb: Merkmale als jsonb, mit Tippfehler und Prüfregel
ALTER TABLE werk
  ADD COLUMN merkmale jsonb NOT NULL DEFAULT '{}';
INSERT INTO werk (titel, merkmale) VALUES
  ('Der Garten', '{"seiten": 212, "sprache": "de"}'),
  ('Das Meer',   '{"minuten": 95, "sprache": "de"}'),
  ('Nordlicht',  '{"sprahce": "de"}');
SELECT titel FROM werk WHERE merkmale @> '{"sprache": "de"}';
-- Der Garten, Das Meer
UPDATE werk SET merkmale = '{"sprache": "de"}'
  WHERE titel = 'Nordlicht';
UPDATE werk SET merkmale = merkmale || '{"sprache": "de"}'
  WHERE NOT merkmale ? 'sprache';  -- Altbestand, hier deutsch
ALTER TABLE werk ALTER COLUMN merkmale DROP DEFAULT;
ALTER TABLE werk ADD CONSTRAINT mit_sprache
  CHECK (jsonb_typeof(merkmale) = 'object' AND merkmale ? 'sprache');

-- ---- lst:k12suche: Deutsche Volltextsuche im Katalog
SELECT titel FROM werk
WHERE to_tsvector('german', titel)
      @@ plainto_tsquery('german', 'Garten');
-- Der Garten, Die Gärten am Meer

CREATE INDEX werk_titel_voll ON werk
  USING GIN (to_tsvector('german', titel));

-- ---- lst:k12wahl: Entscheidungen mit Wiedervorlage
CREATE TABLE entscheidung (
  entscheidung_id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  wahl          text NOT NULL,
  grund         text NOT NULL,
  schwellen     text NOT NULL,
  getroffen     date NOT NULL,
  wiedervorlage date NOT NULL CHECK (wiedervorlage > getroffen),
  ersetzt_durch int  REFERENCES entscheidung,
  CHECK (ersetzt_durch IS NULL OR ersetzt_durch > entscheidung_id)
);

SELECT entscheidung_id, wahl FROM entscheidung
WHERE wiedervorlage <= current_date AND ersetzt_durch IS NULL;
