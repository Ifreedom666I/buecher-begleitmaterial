-- SQL-Listings aus kapitel-09.tex, Buch „Datenbanken richtig entwerfen“ (B.Eng. Arthur Hardy Kotsch),
-- Begleitpaket 1.1.0 vom 5.12.2026. Wortlaut und Reihenfolge wie gedruckt.
-- KEIN Skript zum Durchlaufen: Manche Listings setzen Tabellen oder Daten aus früheren Stellen
-- voraus, manche zeigen absichtlich Fehler oder verworfene Lösungen. Einzeln und mit dem Buch
-- daneben ausführen. Die Prüfprogramme zeigen, in welcher Umgebung ein Listing läuft.
-- Nicht als SQL ausgezeichnet und deshalb nur in listings/kapitel-09.tex: lst:k09-plan

-- ---- lst:k09-rollback: EXPLAIN ANALYZE ohne bleibende Folgen
BEGIN;
EXPLAIN (ANALYZE, BUFFERS)
DELETE FROM gebuehr WHERE bezahlt IS NOT NULL;
ROLLBACK;

-- ---- lst:k09-teil: Teilindex für die Mahnliste
CREATE INDEX offen_faellig ON ausleihe (faellig)
  WHERE rueckgabe IS NULL;

SELECT * FROM ausleihe
WHERE rueckgabe IS NULL AND faellig < DATE '2026-12-04';

-- ---- lst:k09-fk: Fremdschlüssel ohne passenden vollständigen Index
SELECT c.conrelid::regclass AS tabelle, a.attname AS spalte
FROM pg_constraint c
JOIN pg_attribute a ON a.attrelid = c.conrelid
  AND a.attnum = c.conkey[1]
WHERE c.contype = 'f' AND NOT EXISTS (
  SELECT 1 FROM pg_index i
  WHERE i.indrelid = c.conrelid
    AND i.indkey[0] = c.conkey[1]
    AND i.indpred IS NULL AND i.indisvalid)
ORDER BY 1, 2;
