// Funktionsproben und Ersatzformulierungen gegen einen echten Server.
//   node harness/alternativen.mjs --pgbin <bin> --version 16 --pglite <dist 0.6.1>
//        --arbeit <leerer Ordner> --ausgabe <Protokoll> [--port 55800]
// Teil 1 (Probe): nimmt der Server die jeweilige Schreibweise an? Ergebnis "ja" oder SQLSTATE.
// Teil 2 (Ersatz): Ersatzformulierungen mit Gegenbeispielen; jede läuft in einer frischen Datenbank.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { legeVorlageAn } from './vorlage.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url));
const wahl = {};
for (let i = 2; i < process.argv.length; i += 2) wahl[process.argv[i].slice(2)] = process.argv[i + 1];
const arbeit = path.resolve(wahl.arbeit);
const vorlage = path.join(arbeit, 'vorlage');
legeVorlageAn(path.resolve(wahl.pgbin), wahl.version, vorlage);
Object.assign(process.env, {
  PGBIN: path.resolve(wahl.pgbin), ECHT_PGLITE_DIR: path.resolve(wahl.pglite), KOMPAT_VORLAGE: vorlage,
  KOMPAT_INSTANZEN: path.join(arbeit, 'i'), KOMPAT_PORT: wahl.port || '55800',
});
const { PGlite } = await import('./pglite-ersatz/index.js');

const aus = [];
const sag = (z) => { console.log(z); aus.push(z); };
const eins = async (db, s) => Object.values((await db.query(s)).rows[0])[0];
const code = async (db, s) => {
  try { await db.exec(s); return 'angenommen'; } catch (e) { return e.code; }
};

const basis = await PGlite.create();
const version = await eins(basis, 'SHOW server_version');
const heute = new Date();
sag(`Funktionsproben und Ersatzformulierungen vom ${heute.getDate()}.${heute.getMonth() + 1}.${heute.getFullYear()}`);
sag(`PostgreSQL ${version.split(' ')[0]}; Node.js ${process.version}; ${os.type()} ${os.release()}, ${process.arch}`);
await basis.close();

