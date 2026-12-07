-- Ergänzung zu Abschnitt 5.1: Prüfziffer der ISBN-13 nachrechnen.
-- 13 Ziffern, Präfix 978 oder 979 (979-0 ist der ISMN für Noten vorbehalten), Gewichte 1 und 3
-- abwechselnd; die gewichtete Summe aller 13 Ziffern ist durch 10 teilbar.
-- NULL bleibt NULL: Ein CHECK lässt eine fehlende ISBN zu, Pflicht macht sie erst NOT NULL.
-- Eine richtige Prüfziffer sagt nicht, dass die Nummer vergeben ist oder zu diesem Werk gehört.
CREATE FUNCTION isbn13_gueltig(s text) RETURNS boolean
LANGUAGE sql IMMUTABLE STRICT
RETURN CASE
  WHEN s ~ '^(978[0-9]{10}|979[1-9][0-9]{9})$' THEN
    (SELECT sum(substr(s, i, 1)::int * CASE WHEN i % 2 = 1 THEN 1 ELSE 3 END) % 10 = 0
     FROM generate_series(1, 13) AS i)
  ELSE false
END;
