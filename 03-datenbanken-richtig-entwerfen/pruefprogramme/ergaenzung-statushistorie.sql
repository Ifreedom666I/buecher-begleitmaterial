-- Ergänzung zu Abschnitt 7.2.1: Präsenzstatus mit Verlauf, als eigenständiges Beispiel.
-- Braucht die Erweiterung btree_gist nicht (der Schlüssel wird als Bereich verglichen), aber das
-- GiST-Verfahren für Bereiche, das PostgreSQL mitbringt.
--
-- Fachliche Festlegung: Ein Stück muss BEI BEGINN der Ausleihe ausleihbar sein. Wird es während
-- einer laufenden Ausleihe zum Präsenzexemplar, bleibt die Ausleihe gültig. Soll die Regel für die
-- ganze Dauer gelten, ist eine andere Prüfung nötig.
CREATE TABLE stueck (
  stueck_id    int PRIMARY KEY,
  sperrversion bigint NOT NULL DEFAULT 0
);
CREATE TABLE stueck_status (
  stueck_id int NOT NULL REFERENCES stueck,
  status    text NOT NULL CHECK (status IN ('ausleihbar', 'praesenz')),
  gueltig   daterange NOT NULL CHECK (NOT isempty(gueltig)),
  EXCLUDE USING gist (int8range(stueck_id, stueck_id, '[]') WITH =, gueltig WITH &&)
);
CREATE TABLE leihgabe (
  leihgabe_id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  stueck_id   int NOT NULL REFERENCES stueck,
  von         date NOT NULL CHECK (isfinite(von)),
  rueckgabe   date CHECK (rueckgabe >= von)
);

-- Eine Prüfung für beide Seiten: Jede Ausleihe des Stücks beginnt in einem ausleihbaren Zeitraum.
-- Die Änderung der Zeile in stueck ordnet gleichzeitige Transaktionen je Stück.
CREATE FUNCTION pruefe_ausleihbarkeit() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE s int;
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.stueck_id <> NEW.stueck_id THEN
    RAISE EXCEPTION 'stueck_id wird nicht geändert' USING ERRCODE = 'check_violation';
  END IF;
  s := CASE WHEN TG_OP = 'DELETE' THEN OLD.stueck_id ELSE NEW.stueck_id END;
  UPDATE stueck SET sperrversion = sperrversion + 1 WHERE stueck_id = s;
  IF EXISTS (SELECT 1 FROM leihgabe l WHERE l.stueck_id = s AND NOT EXISTS (
        SELECT 1 FROM stueck_status z
        WHERE z.stueck_id = s AND z.status = 'ausleihbar' AND z.gueltig @> l.von)) THEN
    RAISE EXCEPTION 'Stück % war bei Beginn einer Ausleihe nicht ausleihbar', s
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;

-- Aufgeschoben bis COMMIT, damit ein Zeitraum in einer Transaktion geteilt werden kann.
CREATE CONSTRAINT TRIGGER leihgabe_ausleihbar
  AFTER INSERT OR UPDATE ON leihgabe
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION pruefe_ausleihbarkeit();
CREATE CONSTRAINT TRIGGER status_ausleihbar
  AFTER INSERT OR UPDATE OR DELETE ON stueck_status
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION pruefe_ausleihbarkeit();