// ---------------------------------------------------------------- Teil 1: Proben
const proben = [
  ['GENERATED ALWAYS AS IDENTITY', 'CREATE TABLE a (id int GENERATED ALWAYS AS IDENTITY)'],
  ['EXCLUDE USING gist mit btree_gist', "CREATE EXTENSION btree_gist; CREATE TABLE a (e int, z daterange, EXCLUDE USING gist (e WITH =, z WITH &&))"],
  ['NULLS NOT DISTINCT', 'CREATE TABLE a (m text UNIQUE NULLS NOT DISTINCT)'],
  ['MERGE', 'CREATE TABLE a (i int); MERGE INTO a USING (SELECT 1 AS i) q ON a.i = q.i WHEN NOT MATCHED THEN INSERT VALUES (q.i)'],
  ['security_invoker-Sicht', 'CREATE TABLE a (i int); CREATE VIEW v WITH (security_invoker = true) AS SELECT * FROM a'],
  ['Spalte GENERATED ... STORED', 'CREATE TABLE a (i int, j int GENERATED ALWAYS AS (i + 1) STORED)'],
  ['transaction_timeout', "SET transaction_timeout = '5s'"],
  ['uuid_extract_version()', 'SELECT uuid_extract_version(gen_random_uuid())'],
  ['MERGE ... RETURNING', 'CREATE TABLE a (i int); MERGE INTO a USING (SELECT 1 AS i) q ON a.i = q.i WHEN NOT MATCHED THEN INSERT VALUES (q.i) RETURNING merge_action()'],
  ['MAINTAIN-Recht', 'CREATE TABLE a (i int); CREATE ROLE r; GRANT MAINTAIN ON a TO r'],
  ['uuidv7()', 'SELECT uuidv7()'],
  ['uuidv4()', 'SELECT uuidv4()'],
  ['casefold()', "SELECT casefold('A')"],
  ['Kollation pg_unicode_fast', 'SELECT lower(\'A\' COLLATE pg_unicode_fast)'],
  ['WITHOUT OVERLAPS', 'CREATE EXTENSION btree_gist; CREATE TABLE a (e int, z daterange, UNIQUE (e, z WITHOUT OVERLAPS))'],
  ['PERIOD-Fremdschlüssel', 'CREATE EXTENSION btree_gist; CREATE TABLE a (e int, z daterange, UNIQUE (e, z WITHOUT OVERLAPS)); CREATE TABLE b (e int, z daterange, FOREIGN KEY (e, PERIOD z) REFERENCES a (e, PERIOD z))'],
  ['CHECK ... NOT ENFORCED', 'CREATE TABLE a (i int CHECK (i > 0) NOT ENFORCED)'],
  ['NOT NULL ... NOT VALID', 'CREATE TABLE a (i int); ALTER TABLE a ADD CONSTRAINT nn NOT NULL i NOT VALID'],
  ['Spalte GENERATED ... VIRTUAL', 'CREATE TABLE a (i int, j int GENERATED ALWAYS AS (i + 1) VIRTUAL)'],
  ['berechnete Spalte ohne STORED/VIRTUAL', 'CREATE TABLE a (i int, j int GENERATED ALWAYS AS (i + 1))'],
  ['OLD/NEW in RETURNING', 'CREATE TABLE a (i int); INSERT INTO a VALUES (1); UPDATE a SET i = 2 RETURNING old.i, new.i'],
  ['autovacuum_vacuum_max_threshold', 'SHOW autovacuum_vacuum_max_threshold'],
  ['ON CONFLICT DO SELECT', 'CREATE TABLE a (i int PRIMARY KEY); INSERT INTO a VALUES (1) ON CONFLICT (i) DO SELECT RETURNING i'],
  ['REPACK', 'CREATE TABLE a (i int); REPACK a'],
  ['COPY ... ON_ERROR ignore', "CREATE TABLE a (d date); COPY a FROM PROGRAM 'echo x' WITH (ON_ERROR ignore)"],
  ['COPY ... ON_ERROR set_null', "CREATE TABLE a (d date); COPY a FROM PROGRAM 'echo x' WITH (ON_ERROR set_null)"],
  ['pg_stat_statements-Modul vorhanden', 'CREATE EXTENSION pg_stat_statements'],
  ['SKIP LOCKED', 'CREATE TABLE a (i int); SELECT i FROM a FOR UPDATE SKIP LOCKED'],
  ['uuid_extract_timestamp() zu Version 7 (nicht NULL)', "DO $$ BEGIN ASSERT uuid_extract_timestamp('019535d9-3df7-79fb-b466-fa907fa17f9e') IS NOT NULL; END $$"],
  ['RESTRICT beim Löschen (Code 23001 oder 23503)', 'CREATE TABLE p (id int PRIMARY KEY); CREATE TABLE k (p int REFERENCES p ON DELETE RESTRICT); INSERT INTO p VALUES (1); INSERT INTO k VALUES (1); DELETE FROM p'],
  ['Wert all für log_connections', "ALTER SYSTEM SET log_connections = 'all'"],
  ['IGNORE NULLS', 'SELECT lag(x) IGNORE NULLS OVER () FROM (VALUES (1)) t(x)'],
];
sag('');
sag('PROBEN (Ergebnis: angenommen oder SQLSTATE)');
for (const [name, sql] of proben) {
  const db = await PGlite.create();
  let r;
  if (name === 'REPACK' || name === 'MERGE' || name.startsWith('Wert all')) { // nicht in einem mehrteiligen Aufruf (Transaktionsblock)
    const teile = sql.split('; ');
    if (teile.length > 1) await db.exec(teile.slice(0, -1).join('; '));
    r = await code(db, teile.at(-1));
  } else r = await code(db, sql);
  sag(`PROBE | ${name} | ${r}`);
  await db.close();
}

// ---------------------------------------------------------------- Teil 2: Ersatz
let gescheitert = 0;
const ersatz = async (nr, titel, tat) => {
  const db = await PGlite.create();
  try {
    await tat(db);
    sag(`${nr} bestanden: ${titel}`);
  } catch (e) {
    gescheitert += 1;
    sag(`${nr} gescheitert: ${titel}: ${e.code || ''} ${e.message.split('\n')[0]}`);
  }
  await db.close();
};
const ablehnen = async (db, sql, erwartet) => assert.equal(await code(db, sql), erwartet, sql);
// Wartet die zweite Sitzung auf eine Sperre?
const wartet = async (db) => {
  for (let i = 0; i < 100; i += 1) {
    if (Number(await eins(db, "SELECT count(*) FROM pg_stat_activity WHERE wait_event_type = 'Lock'")) > 0) return;
    await pause(30);
  }
  throw new Error('keine Sperrwartezeit beobachtet');
};

