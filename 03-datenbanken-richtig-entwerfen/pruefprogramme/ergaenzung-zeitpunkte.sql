-- Ergänzung zu Abschnitt 7.6: Ausleihzeiträume auf den Zeitpunkt genau, als eigenständiges
-- Beispiel (Fremdschlüssel und die übrigen Fachregeln fehlen bewusst). Braucht btree_gist.
--
-- daterange   Kalendertage (so rechnet das Buch)
-- tsrange     örtliche Uhrzeit ohne Zeitzone; bei der Zeitumstellung mehrdeutig
-- tstzrange   Zeitpunkte
CREATE TABLE ausleihe_zeit (
  ausleihe_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  exemplar_id bigint NOT NULL,
  von         timestamptz NOT NULL CHECK (isfinite(von)),
  rueckgabe   timestamptz CHECK (isfinite(rueckgabe)),
  CHECK (rueckgabe IS NULL OR rueckgabe > von),
  EXCLUDE USING gist (
    exemplar_id WITH =,
    tstzrange(von, rueckgabe, '[)') WITH &&
  )
);
