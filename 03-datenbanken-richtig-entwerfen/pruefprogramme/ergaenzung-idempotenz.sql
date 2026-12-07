-- Ergänzung zu Abschnitt 7.7 "Doppelt gesendete Anfragen": eine Ausleihe je Anfrage-Kennung,
-- als ganzer Vorgang. Setzt buecherei.sql voraus.
--
-- Anspruch, Ausleihe und Antwort entstehen in einer Transaktion (ein Aufruf der Funktion). Deshalb
-- gibt es keine bestätigte Zeile ohne Antwort und keine Spalte für einen Zwischenstand.
-- Die Kennung gilt je Mitglied (Geltungsbereich). Der Inhalt wird als jsonb verglichen, die
-- Reihenfolge der Felder spielt keine Rolle.
--
-- Grenzen: Wirkungen außerhalb der Datenbank (E-Mail, Zahlung) sind damit nicht abgesichert; dafür
-- braucht es etwa eine Ausgangstabelle (Outbox) und Empfänger, die Wiederholungen erkennen. Unter
-- REPEATABLE READ und SERIALIZABLE kann ein gleichzeitiger zweiter Aufruf mit 40001 abbrechen und
-- muss als ganze Transaktion wiederholt werden.
CREATE TABLE anfrage (
  mitglied_id int NOT NULL REFERENCES mitglied ON DELETE CASCADE,
  anfrage_id  uuid NOT NULL,
  inhalt      jsonb NOT NULL,
  antwort     jsonb,
  erstellt    timestamptz NOT NULL DEFAULT current_timestamp,
  PRIMARY KEY (mitglied_id, anfrage_id)
);

CREATE FUNCTION ausleihen_einmal(p_mitglied int, p_anfrage uuid, p_exemplar int, p_von date)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
  auftrag jsonb := jsonb_build_object('exemplar', p_exemplar, 'von', p_von);
  vorher  anfrage%ROWTYPE;
  neu     int;
  ergebnis jsonb;
BEGIN
  INSERT INTO anfrage (mitglied_id, anfrage_id, inhalt)
    VALUES (p_mitglied, p_anfrage, auftrag)
    ON CONFLICT (mitglied_id, anfrage_id) DO NOTHING;
  IF NOT FOUND THEN
    SELECT * INTO vorher FROM anfrage
      WHERE mitglied_id = p_mitglied AND anfrage_id = p_anfrage;
    IF vorher.inhalt <> auftrag THEN
      RAISE EXCEPTION 'Kennung schon für einen anderen Auftrag benutzt'
        USING ERRCODE = 'unique_violation';
    END IF;
    RETURN vorher.antwort;
  END IF;
  INSERT INTO ausleihe (exemplar_id, mitglied_id, von, faellig)
    VALUES (p_exemplar, p_mitglied, p_von, p_von + 28)
    RETURNING ausleihe_id INTO neu;
  ergebnis := jsonb_build_object('ausleihe_id', neu);
  UPDATE anfrage SET antwort = ergebnis
    WHERE mitglied_id = p_mitglied AND anfrage_id = p_anfrage;
  RETURN ergebnis;
END $$;

-- Aufbewahrung (angenommene Frist von 7 Tagen; ein Auftrag, der danach erneut kommt, wirkt erneut):
--   DELETE FROM anfrage WHERE erstellt < current_timestamp - INTERVAL '7 days';
