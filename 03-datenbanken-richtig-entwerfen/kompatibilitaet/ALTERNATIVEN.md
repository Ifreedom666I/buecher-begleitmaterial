# Ersatzformulierungen für ältere Versionen

Stand 5.12.2026. Jede Formulierung ist mit PostgreSQL 16.16, 17.12, 18.7 und 19.0 ausgeführt
(Programm `harness/alternativen.mjs`, Protokolle `protokolle/alternativen-<version>.txt`). Unter
Versionen vor 16 ist nichts davon geprüft. Die Prüfnummern A1 bis A19 stehen so in den Protokollen.

Keine Formulierung ist dem Original in allem gleich. Die Spalte „Unterschied“ nennt, was fehlt.

| Nr. | Fehlende Funktion | ab Version | Ersatz | Unterschied |
|---|---|---|---|---|
| A1 | `WITHOUT OVERLAPS` | 18 | `EXCLUDE USING gist` und `CHECK (NOT isempty(…))` | kein Schlüssel im Sinn von `UNIQUE`; kein `PERIOD`-Fremdschlüssel darauf möglich |
| A2, A3 | Fremdschlüssel mit `PERIOD` | 18 | Trigger mit `range_agg` auf beiden Tabellen | kein `TRUNCATE`-Schutz; nur in `READ COMMITTED` geprüft |
| A4 | `uuidv7()` | 18 | SQL-Funktion `uuid7()` | innerhalb einer Millisekunde keine Reihenfolge |
| A5 | `uuidv4()` (18), `uuid_extract_version()` (17) | 18 / 17 | `gen_random_uuid()`; 15. Zeichen des Textes | – |
| A6, A7 | `NULLS NOT DISTINCT` | 15 | Teilindizes bzw. Ausdrucksindex | kein Ziel für Fremdschlüssel; `ON CONFLICT` muss den Index passend benennen (nicht geprüft) |
| A8, A9 | `ON CONFLICT DO SELECT` | 19 | `DO NOTHING RETURNING`, dann `SELECT` | zwei Anweisungen; keine Zeilensperre wie bei `DO SELECT FOR UPDATE` |
| A10 | `REPACK` | 19 | `VACUUM FULL`, `CLUSTER`, `REINDEX … CONCURRENTLY` | kein Neuschreiben der Tabelle ohne lange `ACCESS EXCLUSIVE`-Sperre |
| A11 | virtuelle berechnete Spalte | 18 | `STORED`-Spalte oder Sicht | `STORED` belegt Platz |
| A12 | `NOT NULL … NOT VALID` | 18 | `CHECK … NOT VALID`, `VALIDATE`, `SET NOT NULL` | vier Schritte statt zwei |
| A13 | `BUFFERS` als Vorgabe von `EXPLAIN ANALYZE` | 18 | `BUFFERS` angeben | – |
| A14 | `transaction_timeout` | 17 | `statement_timeout`, `idle_in_transaction_session_timeout` | begrenzt Einzelschritte, nicht die Dauer der Transaktion |
| A15 | `casefold()` | 18 | `lower()` mit ICU-Kollation | `ß` bleibt `ß` |
| A16 | `COPY … ON_ERROR ignore` | 17 | Zwischentabelle mit Textspalten, `pg_input_is_valid()` | zwei Schritte; die Prüffunktion gibt es erst ab 16 |
| A17 | SQLSTATE 23001 bei `RESTRICT` | 18 | Programm behandelt 23001 und 23503 gleich | vor 18 nicht am Code von `NO ACTION` zu unterscheiden |
| A18 | `COPY … ON_ERROR set_null` | 19 | Zwischentabelle, `CASE WHEN pg_input_is_valid(…)` | zwei Schritte |
| A19 | `uuid_extract_timestamp()` für Version 7 | 18 | erste 48 Bit als Millisekunden lesen | gilt nur für Version 7; Version wird nicht geprüft |

`NULLS NOT DISTINCT` kennen alle vier getesteten Versionen. A6 und A7 sind für Server bis Version 14
gedacht, an solchen aber nicht ausgeführt.

