-- SQL-Listings aus anlage-ablauf.tex, Buch „Datenbanken richtig entwerfen“ (B.Eng. Arthur Hardy Kotsch),
-- Begleitpaket 1.1.0 vom 5.12.2026. Wortlaut und Reihenfolge wie gedruckt.
-- KEIN Skript zum Durchlaufen: Manche Listings setzen Tabellen oder Daten aus früheren Stellen
-- voraus, manche zeigen absichtlich Fehler oder verworfene Lösungen. Einzeln und mit dem Buch
-- daneben ausführen. Die Prüfprogramme zeigen, in welcher Umgebung ein Listing läuft.

-- ---- lst:anl-raum: Lösung zu Aufgabe 1: Räume, Gruppen, Buchungen
CREATE TABLE raum (
  raum_id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name    text NOT NULL UNIQUE
);
CREATE TABLE gruppe (
  gruppe_id      int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name           text NOT NULL UNIQUE,
  ansprechperson text NOT NULL,
  telefon        text NOT NULL
);
CREATE TABLE buchung (
  buchung_id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  raum_id    int NOT NULL REFERENCES raum,
  gruppe_id  int NOT NULL REFERENCES gruppe,
  beginn     timestamptz NOT NULL,
  ende       timestamptz NOT NULL,
  abgesagt   timestamptz,
  CHECK (ende > beginn),
  CHECK (isfinite(beginn) AND isfinite(ende)),
  EXCLUDE USING gist (int8range(raum_id, raum_id, '[]') WITH =,
                      tstzrange(beginn, ende) WITH &&)
    WHERE (abgesagt IS NULL)
);

-- ---- lst:anl-raum-frei: Freie Räume am 4. Dezember 2026 von 18 bis 20 Uhr
SELECT r.name
FROM raum r
WHERE NOT EXISTS (
  SELECT 1 FROM buchung b
  WHERE b.raum_id = r.raum_id
    AND b.abgesagt IS NULL
    AND tstzrange(b.beginn, b.ende)
        && tstzrange('2026-12-04 18:00', '2026-12-04 20:00'))
ORDER BY r.name;

-- ---- lst:anl-kurs: Lösung zu Aufgabe 2: Kurse, Teilnehmer, Anmeldungen
CREATE TABLE kurs (
  kurs_id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  titel   text NOT NULL,
  plaetze int  NOT NULL CHECK (plaetze > 0)
);
CREATE TABLE teilnehmer (
  teilnehmer_id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name          text NOT NULL,
  email         text NOT NULL
);
CREATE UNIQUE INDEX eine_adresse ON teilnehmer (lower(email));
CREATE TABLE anmeldung (
  anmeldung_id  int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kurs_id       int NOT NULL REFERENCES kurs,
  teilnehmer_id int NOT NULL REFERENCES teilnehmer,
  angemeldet    timestamptz NOT NULL DEFAULT now(),
  abgemeldet    timestamptz,
  CHECK (abgemeldet >= angemeldet)
);
CREATE UNIQUE INDEX eine_aktive_anmeldung
  ON anmeldung (kurs_id, teilnehmer_id) WHERE abgemeldet IS NULL;

CREATE FUNCTION platz_frei() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.abgemeldet IS NULL THEN
    UPDATE kurs SET plaetze = plaetze
      WHERE kurs_id = NEW.kurs_id;
    IF (SELECT count(*) FROM anmeldung
        WHERE kurs_id = NEW.kurs_id
          AND abgemeldet IS NULL
          AND anmeldung_id IS DISTINCT FROM NEW.anmeldung_id)
       >= (SELECT plaetze FROM kurs
           WHERE kurs_id = NEW.kurs_id) THEN
      RAISE EXCEPTION 'Kurs ist voll'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER anmeldung_plaetze
  BEFORE INSERT OR UPDATE OF kurs_id, abgemeldet ON anmeldung
  FOR EACH ROW EXECUTE FUNCTION platz_frei();

-- ---- lst:anl-kurs-frei: Freie Plätze je Kurs, auch ohne Anmeldung
SELECT k.titel,
       k.plaetze - count(a.anmeldung_id) AS frei
FROM kurs k
LEFT JOIN anmeldung a
  ON a.kurs_id = k.kurs_id AND a.abgemeldet IS NULL
GROUP BY k.kurs_id, k.titel, k.plaetze
ORDER BY k.titel;
