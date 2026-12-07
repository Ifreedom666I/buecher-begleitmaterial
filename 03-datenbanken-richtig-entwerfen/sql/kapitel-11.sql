-- SQL-Listings aus kapitel-11.tex, Buch „Datenbanken richtig entwerfen“ (B.Eng. Arthur Hardy Kotsch),
-- Begleitpaket 1.1.0 vom 5.12.2026. Wortlaut und Reihenfolge wie gedruckt.
-- KEIN Skript zum Durchlaufen: Manche Listings setzen Tabellen oder Daten aus früheren Stellen
-- voraus, manche zeigen absichtlich Fehler oder verworfene Lösungen. Einzeln und mit dem Buch
-- daneben ausführen. Die Prüfprogramme zeigen, in welcher Umgebung ein Listing läuft.
-- Nicht als SQL ausgezeichnet und deshalb nur in listings/kapitel-11.tex: lst:k11-dump, lst:k11-injektion, lst:k11-tls

-- ---- lst:k11-summe: Zeilenzahl und Prüfsumme einer Tabelle
SELECT count(*),
       md5(coalesce(string_agg(x::text, E'\n' ORDER BY x::text), ''))
FROM ausleihe x;

-- ---- lst:k11-rechte: Rechte für Programm und Bericht
CREATE ROLE bib_besitzer NOLOGIN;
CREATE ROLE bib_programm LOGIN;
CREATE ROLE bib_bericht  LOGIN;
ALTER TABLE mitglied OWNER TO bib_besitzer; -- ebenso die übrigen

GRANT SELECT ON werk, person, werk_person, exemplar TO bib_programm;
GRANT SELECT, INSERT, UPDATE ON mitglied, ausleihe, gebuehr
  TO bib_programm;
GRANT SELECT, INSERT, UPDATE, DELETE ON vormerkung TO bib_programm;
GRANT SELECT (mitglied_id, name) ON mitglied TO bib_bericht;

-- ---- lst:k11-rls: Jedes Mitglied sieht nur seine Ausleihen
ALTER TABLE ausleihe ENABLE ROW LEVEL SECURITY;

CREATE ROLE bib_portal LOGIN;
GRANT SELECT ON ausleihe TO bib_portal;

CREATE POLICY eigene ON ausleihe FOR SELECT TO bib_portal
  USING (mitglied_id = nullif(
    current_setting('buecherei.mitglied', true), '')::int);

CREATE POLICY alles ON ausleihe TO bib_programm
  USING (true) WITH CHECK (true);

-- ---- lst:k11-dynamisch: Dynamisches SQL mit Liste, format und USING
CREATE FUNCTION zaehle_name(tabelle text, wert text)
RETURNS bigint LANGUAGE plpgsql AS $$
DECLARE n bigint;
BEGIN
  IF tabelle NOT IN ('mitglied', 'person') THEN
    RAISE EXCEPTION 'Tabelle % ist nicht vorgesehen', tabelle;
  END IF;
  EXECUTE format('SELECT count(*) FROM %I WHERE name = $1', tabelle)
    INTO n USING wert;
  RETURN n;
END $$;

-- ---- lst:k11-protokoll: Änderungsprotokoll für die Ausleihen
CREATE TABLE aenderung (
  aenderung_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  zeitpunkt timestamptz NOT NULL DEFAULT clock_timestamp(),
  anmeldung text NOT NULL DEFAULT session_user,
  vorgang   text NOT NULL,
  schluessel int NOT NULL,
  vorher jsonb, nachher jsonb);

CREATE FUNCTION protokolliere() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  INSERT INTO public.aenderung (vorgang, schluessel, vorher, nachher)
  VALUES (TG_OP,
    CASE WHEN TG_OP = 'DELETE' THEN OLD.ausleihe_id
         ELSE NEW.ausleihe_id END,
    CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END,
    CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END);
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION protokolliere() FROM PUBLIC;

CREATE TRIGGER ausleihe_protokoll
  AFTER INSERT OR UPDATE OR DELETE ON ausleihe
  FOR EACH ROW EXECUTE FUNCTION protokolliere();

-- ---- lst:k11-frist: Abgelaufene Ausleihen zählen und löschen
CREATE TABLE IF NOT EXISTS ausleih_statistik (
  monat date, werk_id int REFERENCES werk, anzahl int NOT NULL,
  PRIMARY KEY (monat, werk_id));

BEGIN;
DELETE FROM gebuehr z USING ausleihe a
WHERE z.ausleihe_id = a.ausleihe_id
  AND a.rueckgabe < current_date - 180
  AND NOT EXISTS (SELECT 1 FROM gebuehr o
      WHERE o.ausleihe_id = a.ausleihe_id AND o.bezahlt IS NULL);

WITH weg AS (
  DELETE FROM ausleihe a
  WHERE a.rueckgabe < current_date - 180
    AND NOT EXISTS (SELECT 1 FROM gebuehr g
        WHERE g.ausleihe_id = a.ausleihe_id)
  RETURNING a.exemplar_id, a.von)
INSERT INTO ausleih_statistik (monat, werk_id, anzahl)
SELECT date_trunc('month', w.von)::date, e.werk_id, count(*)
FROM weg w JOIN exemplar e USING (exemplar_id)
GROUP BY 1, 2
ON CONFLICT (monat, werk_id) DO UPDATE
  SET anzahl = ausleih_statistik.anzahl + EXCLUDED.anzahl;
COMMIT;

-- ---- lst:k11-loeschkonto: Eigenes Konto für den Löschlauf bei Zeilenschutz
CREATE ROLE bib_loeschlauf LOGIN;
GRANT SELECT, DELETE ON ausleihe, gebuehr TO bib_loeschlauf;
GRANT SELECT ON exemplar TO bib_loeschlauf;
GRANT SELECT, INSERT, UPDATE ON ausleih_statistik TO bib_loeschlauf;
CREATE POLICY loeschlauf ON ausleihe TO bib_loeschlauf
  USING (rueckgabe < current_date - 180);