Ohne Ersatz: `CHECK … NOT ENFORCED` (18). Vor 18 lässt man die Bedingung weg und dokumentiert sie mit
`COMMENT`; `NOT VALID` ist kein Ersatz, weil neue Zeilen geprüft werden. `REPACK (CONCURRENTLY)` hat in
den getesteten Versionen kein Gegenstück im Kern. Erweiterungen wie `pg_repack` sind nicht geprüft.
Skip Scan (18) ersetzt ein Index, dessen erste Spalte zur Bedingung passt.

## A1: statt WITHOUT OVERLAPS

```sql
CREATE EXTENSION btree_gist;
CREATE TABLE verleih (
  exemplar_id int  NOT NULL,
  von         date NOT NULL,
  rueckgabe   date,
  zeitraum    daterange NOT NULL
    GENERATED ALWAYS AS (daterange(von, rueckgabe)) STORED,
  CONSTRAINT verleih_nicht_leer CHECK (NOT isempty(daterange(von, rueckgabe))),
  CONSTRAINT verleih_ohne_ueberschneidung
    EXCLUDE USING gist (exemplar_id WITH =, zeitraum WITH &&));
```

Überlappung ergibt 23P01, ein leerer Zeitraum 23514, der Anschluss am Rückgabetag ist erlaubt.

## A2: statt Fremdschlüssel mit PERIOD

Verwiesene Tabelle mit Ausschlussregel, verweisende Tabelle mit zwei Triggern:

```sql
CREATE FUNCTION leihe_gedeckt() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- erst sperren, dann in einer neuen Anweisung prüfen
  PERFORM 1 FROM mitgliedschaft m
    WHERE m.mitglied_id = NEW.mitglied_id AND m.gueltig && NEW.zeitraum FOR SHARE;
  IF NOT coalesce((SELECT NEW.zeitraum <@ range_agg(m.gueltig) FROM mitgliedschaft m
                   WHERE m.mitglied_id = NEW.mitglied_id), false) THEN
    RAISE EXCEPTION 'Zeitraum nicht durch eine Mitgliedschaft gedeckt'
      USING ERRCODE = 'foreign_key_violation';
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER leihe_gedeckt AFTER INSERT OR UPDATE ON leihe
  FOR EACH ROW EXECUTE FUNCTION leihe_gedeckt();

CREATE FUNCTION mitgliedschaft_noch_noetig() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM leihe l WHERE l.mitglied_id = OLD.mitglied_id
      AND NOT coalesce((SELECT l.zeitraum <@ range_agg(m.gueltig) FROM mitgliedschaft m
                        WHERE m.mitglied_id = l.mitglied_id), false)) THEN
    RAISE EXCEPTION 'Mitgliedschaft wird noch gebraucht'
      USING ERRCODE = 'foreign_key_violation';
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER mitgliedschaft_noch_noetig AFTER UPDATE OR DELETE ON mitgliedschaft
  FOR EACH ROW EXECUTE FUNCTION mitgliedschaft_noch_noetig();
```

A3 prüft beide Reihenfolgen mit zwei Sitzungen in `READ COMMITTED`: Die zweite Sitzung wartet auf die
erste und scheitert danach mit 23503. Für `REPEATABLE READ` und `SERIALIZABLE` ist nichts geprüft.

## A4: statt uuidv7()

```sql
CREATE FUNCTION uuid7() RETURNS uuid LANGUAGE sql VOLATILE PARALLEL SAFE AS $$
  SELECT encode(
    set_bit(set_bit(
      overlay(uuid_send(gen_random_uuid())
        PLACING substring(int8send(floor(extract(epoch FROM clock_timestamp()) * 1000)::bigint) FROM 3)
        FROM 1 FOR 6),
      52, 1), 53, 1), 'hex')::uuid
$$;
```

Geprüft sind Versions- und Variantenbits, die Zeit in den ersten 48 Bit, die aufsteigende Folge bei
mindestens 3 ms Abstand und 10 000 verschiedene Werte. `uuidv7()` rechnet laut Handbuch zusätzlich Bruchteile einer Millisekunde ein,
`uuid7()` nicht. Die Indexgrößen aus Kapitel 5 sind mit `uuid7()`
nicht gemessen.

