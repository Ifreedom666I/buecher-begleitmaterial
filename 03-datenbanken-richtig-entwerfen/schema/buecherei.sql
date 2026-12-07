-- Lehrbeispiel Büchereiverwaltung: Referenzschema, auf dem die Prüfprogramme aufbauen.
-- Alle Personen und Daten sind erfunden. Frühere Kapitel zeigen Vorstufen davon.
-- Teil 1 enthält die Tabellen mit den einfachen Regeln, Teil 2 die Erweiterungen aus Kapitel 7.
-- Zusammen setzen beide die Regeln R1 bis R5 und S1 bis S5 durch, auch bei zwei gleichzeitigen
-- Sitzungen (Anlage "Das Schema der Bücherei auf einen Blick", Prüfungen E50 bis E54).
--
-- Regel  Mittel                                                          Code bei Verstoß
-- R1     partieller eindeutiger Index eine_offene_ausleihe               23505
-- R2     Trigger ausleihe_grenze, ändert die Zeile des Mitglieds         23514; 40001 (REPEATABLE
--                                                                        READ, SERIALIZABLE)
-- R3     Trigger ausleihe_frist, nur beim Einfügen                        23514
-- R4     Fremdschlüssel (exemplar_id, praesenz) statt über exemplar_id   23503, 23514
--        allein, dazu CHECK (NOT praesenz)
-- R5     vormerkung.werk_id verweist auf werk; keine Spalte für Exemplar (Aufbau)
-- S1     NOT NULL und Fremdschlüssel                                      23502, 23503
-- S2     CHECK (faellig >= von)                                           23514
-- S3     UNIQUE (signatur)                                                23505
-- S4     Fremdschlüssel ohne Kaskade (strenger: auch erledigte Ausleihen) 23503
-- S5     Ausschlussregel ausleihe_ohne_ueberschneidung über belegt       23P01
--
-- Festlegungen: Der Rückgabetag gehört nicht mehr zur Ausleihe, ein Anschluss am selben Tag ist
-- erlaubt. Eine Ausleihe mit von = rueckgabe belegt diesen Tag. R3 gilt nur beim Einfügen, eine
-- Verlängerung bleibt möglich. Ein Exemplar mit Ausleihen, auch erledigten, wird nicht zum
-- Präsenzexemplar. Datumswerte sind endlich (kein infinity), Beträge keine Sonderzahl NaN.
--
-- Geschrieben für PostgreSQL 19 (geprüft auch mit 16.16). Keine Erweiterung nötig: Die
-- Ausschlussregel vergleicht die Exemplarnummer als Bereich mit einem Element, dafür bringt GiST
-- die Operatorklasse selbst mit (Abschnitt 7.6). SQLite nimmt die Datei so nicht an: Es kennt weder
-- GENERATED ... AS IDENTITY noch btrim (dort heißt die Funktion trim), weder Bereichstypen noch
-- Ausschlussregeln, und es prüft Fremdschlüssel erst nach PRAGMA foreign_keys = ON (Abschnitt 12.1).

-- ==== Teil 1: Tabellen und einfache Regeln ====
CREATE TABLE werk (
  werk_id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  titel   text NOT NULL,
  isbn    text UNIQUE CHECK (isbn ~ '^97[89][0-9]{10}$'),
  jahr    int
);
CREATE TABLE person (
  person_id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name      text NOT NULL
);
CREATE TABLE werk_person (
  werk_id   int  NOT NULL REFERENCES werk,
  person_id int  NOT NULL REFERENCES person,
  rolle     text NOT NULL,
  PRIMARY KEY (werk_id, person_id, rolle)
);
CREATE TABLE exemplar (
  exemplar_id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  werk_id     int NOT NULL REFERENCES werk,
  signatur    text NOT NULL UNIQUE,
  praesenz    boolean NOT NULL DEFAULT false
);
CREATE TABLE mitglied (
  mitglied_id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name        text NOT NULL CHECK (btrim(name) <> ''),
  anschrift   text NOT NULL,
  eintritt    date NOT NULL CHECK (isfinite(eintritt))
);
CREATE TABLE ausleihe (
  ausleihe_id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  exemplar_id int  NOT NULL REFERENCES exemplar,
  mitglied_id int  NOT NULL REFERENCES mitglied,
  von         date NOT NULL,
  faellig     date NOT NULL,
  rueckgabe   date,
  CHECK (faellig >= von),
  CHECK (rueckgabe IS NULL OR rueckgabe >= von),
  CHECK (isfinite(von) AND isfinite(faellig)
         AND (rueckgabe IS NULL OR isfinite(rueckgabe)))
);
CREATE UNIQUE INDEX eine_offene_ausleihe ON ausleihe (exemplar_id) WHERE rueckgabe IS NULL;
CREATE TABLE vormerkung (
  vormerkung_id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  werk_id       int NOT NULL REFERENCES werk,
  mitglied_id   int NOT NULL REFERENCES mitglied,
  erfasst       timestamptz NOT NULL DEFAULT now() CHECK (isfinite(erfasst)),
  UNIQUE (werk_id, mitglied_id)
);
CREATE TABLE gebuehr (
  gebuehr_id  int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ausleihe_id int NOT NULL REFERENCES ausleihe,
  betrag      numeric(8,2) NOT NULL CHECK (betrag > 0 AND betrag <> 'NaN'),
  entstanden  date NOT NULL CHECK (isfinite(entstanden)),
  bezahlt     date CHECK (isfinite(bezahlt)),
  CHECK (bezahlt >= entstanden)
);

-- ==== Teil 2: Erweiterungen aus Kapitel 7 ====
-- Die Anweisungen stehen wörtlich in den Listings von Kapitel 7; das Prüfprogramm vergleicht sie.

-- R4 (Listing lst:k07-praesenz)
ALTER TABLE exemplar
  ADD UNIQUE (exemplar_id, praesenz);
ALTER TABLE ausleihe
  ADD COLUMN praesenz boolean NOT NULL DEFAULT false
    CONSTRAINT kein_praesenzexemplar CHECK (NOT praesenz),
  DROP CONSTRAINT ausleihe_exemplar_id_fkey,
  ADD CONSTRAINT ausleihe_exemplar_fkey
    FOREIGN KEY (exemplar_id, praesenz)
    REFERENCES exemplar (exemplar_id, praesenz);

-- R2 (Listing lst:k07-trigger)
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

-- R3 (Listing lst:k07-frist)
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

-- S5 (Listing lst:k07-belegt); nach dem Teilindex angelegt, damit eine zweite offene Ausleihe
-- weiter mit 23505 am Teilindex scheitert und nicht mit 23P01
ALTER TABLE ausleihe
  ADD COLUMN belegt daterange NOT NULL
    GENERATED ALWAYS AS (CASE WHEN rueckgabe <= von
      THEN daterange(von, von, '[]')
      ELSE daterange(von, rueckgabe) END) STORED,
  ADD CONSTRAINT ausleihe_ohne_ueberschneidung
    EXCLUDE USING gist (int8range(exemplar_id, exemplar_id, '[]') WITH =,
                        belegt WITH &&);
