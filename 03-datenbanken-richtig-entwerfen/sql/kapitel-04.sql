-- SQL-Listings aus kapitel-04.tex, Buch „Datenbanken richtig entwerfen“ (B.Eng. Arthur Hardy Kotsch),
-- Begleitpaket 1.1.0 vom 5.12.2026. Wortlaut und Reihenfolge wie gedruckt.
-- KEIN Skript zum Durchlaufen: Manche Listings setzen Tabellen oder Daten aus früheren Stellen
-- voraus, manche zeigen absichtlich Fehler oder verworfene Lösungen. Einzeln und mit dem Buch
-- daneben ausführen. Die Prüfprogramme zeigen, in welcher Umgebung ein Listing läuft.

-- ---- lst:k04-werk: Werke, Personen und ihre Mitwirkung
CREATE TABLE werk (
  werk_id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  titel   text NOT NULL,
  isbn    text UNIQUE,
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

-- ---- lst:k04-verleih: Exemplare, Mitglieder, Ausleihen und Gebühren
CREATE TABLE exemplar (
  exemplar_id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  werk_id     int NOT NULL REFERENCES werk,
  signatur    text NOT NULL UNIQUE
);
CREATE TABLE mitglied (
  mitglied_id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name        text NOT NULL,
  anschrift   text NOT NULL,
  eintritt    date NOT NULL
);
CREATE TABLE ausleihe (
  ausleihe_id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  exemplar_id int  NOT NULL REFERENCES exemplar,
  mitglied_id int  NOT NULL REFERENCES mitglied,
  von         date NOT NULL,
  faellig     date NOT NULL,
  rueckgabe   date
);
CREATE TABLE gebuehr (
  gebuehr_id  int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ausleihe_id int NOT NULL REFERENCES ausleihe,
  betrag      numeric(8,2) NOT NULL,
  entstanden  date NOT NULL,
  bezahlt     date
);

-- ---- lst:k04-original: Die Vorlage einer Übersetzung
ALTER TABLE werk
  ADD COLUMN original_id int REFERENCES werk,
  ADD CONSTRAINT keine_selbstvorlage
    CHECK (original_id <> werk_id);

-- ---- lst:k04-frei: Exemplare im Regal, berechnet statt gespeichert
SELECT e.signatur
FROM exemplar e
WHERE NOT EXISTS (
  SELECT 1 FROM ausleihe a
  WHERE a.exemplar_id = e.exemplar_id AND a.rueckgabe IS NULL
)
ORDER BY e.signatur;

-- ---- lst:k04-notiz: Eine Notiz mit genau einem von zwei Zielen
CREATE TABLE notiz (
  notiz_id    int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  werk_id     int REFERENCES werk,
  exemplar_id int REFERENCES exemplar,
  inhalt      text NOT NULL,
  CHECK ((werk_id IS NULL) <> (exemplar_id IS NULL))
);

-- ---- lst:k04-vormerkung: Die Tabelle der Vormerkungen
CREATE TABLE vormerkung (
  vormerkung_id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  werk_id       int NOT NULL REFERENCES werk,
  mitglied_id   int NOT NULL REFERENCES mitglied,
  erfasst       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (werk_id, mitglied_id)
);