## A6, A7: statt NULLS NOT DISTINCT

```sql
-- zwei Spalten, b darf NULL sein
CREATE UNIQUE INDEX ON paar (a, b) WHERE b IS NOT NULL;
CREATE UNIQUE INDEX ON paar (a) WHERE b IS NULL;

-- eine Textspalte; NULL und '' bleiben verschieden
CREATE UNIQUE INDEX ON p ((mail IS NULL), (coalesce(mail, '')));
```

## A8, A9: statt ON CONFLICT DO SELECT

```sql
INSERT INTO auftrag (anfrage_id) VALUES ('x')
  ON CONFLICT (anfrage_id) DO NOTHING RETURNING nr;
-- nur wenn keine Zeile zurückkam, als eigene Anweisung:
SELECT nr FROM auftrag WHERE anfrage_id = 'x';
```

In `READ COMMITTED` sieht das `SELECT` die inzwischen festgeschriebene Zeile der anderen Sitzung (A9).
Wird die Zeile zwischen beiden Anweisungen gelöscht, bleibt das Ergebnis leer; das Programm muss dann
von vorn beginnen (nicht geprüft). Listing `lst:k07-anfrage` kommt ohne `DO SELECT` aus.

## A10: statt REPACK

```sql
VACUUM FULL r;                  -- schreibt neu, sperrt ACCESS EXCLUSIVE
CLUSTER r USING r_pkey;         -- schreibt sortiert neu, sperrt ebenso
REINDEX TABLE CONCURRENTLY r;   -- nur die Indizes
```

Geprüft: Die Tabelle schrumpft nach `VACUUM FULL` auf weniger als ein Fünftel; während `CLUSTER`
scheitert ein `SELECT` einer zweiten Sitzung mit `lock_timeout` (55P03).

## A11, A12

```sql
-- statt VIRTUAL
CREATE TABLE s (cent int, euro numeric GENERATED ALWAYS AS (cent / 100.0) STORED);
CREATE VIEW g_euro AS SELECT g.*, cent / 100.0 AS euro FROM g;

-- statt NOT NULL ... NOT VALID
ALTER TABLE a ADD CONSTRAINT i_da CHECK (i IS NOT NULL) NOT VALID;
ALTER TABLE a VALIDATE CONSTRAINT i_da;      -- nach dem Bereinigen
ALTER TABLE a ALTER COLUMN i SET NOT NULL;
ALTER TABLE a DROP CONSTRAINT i_da;
```

## A16: statt COPY ... ON_ERROR ignore

```sql
CREATE TABLE roh (nr text, name text, eintritt text);  -- Ziel von COPY
INSERT INTO neu
  SELECT nr::int, name, eintritt::date FROM roh
  WHERE pg_input_is_valid(nr, 'integer') AND pg_input_is_valid(eintritt, 'date');
```

Geprüft: Von drei Zeilen mit zwei ungültigen Datumsangaben kommt eine an. Eine verletzte
`CHECK`-Bedingung bricht die ganze Anweisung mit 23514 ab. Gefüllt wurde `roh` im Test mit `INSERT`,
nicht mit `COPY`.

## A17: SQLSTATE bei RESTRICT

Das Löschen einer mit `ON DELETE RESTRICT` verwiesenen Zeile meldet unter 16 und 17 den Code 23503,
unter 18 und 19 den Code 23001. Ein Programm, das beide Codes als „Zeile wird noch verwendet“
behandelt, läuft auf allen vier Versionen.

## A18: statt COPY ... ON_ERROR set_null

```sql
INSERT INTO geburt
  SELECT nr::int, CASE WHEN pg_input_is_valid(tag, 'date') THEN tag::date END
  FROM roh;
```

## A19: Zeit aus einer UUIDv7 vor Version 18

```sql
SELECT to_timestamp(('x' || substr(replace(u::text, '-', ''), 1, 12))::bit(48)::bigint / 1000.0);
```

Unter 17 liefert `uuid_extract_timestamp()` für eine UUIDv7 `NULL` (Probe in den Protokollen), unter 16
gibt es die Funktion nicht.

