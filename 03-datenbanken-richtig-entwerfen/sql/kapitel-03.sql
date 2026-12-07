-- SQL-Listings aus kapitel-03.tex, Buch „Datenbanken richtig entwerfen“ (B.Eng. Arthur Hardy Kotsch),
-- Begleitpaket 1.1.0 vom 5.12.2026. Wortlaut und Reihenfolge wie gedruckt.
-- KEIN Skript zum Durchlaufen: Manche Listings setzen Tabellen oder Daten aus früheren Stellen
-- voraus, manche zeigen absichtlich Fehler oder verworfene Lösungen. Einzeln und mit dem Buch
-- daneben ausführen. Die Prüfprogramme zeigen, in welcher Umgebung ein Listing läuft.

-- ---- lst:k03-r2: Verstöße gegen R2 suchen
SELECT mitglied_id
FROM ausleihe
WHERE rueckgabe IS NULL
GROUP BY mitglied_id
HAVING count(*) > 5;

-- ---- lst:k03-r1: R1 als eindeutiger Index über die offenen Zeilen
CREATE UNIQUE INDEX eine_offene_ausleihe
  ON ausleihe (exemplar_id)
  WHERE rueckgabe IS NULL;

-- ---- lst:k03-comment: Zweckvermerk ablegen und Spalten ohne Vermerk finden
COMMENT ON COLUMN mitglied.anschrift
  IS 'Zweck: Mahnung per Post';

SELECT attname
FROM pg_attribute
WHERE attrelid = 'mitglied'::regclass
  AND attnum > 0 AND NOT attisdropped
  AND col_description(attrelid, attnum) IS NULL
ORDER BY attnum;

-- ---- lst:k03-sperre: Neue Ausleihe trotz Überziehung
SELECT DISTINCT n.mitglied_id
FROM ausleihe n
JOIN ausleihe alt ON alt.mitglied_id = n.mitglied_id
WHERE alt.faellig < n.von
  AND (alt.rueckgabe IS NULL OR alt.rueckgabe > n.von);