sag('');
sag('ERSATZFORMULIERUNGEN');

await ersatz('A1', 'statt WITHOUT OVERLAPS: EXCLUDE (btree_gist) und CHECK (NOT isempty)', async (db) => {
  await db.exec(`CREATE EXTENSION btree_gist;
    CREATE TABLE verleih (
      exemplar_id int NOT NULL, von date NOT NULL, rueckgabe date,
      zeitraum daterange NOT NULL GENERATED ALWAYS AS (daterange(von, rueckgabe)) STORED,
      CONSTRAINT verleih_nicht_leer CHECK (NOT isempty(daterange(von, rueckgabe))),
      CONSTRAINT verleih_ohne_ueberschneidung
        EXCLUDE USING gist (exemplar_id WITH =, zeitraum WITH &&))`);
  const neu = (e, v, r) => `INSERT INTO verleih (exemplar_id, von, rueckgabe) VALUES (${e}, '${v}', ${r ? `'${r}'` : 'NULL'})`;
  await db.exec(neu(1, '2026-11-02', '2026-11-09'));
  await ablehnen(db, neu(1, '2026-11-05', '2026-11-12'), '23P01');
  await db.exec(neu(1, '2026-11-09', null));
  await ablehnen(db, neu(1, '2026-12-01', '2026-12-02'), '23P01');
  await ablehnen(db, neu(2, '2026-11-02', '2026-11-02'), '23514');
  await db.exec(neu(2, '2026-11-02', '2026-11-03'));
});

const periode = `CREATE EXTENSION btree_gist;
  CREATE TABLE mitgliedschaft (
    mitglied_id int NOT NULL, gueltig daterange NOT NULL CHECK (NOT isempty(gueltig)),
    EXCLUDE USING gist (mitglied_id WITH =, gueltig WITH &&));
  CREATE TABLE leihe (
    leihe_id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    mitglied_id int NOT NULL, zeitraum daterange NOT NULL CHECK (NOT isempty(zeitraum)));
  CREATE FUNCTION leihe_gedeckt() RETURNS trigger LANGUAGE plpgsql AS $$
  BEGIN
    -- erst sperren, dann in einer neuen Anweisung prüfen (READ COMMITTED: neuer Schnappschuss)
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
      RAISE EXCEPTION 'Mitgliedschaft wird noch gebraucht' USING ERRCODE = 'foreign_key_violation';
    END IF;
    RETURN NULL;
  END $$;
  CREATE TRIGGER mitgliedschaft_noch_noetig AFTER UPDATE OR DELETE ON mitgliedschaft
    FOR EACH ROW EXECUTE FUNCTION mitgliedschaft_noch_noetig();
  INSERT INTO mitgliedschaft VALUES (1, '[2026-01-01,2026-07-01)'), (1, '[2026-07-01,2027-01-01)')`;
const leihe = (z) => `INSERT INTO leihe (mitglied_id, zeitraum) VALUES (1, '${z}')`;

await ersatz('A2', 'statt PERIOD-Fremdschlüssel: Trigger mit range_agg (ohne TRUNCATE; geprüft in READ COMMITTED)', async (db) => {
  await db.exec(periode);
  await db.exec(leihe('[2026-06-01,2026-08-01)'));
  await ablehnen(db, leihe('[2026-12-01,2027-02-01)'), '23503');
  await ablehnen(db, "INSERT INTO leihe (mitglied_id, zeitraum) VALUES (9, '[2026-06-01,2026-06-02)')", '23503');
  await ablehnen(db, "DELETE FROM mitgliedschaft WHERE gueltig = '[2026-07-01,2027-01-01)'", '23503');
  await ablehnen(db, "UPDATE mitgliedschaft SET gueltig = '[2026-07-01,2026-07-15)' WHERE lower(gueltig) = '2026-07-01'", '23503');
  await ablehnen(db, "UPDATE leihe SET zeitraum = '[2025-12-01,2026-02-01)'", '23503');
  await db.exec("DELETE FROM leihe; DELETE FROM mitgliedschaft WHERE lower(gueltig) = '2026-07-01'");
});

