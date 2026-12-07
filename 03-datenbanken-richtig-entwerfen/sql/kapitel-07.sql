-- SQL-Listings aus kapitel-07.tex, Buch „Datenbanken richtig entwerfen“ (B.Eng. Arthur Hardy Kotsch),
-- Begleitpaket 1.2.0 vom 7.12.2026. Wortlaut und Reihenfolge wie gedruckt.
-- KEIN Skript zum Durchlaufen: Manche Listings setzen Tabellen oder Daten aus früheren Stellen
-- voraus, manche zeigen absichtlich Fehler oder verworfene Lösungen. Einzeln und mit dem Buch
-- daneben ausführen. Die Prüfprogramme zeigen, in welcher Umgebung ein Listing läuft.
-- Nicht als SQL ausgezeichnet und deshalb nur in listings/kapitel-07.tex: lst:k07-wiederholen

-- ---- lst:k07-praesenz: Präsenzexemplare lassen sich nicht verleihen
ALTER TABLE exemplar
  ADD UNIQUE (exemplar_id, praesenz);
ALTER TABLE ausleihe
  ADD COLUMN praesenz boolean NOT NULL DEFAULT false
    CONSTRAINT kein_praesenzexemplar CHECK (NOT praesenz),
  DROP CONSTRAINT ausleihe_exemplar_id_fkey,
  ADD CONSTRAINT ausleihe_exemplar_fkey
    FOREIGN KEY (exemplar_id, praesenz)
    REFERENCES exemplar (exemplar_id, praesenz);

-- ---- lst:k07-anonym: Verworfen: den Verweis beim Löschen leeren
CREATE TABLE ausleihe (
  ausleihe_id int PRIMARY KEY,
  mitglied_id int REFERENCES mitglied ON DELETE SET NULL,
  rueckgabe   date,
  CONSTRAINT offen_braucht_mitglied
    CHECK (rueckgabe IS NOT NULL OR mitglied_id IS NOT NULL));

-- ---- lst:k07-teil: Eindeutig nur unter den offenen Ausleihen
CREATE UNIQUE INDEX eine_offene_ausleihe
  ON ausleihe (exemplar_id) WHERE rueckgabe IS NULL;

-- ---- lst:k07-excl: Ausschlussregel über Exemplar und Zeitraum
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE TABLE belegung (
  exemplar_id int NOT NULL,
  zeitraum    daterange NOT NULL,
  CONSTRAINT keine_ueberschneidung
    EXCLUDE USING gist (exemplar_id WITH =, zeitraum WITH &&));

-- ---- lst:k07-trigger: Höchstens fünf offene Ausleihen je Mitglied
ALTER TABLE mitglied
  ADD COLUMN sperrversion bigint NOT NULL DEFAULT 0;
COMMENT ON COLUMN mitglied.sperrversion IS
  'Zweck: gleichzeitige Ausleihen ordnen (R2)';

CREATE FUNCTION hoechstens_fuenf() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.rueckgabe IS NULL THEN
    UPDATE mitglied SET sperrversion = sperrversion + 1
      WHERE mitglied_id = NEW.mitglied_id;
    IF (SELECT count(*) FROM ausleihe
        WHERE mitglied_id = NEW.mitglied_id
          AND rueckgabe IS NULL
          AND ausleihe_id IS DISTINCT FROM NEW.ausleihe_id) >= 5 THEN
      RAISE EXCEPTION 'schon fünf offene Ausleihen'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER ausleihe_grenze
  BEFORE INSERT OR UPDATE OF mitglied_id, rueckgabe ON ausleihe
  FOR EACH ROW EXECUTE FUNCTION hoechstens_fuenf();

-- ---- lst:k07-frist: Frist bei Beginn: 28 Tage
CREATE FUNCTION frist_bei_beginn() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.faellig <> NEW.von + 28 THEN
    RAISE EXCEPTION 'Frist bei Beginn: 28 Tage'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER ausleihe_frist
  BEFORE INSERT ON ausleihe
  FOR EACH ROW EXECUTE FUNCTION frist_bei_beginn();

-- ---- lst:k07-overlaps: Zeitraum als berechnete Spalte (ab PostgreSQL 18)
CREATE TABLE verleih (
  exemplar_id int  NOT NULL,
  von         date NOT NULL,
  rueckgabe   date,
  zeitraum    daterange
    GENERATED ALWAYS AS (daterange(von, rueckgabe)) STORED,
  CONSTRAINT verleih_ohne_ueberschneidung
    UNIQUE (exemplar_id, zeitraum WITHOUT OVERLAPS));

-- ---- lst:k07-belegt: Überschneidungen im Schema der Bücherei
ALTER TABLE ausleihe
  ADD COLUMN belegt daterange NOT NULL
    GENERATED ALWAYS AS (CASE WHEN rueckgabe <= von
      THEN daterange(von, von, '[]')
      ELSE daterange(von, rueckgabe) END) STORED,
  ADD CONSTRAINT ausleihe_ohne_ueberschneidung
    EXCLUDE USING gist (int8range(exemplar_id, exemplar_id, '[]') WITH =,
                        belegt WITH &&);

-- ---- lst:k07-version: Ändern nur, wenn der Stand noch stimmt
UPDATE ausleihe SET faellig = $1, version = version + 1
WHERE ausleihe_id = $2 AND version = $3;
-- 1 Zeile: gespeichert. 0 Zeilen: neu lesen.

-- ---- lst:k07-anfrage: Eine Anfrage nur einmal wirken lassen
CREATE TABLE anfrage (
  anfrage_id  uuid PRIMARY KEY,
  inhalt      text NOT NULL,
  ausleihe_id int REFERENCES ausleihe);

BEGIN;
INSERT INTO anfrage (anfrage_id, inhalt) VALUES ($1, $2)
  ON CONFLICT (anfrage_id) DO NOTHING;
-- 0 Zeilen: vorhandene Antwort lesen, sonst:
-- Ausleihe eintragen und in anfrage vermerken
COMMIT;
