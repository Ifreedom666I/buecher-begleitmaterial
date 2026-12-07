-- SQL-Listings aus kapitel-10.tex, Buch „Datenbanken richtig entwerfen“ (B.Eng. Arthur Hardy Kotsch),
-- Begleitpaket 1.1.0 vom 5.12.2026. Wortlaut und Reihenfolge wie gedruckt.
-- KEIN Skript zum Durchlaufen: Manche Listings setzen Tabellen oder Daten aus früheren Stellen
-- voraus, manche zeigen absichtlich Fehler oder verworfene Lösungen. Einzeln und mit dem Buch
-- daneben ausführen. Die Prüfprogramme zeigen, in welcher Umgebung ein Listing läuft.

-- ---- lst:k10-schritt: Eine Migration mit ihrem Vermerk
BEGIN;
ALTER TABLE mitglied
  ADD COLUMN vorname text, ADD COLUMN nachname text;
INSERT INTO schema_version
  VALUES (3, '5f0c...');  -- Prüfsumme der Datei, hier gekürzt
COMMIT;

-- ---- lst:k10-portion: Eine Portion, wiederholt bis zu 0 geänderten Zeilen
UPDATE posten SET neu = alt
WHERE id IN (SELECT id FROM posten
             WHERE neu IS NULL AND alt IS NOT NULL
             ORDER BY id LIMIT 50);

-- ---- lst:k10-timeout: Eine Änderung, die lieber scheitert, als einen Stau auszulösen
SET lock_timeout = '2s';
ALTER TABLE mitglied ADD COLUMN anrede_name text;

-- ---- lst:k10-notvalid: Eine Regel in zwei Schritten, jeder eigens festgeschrieben
ALTER TABLE ausleihe ADD CONSTRAINT c_rueck
  CHECK (rueckgabe IS NULL OR rueckgabe >= von) NOT VALID;
-- Altfehler suchen und klären
ALTER TABLE ausleihe VALIDATE CONSTRAINT c_rueck;

-- ---- lst:k10-trigger: Übergangsphase: neue Spalte, Vorgabe im Trigger, alte Spalte führt
ALTER TABLE mitglied ADD COLUMN mitglied_seit date;
ALTER TABLE mitglied
  ALTER COLUMN eintritt      SET DEFAULT 'infinity',
  ALTER COLUMN mitglied_seit SET DEFAULT 'infinity';
CREATE FUNCTION gleiches_datum() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.eintritt = 'infinity' THEN
      NEW.eintritt := NEW.mitglied_seit;
    END IF;
    IF NEW.mitglied_seit = 'infinity' THEN
      NEW.mitglied_seit := NEW.eintritt;
    END IF;
    IF NEW.eintritt = 'infinity' THEN
      NEW.eintritt      := current_date;
      NEW.mitglied_seit := current_date;
    END IF;
  ELSIF NEW.mitglied_seit IS NOT DISTINCT FROM OLD.mitglied_seit THEN
    NEW.mitglied_seit := NEW.eintritt;
  ELSIF NEW.eintritt IS NOT DISTINCT FROM OLD.eintritt THEN
    NEW.eintritt := NEW.mitglied_seit;
  END IF;
  IF NEW.eintritt IS DISTINCT FROM NEW.mitglied_seit THEN
    RAISE EXCEPTION 'eintritt und mitglied_seit widersprechen sich'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER mitglied_seit_gleich BEFORE INSERT OR UPDATE ON mitglied
  FOR EACH ROW EXECUTE FUNCTION gleiches_datum();