await ersatz('A3', 'wie A2 mit zwei Sitzungen: Löschen zuerst, Einfügen wartet und scheitert; umgekehrt scheitert das Löschen', async (db) => {
  await db.exec(periode);
  const b = await db.zweiteSitzung();
  const w = await db.zweiteSitzung();
  const loeschen = "DELETE FROM mitgliedschaft WHERE lower(gueltig) = '2026-07-01'";
  await db.exec(`BEGIN; ${loeschen}`);
  const p = code(b, leihe('[2026-08-01,2026-09-01)'));
  await wartet(w);
  await db.exec('COMMIT');
  assert.equal(await p, '23503');
  await db.exec("INSERT INTO mitgliedschaft VALUES (1, '[2026-07-01,2027-01-01)')");
  await db.exec(`BEGIN; ${leihe('[2026-08-01,2026-09-01)')}`);
  const q = code(b, loeschen);
  await wartet(w);
  await db.exec('COMMIT');
  assert.equal(await q, '23503');
  await b.trennen(); await w.trennen();
});

const uuid7 = `CREATE FUNCTION uuid7() RETURNS uuid LANGUAGE sql VOLATILE PARALLEL SAFE AS $$
  SELECT encode(
    set_bit(set_bit(
      overlay(uuid_send(gen_random_uuid())
        PLACING substring(int8send(floor(extract(epoch FROM clock_timestamp()) * 1000)::bigint) FROM 3)
        FROM 1 FOR 6),
      52, 1), 53, 1), 'hex')::uuid
$$`;
await ersatz('A4', 'statt uuidv7(): SQL-Funktion uuid7() (Version 7, Variante RFC, nach Millisekunden aufsteigend; innerhalb einer Millisekunde ungeordnet)', async (db) => {
  await db.exec(uuid7);
  const t = await eins(db, 'SELECT uuid7()::text');
  assert.match(t, /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  const ms = parseInt(t.replaceAll('-', '').slice(0, 12), 16);
  assert.ok(Math.abs(ms - Date.now()) < 60000);
  const folge = [];
  for (let i = 0; i < 30; i += 1) { folge.push(await eins(db, 'SELECT uuid7()::text')); await pause(3); }
  assert.deepEqual([...folge].sort(), folge);
  assert.equal(await eins(db, 'SELECT count(DISTINCT uuid7())::int FROM generate_series(1, 10000)'), 10000);
});

await ersatz('A5', 'statt uuidv4(): gen_random_uuid(); statt uuid_extract_version(): 15. Zeichen des Textes', async (db) => {
  assert.equal(await eins(db, 'SELECT substr(gen_random_uuid()::text, 15, 1)'), '4');
});

await ersatz('A6', 'statt NULLS NOT DISTINCT: zwei eindeutige Teilindizes (Spaltenpaar a NOT NULL, b nullbar)', async (db) => {
  await db.exec(`CREATE TABLE paar (a int NOT NULL, b int);
    CREATE UNIQUE INDEX ON paar (a, b) WHERE b IS NOT NULL;
    CREATE UNIQUE INDEX ON paar (a) WHERE b IS NULL`);
  await db.exec('INSERT INTO paar VALUES (1, NULL), (1, 2), (2, NULL)');
  await ablehnen(db, 'INSERT INTO paar VALUES (1, NULL)', '23505');
  await ablehnen(db, 'INSERT INTO paar VALUES (1, 2)', '23505');
});

await ersatz('A7', 'statt UNIQUE NULLS NOT DISTINCT auf einer Spalte: eindeutiger Index über (spalte IS NULL), coalesce(spalte, \'\')', async (db) => {
  await db.exec("CREATE TABLE p (mail text); CREATE UNIQUE INDEX ON p ((mail IS NULL), (coalesce(mail, '')))");
  await db.exec("INSERT INTO p VALUES (NULL), (''), ('a')");
  await ablehnen(db, 'INSERT INTO p VALUES (NULL)', '23505');
  await ablehnen(db, "INSERT INTO p VALUES ('')", '23505');
});

const anfrage = `CREATE TABLE auftrag (anfrage_id text PRIMARY KEY, nr int GENERATED ALWAYS AS IDENTITY);`;
const holen = [
  "INSERT INTO auftrag (anfrage_id) VALUES ('x') ON CONFLICT (anfrage_id) DO NOTHING RETURNING nr",
  "SELECT nr FROM auftrag WHERE anfrage_id = 'x'",
];
await ersatz('A8', 'statt ON CONFLICT DO SELECT: DO NOTHING RETURNING, bei leerem Ergebnis eigenes SELECT (READ COMMITTED)', async (db) => {
  await db.exec(anfrage);
  const erste = (await db.query(holen[0])).rows;
  assert.equal(erste.length, 1);
  assert.equal((await db.query(holen[0])).rows.length, 0);
  assert.equal(await eins(db, holen[1]), erste[0].nr);
});

await ersatz('A9', 'wie A8 mit zwei Sitzungen: der zweite wartet, fügt nichts ein und liest danach die Zeile des ersten', async (db) => {
  await db.exec(anfrage);
  const b = await db.zweiteSitzung();
  const w = await db.zweiteSitzung();
  await db.exec('BEGIN');
  const a = (await db.query(holen[0])).rows[0].nr;
  await b.exec('BEGIN');
  const p = b.query(holen[0]);
  await wartet(w);
  await db.exec('COMMIT');
  assert.equal((await p).rows.length, 0);
  assert.equal(await eins(b, holen[1]), a);
  await b.exec('COMMIT');
  await b.trennen(); await w.trennen();
});

await ersatz('A10', 'statt REPACK: VACUUM FULL bzw. CLUSTER (beide sperren ACCESS EXCLUSIVE) und REINDEX CONCURRENTLY (nur Indizes)', async (db) => {
  await db.exec("CREATE TABLE r (id int PRIMARY KEY, t text); INSERT INTO r SELECT g, repeat('x', 100) FROM generate_series(1, 20000) g");
  await db.exec('DELETE FROM r WHERE id % 10 <> 0');
  const gross = Number(await eins(db, "SELECT pg_relation_size('r')"));
  await db.exec('VACUUM FULL r');
  assert.ok(Number(await eins(db, "SELECT pg_relation_size('r')")) < gross / 5);
  await db.exec('CLUSTER r USING r_pkey');
  await db.exec('REINDEX TABLE CONCURRENTLY r');
  const w = await db.zweiteSitzung();
  await db.exec('BEGIN; CLUSTER r USING r_pkey');
  assert.equal(await code(w, "SET lock_timeout = '300ms'; SELECT count(*) FROM r"), '55P03');
  await db.exec('COMMIT');
  await w.trennen();
});

await ersatz('A11', 'statt virtueller berechneter Spalte: STORED-Spalte oder Sicht', async (db) => {
  await db.exec(`CREATE TABLE s (cent int, euro numeric GENERATED ALWAYS AS (cent / 100.0) STORED);
    INSERT INTO s (cent) VALUES (250);
    CREATE TABLE g (cent int); INSERT INTO g VALUES (250);
    CREATE VIEW g_euro AS SELECT g.*, cent / 100.0 AS euro FROM g`);
  assert.equal(Number(await eins(db, 'SELECT euro FROM s')), 2.5);
  assert.equal(Number(await eins(db, 'SELECT euro FROM g_euro')), 2.5);
  await db.exec('UPDATE g_euro SET cent = 300');
  assert.equal(Number(await eins(db, 'SELECT euro FROM g_euro')), 3);
});

await ersatz('A12', 'statt NOT NULL ... NOT VALID: CHECK NOT VALID, VALIDATE, SET NOT NULL, CHECK entfernen', async (db) => {
  await db.exec('CREATE TABLE a (i int); INSERT INTO a VALUES (NULL)');
  await db.exec('ALTER TABLE a ADD CONSTRAINT i_da CHECK (i IS NOT NULL) NOT VALID');
  await ablehnen(db, 'INSERT INTO a VALUES (NULL)', '23514');
  await ablehnen(db, 'ALTER TABLE a VALIDATE CONSTRAINT i_da', '23514');
  await db.exec('UPDATE a SET i = 1 WHERE i IS NULL');
  await db.exec('ALTER TABLE a VALIDATE CONSTRAINT i_da');
  await db.exec('ALTER TABLE a ALTER COLUMN i SET NOT NULL');
  await db.exec('ALTER TABLE a DROP CONSTRAINT i_da');
  await ablehnen(db, 'INSERT INTO a VALUES (NULL)', '23502');
});

await ersatz('A13', 'EXPLAIN: BUFFERS ausdrücklich angeben', async (db) => {
  await db.exec('CREATE TABLE a AS SELECT g FROM generate_series(1, 1000) g');
  const plan = (await db.query('EXPLAIN (ANALYZE, BUFFERS) SELECT * FROM a')).rows.map((z) => z['QUERY PLAN']).join('\n');
  assert.match(plan, /Buffers: /);
});

await ersatz('A14', 'statt transaction_timeout (nur annähernd): statement_timeout und idle_in_transaction_session_timeout begrenzen Einzelschritte, nicht die ganze Transaktion', async (db) => {
  await db.exec("SET statement_timeout = '200ms'");
  await ablehnen(db, 'SELECT pg_sleep(1)', '57014');
  // Gegenprobe: drei kurze Anweisungen überschreiten zusammen die Grenze und laufen trotzdem durch.
  await db.exec('BEGIN');
  for (let i = 0; i < 3; i += 1) await db.exec('SELECT pg_sleep(0.1)');
  await db.exec('COMMIT');
});

await ersatz('A15', 'statt casefold(): lower() mit ICU-Kollation; Abweichung: ß wird nicht zu ss', async (db) => {
  assert.equal(await eins(db, `SELECT lower('MÜLLER' COLLATE "und-x-icu")`), 'müller');
  assert.equal(await eins(db, `SELECT lower('Straße' COLLATE "und-x-icu")`), 'straße');
});

await ersatz('A16', 'statt COPY ... ON_ERROR ignore: Zwischentabelle mit Textspalten und pg_input_is_valid() (ab 16)', async (db) => {
  await db.exec(`CREATE TABLE roh (nr text, name text, eintritt text);
    INSERT INTO roh VALUES ('1', 'Ada Berg', '2026-01-05'), ('2', 'Ben Roth', '31.12.2025x'), ('3', 'Cem Kaya', '2026-02-30');
    CREATE TABLE neu (nr int, name text, eintritt date CHECK (eintritt > DATE '1900-01-01'))`);
  const uebernehmen = `INSERT INTO neu SELECT nr::int, name, eintritt::date FROM roh
    WHERE pg_input_is_valid(nr, 'integer') AND pg_input_is_valid(eintritt, 'date')`;
  await db.exec(uebernehmen);
  assert.equal(await eins(db, 'SELECT count(*)::int FROM neu'), 1);
  await db.exec("TRUNCATE roh, neu; INSERT INTO roh VALUES ('4', 'Dora Lin', '1890-01-01')");
  await ablehnen(db, uebernehmen, '23514');
});

await ersatz('A17', 'RESTRICT versionsunabhängig prüfen: Fehlerklasse 23, Code 23001 ab 18, davor 23503', async (db) => {
  const c = await code(db, `CREATE TABLE p (id int PRIMARY KEY); CREATE TABLE k (p int REFERENCES p ON DELETE RESTRICT);
    INSERT INTO p VALUES (1); INSERT INTO k VALUES (1); DELETE FROM p`);
  assert.equal(c, Number(wahl.version) >= 18 ? '23001' : '23503');
});

await ersatz('A18', 'statt COPY ... ON_ERROR set_null: Zwischentabelle und CASE mit pg_input_is_valid() (ab 16)', async (db) => {
  await db.exec(`CREATE TABLE roh (nr text, tag text);
    INSERT INTO roh VALUES ('1', '2026-02-30'), ('2', '2026-03-01');
    CREATE TABLE geburt (nr int PRIMARY KEY, tag date);
    INSERT INTO geburt SELECT nr::int, CASE WHEN pg_input_is_valid(tag, 'date') THEN tag::date END FROM roh`);
  assert.equal(await eins(db, 'SELECT count(*)::int FROM geburt'), 2);
  assert.equal(await eins(db, 'SELECT nr FROM geburt WHERE tag IS NULL'), 1);
});

await ersatz('A19', 'statt uuid_extract_timestamp() für Version 7: die ersten 48 Bit als Millisekunden lesen', async (db) => {
  const zeit = (u) => `to_timestamp(('x' || substr(replace(${u}::text, '-', ''), 1, 12))::bit(48)::bigint / 1000.0)`;
  const u = "'019535d9-3df7-79fb-b466-fa907fa17f9e'::uuid";
  assert.equal(await eins(db, `SELECT (extract(epoch FROM ${zeit(u)}) * 1000)::bigint::text`),
    String(parseInt('019535d93df7', 16)));
});

sag('');
sag(`Ersatzformulierungen gescheitert: ${gescheitert}`);
const ersetzen = [[arbeit, '<arbeit>'], [process.env.PGBIN, '<pgbin>'], [hier, '<harness>'],
  [os.homedir(), '<home>'], [os.userInfo().username, '<benutzer>']];
writeFileSync(path.resolve(wahl.ausgabe),
  ersetzen.reduce((t, [w, e]) => t.split(w).join(e).split(w.replaceAll('\\', '/')).join(e), aus.join('\n')) + '\n');
process.exitCode = gescheitert ? 1 : 0;
