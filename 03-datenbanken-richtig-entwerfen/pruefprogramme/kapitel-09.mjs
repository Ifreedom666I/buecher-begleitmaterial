// Prüfprogramm zu Kapitel 9. Aufruf im Ordner manuskript:
//   node pruefprogramme/kapitel-09.mjs
// Teil 1 (G1 bis G19, G30 bis G32, G35 bis G38, G40): PostgreSQL 19 (PGlite) und SQLite (node:sqlite).
// Teil 2 (G20 bis G29, G33, G34, G39, G41): eigener Wegwerf-Server mit PostgreSQL 19; G20 bis G29
//   messen auch Zeiten (Zahlen im Kapitel aus dem Messlauf in kapitel-09-ausgabe.txt).
// Messverfahren: je Reihe 3 verworfene Aufwärmläufe, dann 15 gewertete Läufe (warmer Cache);
//   ausgegeben werden Median, Quartile, kleinster und größter Wert und die Zahl der Ausreißer
//   (außerhalb des 1,5-fachen Quartilsabstands). Ein kalter Cache wird nicht gemessen.
//   PGBIN  Ordner mit initdb und pg_ctl (Vorgabe: Windows-Standardpfad von PostgreSQL 19)
//   PGTMP  Ordner für den Wegwerf-Cluster (Vorgabe: Temp-Ordner)
//   PGPORT_TEST  freier Port auf 127.0.0.1 (Vorgabe: 54309)
//   MESS_WH       Zahl der gewerteten Läufe je Reihe (Vorgabe: 15)
//   MESS_MAXLAST  vor jeder Messreihe warten, bis die CPU-Last des Rechners in Prozent darunter
//                 liegt (Vorgabe: 100 = nicht warten; höchstens 10 Minuten je Reihe)
//   MESSDATEN     Ordner für die Rohdaten als CSV (Vorgabe: keine Dateien)
// Messwerte hängen vom Rechner ab; die Prüfungen verlangen nur die Richtung.
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const { PGlite } = await (await import('./umgebung.mjs')).ladePGlite();
// Gemessen wird mit Teil 1 von buecherei.sql (Tabellen und einfache Regeln). Die Erweiterungen aus
// Kapitel 7 (Trigger für R2 und R3, Präsenzspalte, Ausschlussregel mit GiST-Index) kosten beim
// Schreiben zusätzlich und verbreitern ausleihe; sie sind hier bewusst nicht Gegenstand der Messung.
const schema = readFileSync(new URL('./buecherei.sql', import.meta.url), 'utf8')
  .split('-- ==== Teil 2')[0];
const ok = (nr, text) => console.log(`${nr} bestanden: ${text}`);
const info = (text) => console.log(`   ${text}`);

// ---- Testdaten --------------------------------------------------------------
// Feste Rechenregeln statt Zufall: jeder Lauf erzeugt dieselben Zeilen.
// n = Zahl der Ausleihen; die letzten 3000 sind offen (höchstens eine je Exemplar).
const daten = (n) => `
INSERT INTO werk (titel, isbn, jahr)
  SELECT 'Werk ' || g, '978' || lpad(g::text, 10, '0'), 1950 + g % 77 FROM generate_series(1, 20000) g;
INSERT INTO person (name) SELECT 'Person ' || g FROM generate_series(1, 8000) g;
INSERT INTO werk_person (werk_id, person_id, rolle)
  SELECT g, 1 + g % 8000, 'Text' FROM generate_series(1, 20000) g;
INSERT INTO exemplar (werk_id, signatur)
  SELECT 1 + (g * 7) % 20000, 'S-' || g FROM generate_series(1, 30000) g;
INSERT INTO mitglied (name, anschrift, eintritt)
  SELECT 'Mitglied ' || g, 'Gasse ' || g, DATE '2015-01-01' + g % 3000
  FROM generate_series(1, 5000) g;
INSERT INTO ausleihe (exemplar_id, mitglied_id, von, faellig, rueckgabe)
  SELECT 1 + g % 30000,
         1 + ((g * 7919::bigint) % 5000)::int,
         v, v + 28,
         CASE WHEN g > ${n} - 3000 THEN NULL ELSE v + 1 + g % 40 END
  FROM (SELECT g, DATE '2016-01-01' + (g * 3980::bigint / ${n})::int AS v
        FROM generate_series(1, ${n}) g) s;
`;

// ============================ Teil 1: PostgreSQL 19 =========================
const pg = await PGlite.create();
const q = async (sql, p) => (await pg.query(sql, p)).rows;
const plan = async (sql, opt = 'COSTS OFF') =>
  (await q(`EXPLAIN (${opt}) ${sql}`)).map((z) => z['QUERY PLAN']).join('\n');
const eins = async (sql) => Object.values((await q(sql))[0])[0];

const v19 = await eins('SELECT version()');
const lite = new DatabaseSync(':memory:');
console.log(`${v19.split(' ').slice(0, 2).join(' ')} (PGlite), SQLite ${
  lite.prepare('SELECT sqlite_version() v').get().v}, Node ${process.versions.node}`);

await pg.exec(schema);
await pg.exec(daten(100000));
await pg.exec('ANALYZE');
const frage = 'SELECT * FROM ausleihe WHERE mitglied_id = 4711';

const p1 = await plan(frage, 'ANALYZE, TIMING OFF');
assert.match(p1, /Seq Scan on ausleihe/);
assert.match(p1, /Rows Removed by Filter: 99980/);
assert.match(p1, /cost=\d+\.\d+\.\.\d+\.\d+ rows=\d+ width=\d+/);
assert.match(p1, /actual rows=20(\.00)? loops=1/);
assert.match(p1, /Buffers: shared/);
ok('G1', 'Seq Scan mit Schätzung (cost, rows, width), Ist-Zeilen, Filter und Buffers');
info(p1.replace(/\n/g, '\n   '));

const anzahl = () => eins('SELECT count(*)::int FROM gebuehr');
await pg.exec(`INSERT INTO gebuehr (ausleihe_id, betrag, entstanden)
  SELECT g, 1.50, DATE '2026-11-01' FROM generate_series(1, 100) g`);
await plan('DELETE FROM gebuehr', 'COSTS OFF');
assert.equal(await anzahl(), 100);
await pg.exec('BEGIN');
await plan('DELETE FROM gebuehr', 'ANALYZE');
assert.equal(await anzahl(), 0);
await pg.exec('ROLLBACK');
assert.equal(await anzahl(), 100);
// Listing lst:k09-rollback wörtlich
await pg.exec('UPDATE gebuehr SET bezahlt = entstanden WHERE ausleihe_id <= 40');
await pg.exec(`BEGIN;
EXPLAIN (ANALYZE, BUFFERS)
DELETE FROM gebuehr WHERE bezahlt IS NOT NULL;
ROLLBACK;`);
assert.equal(await anzahl(), 100);
ok('G2', 'EXPLAIN löscht nichts, EXPLAIN ANALYZE DELETE löscht; ROLLBACK stellt wieder her');

const schleife = await plan(`SELECT * FROM mitglied m JOIN ausleihe a USING (mitglied_id)
  WHERE m.mitglied_id <= 3`, 'ANALYZE, TIMING OFF');
await pg.exec('CREATE INDEX probe ON ausleihe (mitglied_id)');
const schleife2 = await plan(`SELECT * FROM mitglied m JOIN LATERAL
  (SELECT * FROM ausleihe a WHERE a.mitglied_id = m.mitglied_id OFFSET 0) a ON true
  WHERE m.mitglied_id <= 3`, 'ANALYZE, TIMING OFF');
assert.match(schleife, /Join/);
assert.match(schleife2, /Index Scan[^\n]*actual rows=20(\.00)? loops=3/);
assert.match(schleife2, /Index Searches: 3/);
await pg.exec('DROP INDEX probe');
ok('G3', 'innerer Knoten mit loops=3; Zeilen stehen je Durchlauf');

// veraltete Statistik
await pg.exec(`CREATE TABLE meldung (id int, status text) WITH (autovacuum_enabled = false);
  INSERT INTO meldung SELECT g, 'erledigt' FROM generate_series(1, 10000) g;
  ANALYZE meldung;
  INSERT INTO meldung SELECT g, 'offen' FROM generate_series(1, 90000) g;`);
const schaetz = async () => {
  const j = JSON.parse(JSON.stringify((await q(
    "EXPLAIN (ANALYZE, FORMAT JSON) SELECT * FROM meldung WHERE status = 'offen'"))[0]['QUERY PLAN']));
  return [j[0].Plan['Plan Rows'], j[0].Plan['Actual Rows']];
};
const [alt, ist] = await schaetz();
await pg.exec('ANALYZE meldung');
const [neu] = await schaetz();
assert.equal(ist, 90000);
assert.ok(alt < 1000 && neu > 80000);
ok('G4', `Schätzung vor ANALYZE ${alt}, danach ${neu}, tatsächlich ${ist} Zeilen`);

await pg.exec('CREATE INDEX ausleihe_mitglied_von ON ausleihe (mitglied_id, von)');
await pg.exec('ANALYZE ausleihe');
const p5 = await plan(frage);
assert.match(p5, /ausleihe_mitglied_von/);
ok('G5', 'mit Index auf (mitglied_id, von) wird der Index benutzt');
info(p5.replace(/\n/g, '\n   '));

assert.match(await plan(`SELECT * FROM ausleihe WHERE mitglied_id = 4711 ORDER BY von`),
  /Index|Bitmap/);
const sortiert = await plan(`SELECT * FROM ausleihe WHERE mitglied_id = 4711
  ORDER BY von DESC LIMIT 5`);
assert.match(sortiert, /Index Scan Backward/);
assert.doesNotMatch(sortiert, /Sort/);
ok('G6', 'ORDER BY von DESC LIMIT 5 ohne Sortierschritt (Index rückwärts)');

const viel = await plan('SELECT * FROM ausleihe WHERE mitglied_id > 10');
assert.match(viel, /Seq Scan/);
ok('G7', 'für fast alle Zeilen bleibt es beim Seq Scan trotz Index');

await pg.exec('CREATE INDEX von_mitglied ON ausleihe (von, mitglied_id)');
await pg.exec('DROP INDEX ausleihe_mitglied_von');
await pg.exec('ANALYZE ausleihe');
const uebersprung = await plan(frage, 'ANALYZE, TIMING OFF');
assert.match(uebersprung, /Seq Scan/);
await pg.exec('DROP INDEX von_mitglied');
await pg.exec(`CREATE TABLE s (x int, y int);
  INSERT INTO s SELECT g % 4, g FROM generate_series(1, 100000) g;
  CREATE INDEX s_xy ON s (x, y);`);
await pg.exec('VACUUM ANALYZE s');
const skip = await plan('SELECT * FROM s WHERE y = 7700', 'ANALYZE, TIMING OFF');
assert.match(skip, /s_xy/);
assert.match(skip, /Index Searches: [2-9]/);
ok('G8', 'nur zweite Spalte: bei vielen Werten der ersten Seq Scan, bei vier Werten Skip Scan');
info(skip.replace(/\n/g, '\n   '));

await pg.exec(`CREATE INDEX offen_faellig ON ausleihe (faellig) WHERE rueckgabe IS NULL;
  ANALYZE ausleihe`);
const teil = await plan(`SELECT * FROM ausleihe
  WHERE rueckgabe IS NULL AND faellig < DATE '2026-11-01'`);
const ohne = await plan(`SELECT * FROM ausleihe WHERE faellig < DATE '2016-02-01'`);
assert.match(teil, /offen_faellig/);
assert.doesNotMatch(ohne, /offen_faellig/);
ok('G9', 'Teilindex nur, wenn die Bedingung der Abfrage seine Bedingung einschließt');

// Teilindex und Parameter: der allgemeine Plan kennt den Wert nicht
await pg.exec(`CREATE TABLE auftrag (id int, status text);
  INSERT INTO auftrag SELECT g, CASE WHEN g % 100 = 0 THEN 'offen' ELSE 'fertig' END
    FROM generate_series(1, 10000) g;
  CREATE INDEX auftrag_offen ON auftrag (id) WHERE status = 'offen';
  ANALYZE auftrag;
  PREPARE nach_status(text) AS SELECT * FROM auftrag WHERE status = $1;
  SET enable_seqscan = off;
  SET plan_cache_mode = force_custom_plan`);
assert.match(await plan("EXECUTE nach_status('offen')"), /auftrag_offen/);
await pg.exec('SET plan_cache_mode = force_generic_plan');
assert.doesNotMatch(await plan("EXECUTE nach_status('offen')"), /auftrag_offen/);
await pg.exec(`RESET plan_cache_mode; RESET enable_seqscan; DEALLOCATE nach_status;
  DROP TABLE auftrag`);
ok('G40', 'Teilindex: mit bekanntem Wert benutzbar, im allgemeinen Plan mit Parameter nicht');

await pg.exec('CREATE INDEX m_name ON mitglied (name); ANALYZE mitglied; SET enable_seqscan = off');
assert.match(await plan(`SELECT * FROM mitglied WHERE name = 'Mitglied 7'`), /m_name/);
assert.doesNotMatch(await plan(`SELECT * FROM mitglied WHERE lower(name) = 'mitglied 7'`), /m_name/);
await pg.exec('CREATE INDEX m_klein ON mitglied (lower(name)); ANALYZE mitglied');
assert.match(await plan(`SELECT * FROM mitglied WHERE lower(name) = 'mitglied 7'`), /m_klein/);
await pg.exec('RESET enable_seqscan');
ok('G10', 'lower(name) braucht einen eigenen Ausdrucksindex');

await pg.exec('CREATE INDEX am ON ausleihe (mitglied_id) INCLUDE (von)');
await pg.exec('VACUUM ANALYZE ausleihe');
const deckt = await plan('SELECT von FROM ausleihe WHERE mitglied_id = 4711', 'ANALYZE, TIMING OFF');
assert.match(deckt, /Index Only Scan/);
assert.match(deckt, /Heap Fetches: 0/);
await pg.exec('DROP INDEX am');
ok('G11', 'Index Only Scan nach VACUUM mit Heap Fetches: 0');

const fk = await q(`SELECT indexdef FROM pg_indexes
  WHERE tablename = 'gebuehr' AND indexname <> 'gebuehr_pkey'`);
assert.equal(fk.length, 0);
assert.equal(await eins(`SELECT count(*)::int FROM pg_constraint
  WHERE conrelid = 'gebuehr'::regclass AND contype = 'f'`), 1);
ok('G12', 'Fremdschlüssel gebuehr.ausleihe_id hat von selbst keinen Index');

// Zeilenversionen
await pg.exec(`CREATE TABLE zaehler (id int PRIMARY KEY, stand int)
  WITH (autovacuum_enabled = false);
  INSERT INTO zaehler VALUES (1, 0)`);
const version = () => q('SELECT ctid::text AS ctid, xmin::text AS xmin, stand FROM zaehler');
const [a] = await version();
await pg.exec('UPDATE zaehler SET stand = 1');
const [b] = await version();
assert.notEqual(a.ctid, b.ctid);
assert.notEqual(a.xmin, b.xmin);
ok('G13', `UPDATE erzeugt eine neue Zeilenversion: ctid ${a.ctid} -> ${b.ctid}`);

await pg.exec(`CREATE TABLE block (id int, t text) WITH (autovacuum_enabled = false);
  INSERT INTO block SELECT g, repeat('x', 100) FROM generate_series(1, 10000) g`);
const gross = () => eins("SELECT pg_relation_size('block')::int");
const g0 = await gross();
await pg.exec('UPDATE block SET id = id');
const g1 = await gross();
await pg.exec('VACUUM block');
const g2 = await gross();
await pg.exec('UPDATE block SET id = id');
const g3 = await gross();
assert.ok(g1 >= 1.9 * g0);
assert.ok(g2 >= 0.95 * g1);
assert.ok(g3 <= 1.05 * g2);
ok('G14', `Größe in KiB: geladen ${g0 / 1024}, nach UPDATE ${g1 / 1024}, nach VACUUM ${
  g2 / 1024}, nach weiterem UPDATE ${g3 / 1024}`);

assert.equal(await eins("SELECT setting FROM pg_settings WHERE name = 'max_connections'") > 0, true);
const aus = await q(`SELECT name, setting FROM pg_settings WHERE name IN
  ('idle_in_transaction_session_timeout', 'transaction_timeout')`);
assert.deepEqual(aus.map((z) => z.setting), ['0', '0']);
ok('G15', 'Zeitgrenzen für offene Transaktionen sind in der Vorgabe abgeschaltet (0)');

const stat = await q(`SELECT indexrelname, idx_scan FROM pg_stat_user_indexes
  WHERE relname = 'mitglied'`);
assert.ok(stat.length >= 2 && stat.every((z) => 'idx_scan' in z));
ok('G16', 'pg_stat_user_indexes führt je Index einen Zähler idx_scan');

await assert.rejects(pg.exec('BEGIN; CREATE INDEX CONCURRENTLY k ON mitglied (eintritt)'),
  /cannot run inside a transaction block/);
await pg.exec('ROLLBACK');
ok('G17', 'CREATE INDEX CONCURRENTLY läuft nicht in einem Transaktionsblock');

// Suchmuster, mehrere Indizes, Verbundarten, Vorgaben
await pg.exec('CREATE INDEX m_muster ON mitglied (name text_pattern_ops); ANALYZE mitglied');
await pg.exec('SET enable_seqscan = off');
const anfang = await plan(`SELECT * FROM mitglied WHERE name LIKE 'Mitglied 12%'`);
const ende = await plan(`SELECT * FROM mitglied WHERE name LIKE '%12'`);
assert.match(anfang, /Index Cond/);
assert.doesNotMatch(ende, /Index Cond/);
await pg.exec('RESET enable_seqscan');
ok('G35', "LIKE 'Mitglied 12%' grenzt im Index ein, LIKE '%12' nicht");

await pg.exec(`CREATE INDEX o1 ON ausleihe (mitglied_id);
  CREATE INDEX o2 ON ausleihe (exemplar_id); ANALYZE ausleihe`);
const oder = await plan('SELECT * FROM ausleihe WHERE mitglied_id = 4711 OR exemplar_id = 17');
assert.match(oder, /BitmapOr/);
assert.match(oder, /on o1/);
assert.match(oder, /on o2/);
ok('G36', 'OR über zwei Spalten: zwei Indizes werden mit BitmapOr zusammengeführt');

const verbund = (w) => plan(`SELECT * FROM mitglied m JOIN ausleihe a USING (mitglied_id) ${w}`);
const wenig = await verbund('WHERE m.mitglied_id = 4711');
const alle = await verbund('');
assert.match(wenig, /Nested Loop/);
assert.match(alle, /Hash Join|Merge Join/);
await pg.exec('DROP INDEX o1; DROP INDEX o2; DROP INDEX m_muster');
ok('G37', `Verbund: ein Mitglied -> Nested Loop, alle Mitglieder -> ${
  alle.match(/Hash Join|Merge Join/)[0]}`);

const vorgabe = async (n) => eins(`SELECT boot_val FROM pg_settings WHERE name = '${n}'`);
assert.equal(await vorgabe('autovacuum_vacuum_threshold'), '50');
assert.equal(Number(await vorgabe('autovacuum_vacuum_scale_factor')), 0.2);
assert.equal(await vorgabe('log_min_duration_statement'), '-1');
assert.equal(50 + 0.2 * 500000, 100050);
assert.equal(50 + 0.2 * 2000000, 400050);
assert.ok(Number(await vorgabe('autovacuum_vacuum_max_threshold')) > 400050);
ok('G38', 'Vorgaben: Autovacuum ab 50 + 0,2 mal Zeilen (500000 Zeilen: 100050); Protokoll langsamer Anweisungen aus');

// Fremdschlüsselspalten ohne ganzen Index, der mit ihnen beginnt (Listing im Buch)
const OHNE_INDEX = `
SELECT c.conrelid::regclass::text AS tabelle, a.attname AS spalte
FROM pg_constraint c
JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
WHERE c.contype = 'f' AND NOT EXISTS (
  SELECT 1 FROM pg_index i WHERE i.indrelid = c.conrelid
    AND i.indkey[0] = c.conkey[1] AND i.indpred IS NULL
    AND i.indisvalid)
ORDER BY 1, 2`;
const frisch = await PGlite.create();
await frisch.exec(schema);
const ohneIndex = (await frisch.query(OHNE_INDEX)).rows.map((z) => `${z.tabelle}.${z.spalte}`);
// Listing lst:k09-fk wörtlich (ohne ::text, daher nur als Menge verglichen)
const listing = (await frisch.query(OHNE_INDEX.replace('c.conrelid::regclass::text',
  'c.conrelid::regclass'))).rows;
assert.equal(listing.length, 6);
assert.deepEqual(ohneIndex, ['ausleihe.exemplar_id', 'ausleihe.mitglied_id',
  'exemplar.werk_id', 'gebuehr.ausleihe_id', 'vormerkung.mitglied_id', 'werk_person.person_id']);
// Gegenprobe: ein ganzer Index mit der Spalte vorn nimmt sie aus der Liste, ein Teilindex nicht
await frisch.exec(`CREATE INDEX probe_ganz ON exemplar (werk_id);
  CREATE INDEX probe_teil ON vormerkung (mitglied_id) WHERE mitglied_id > 100`);
const danach = (await frisch.query(OHNE_INDEX)).rows.map((z) => `${z.tabelle}.${z.spalte}`);
assert.deepEqual(danach, ohneIndex.filter((s) => s !== 'exemplar.werk_id'));
await frisch.exec('DROP INDEX probe_ganz; DROP INDEX probe_teil');
ok('G30', `Fremdschlüssel ohne ganzen Index: ${ohneIndex.join(', ')}; ganzer Index zählt, Teilindex nicht`);

// Aufgaben am Kapitelende
await frisch.exec(daten(100000));
await frisch.exec(`INSERT INTO gebuehr (ausleihe_id, betrag, entstanden, bezahlt)
  SELECT g * 5, 1.50, DATE '2026-11-01', CASE WHEN g % 10 <> 8 THEN DATE '2026-11-15' END
  FROM generate_series(1, 20000) g`);
await frisch.exec('ANALYZE');
const plan2 = async (sql) => (await frisch.query(`EXPLAIN (ANALYZE, TIMING OFF) ${sql}`))
  .rows.map((z) => z['QUERY PLAN']).join('\n');
// berührte Seiten des obersten Knotens: Treffer im Speicher plus gelesene
const seiten = (t) => {
  const m = t.match(/Buffers: shared hit=(\d+)(?: read=(\d+))?/);
  return Number(m[1]) + Number(m[2] ?? 0);
};
await frisch.exec(`CREATE INDEX a2 ON ausleihe (mitglied_id, faellig)
  WHERE rueckgabe IS NULL`);
const l2 = await plan2(`SELECT * FROM ausleihe
  WHERE mitglied_id = 4711 AND rueckgabe IS NULL ORDER BY faellig`);
assert.match(l2, /using a2/);
assert.doesNotMatch(l2, /Sort/);
ok('G31', 'Aufgabe 2: Teilindex (mitglied_id, faellig) liefert ohne Sortierschritt');
await frisch.exec('DROP INDEX a2');
const konto = `SELECT sum(g.betrag) FROM gebuehr g JOIN ausleihe a USING (ausleihe_id)
  WHERE a.mitglied_id = 4711 AND g.bezahlt IS NULL`;
const k0 = await plan2(konto);
const w0 = (await frisch.query(konto)).rows[0].sum;
assert.equal(w0, '30.00'); // das Mitglied hat wirklich offene Gebühren
await frisch.exec('CREATE INDEX ON ausleihe (mitglied_id)');
await frisch.exec('CREATE INDEX ON gebuehr (ausleihe_id) WHERE bezahlt IS NULL');
await frisch.exec('ANALYZE');
const k1 = await plan2(konto);
assert.equal((await frisch.query(konto)).rows[0].sum, w0);
assert.match(k0, /Seq Scan on ausleihe/);
assert.doesNotMatch(k1, /Seq Scan on ausleihe/);
assert.ok(seiten(k1) * 3 < seiten(k0));
ok('G32', `Abschlussaufgabe: gleiches Ergebnis, ${seiten(k0)} Seiten vorher, ${seiten(k1)} nachher`);
info(k1.replace(/\n/g, '\n   '));
await frisch.close();
await pg.close();

// ---- SQLite -----------------------------------------------------------------
lite.exec(`CREATE TABLE ausleihe (id INTEGER PRIMARY KEY, mitglied_id INT, von TEXT,
  rueckgabe TEXT)`);
const eqp = (s) => lite.prepare(`EXPLAIN QUERY PLAN ${s}`).all().map((z) => z.detail).join(' | ');
const s0 = eqp('SELECT * FROM ausleihe WHERE mitglied_id = 7');
lite.exec('CREATE INDEX i ON ausleihe (mitglied_id, von)');
const s1 = eqp('SELECT * FROM ausleihe WHERE mitglied_id = 7');
const s2 = eqp('SELECT von FROM ausleihe WHERE mitglied_id = 7');
const s3 = eqp("SELECT * FROM ausleihe WHERE von = '2026-01-01'");
assert.match(s0, /SCAN/);
assert.match(s1, /SEARCH .*USING INDEX i/);
assert.match(s2, /COVERING INDEX i/);
assert.match(s3, /^SCAN/);
ok('G18', `SQLite: ${s0} / ${s1} / ${s2} / nur zweite Spalte: ${s3}`);

lite.exec('CREATE INDEX offen ON ausleihe (von) WHERE rueckgabe IS NULL');
assert.match(eqp("SELECT * FROM ausleihe WHERE rueckgabe IS NULL AND von < '2026'"), /offen/);
assert.doesNotMatch(eqp("SELECT * FROM ausleihe WHERE von < '2026'"), /offen/);
lite.exec(`CREATE TABLE gebuehr (id INTEGER PRIMARY KEY,
  ausleihe_id INT REFERENCES ausleihe)`);
assert.equal(lite.prepare("PRAGMA index_list('gebuehr')").all().length, 0);
ok('G19', 'SQLite: Teilindex wie oben; Fremdschlüssel ohne automatischen Index');
lite.close();

// ============================ Teil 2: Messungen =============================
const bin = process.env.PGBIN ?? 'C:/Program Files/PostgreSQL/19/bin';
const exe = (n) => path.join(bin, process.platform === 'win32' ? `${n}.exe` : n);
if (!existsSync(exe('initdb'))) {
  (await import('./umgebung.mjs')).ueberspringe(['G20', 'G21', 'G22', 'G23', 'G24', 'G25', 'G26', 'G27', 'G28', 'G29', 'G33', 'G34', 'G39', 'G41'], 'Teil 2 braucht einen Server; kein initdb gefunden (PGBIN)');
  await new Promise((r) => setTimeout(r, 200));
  process.exit();
}
const dir = path.join(process.env.PGTMP ?? os.tmpdir(), 'buch-kapitel09');
const port = Number(process.env.PGPORT_TEST ?? 54309);
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
const datadir = path.join(dir, 'data');
const lauf = (n, args) => {
  const r = spawnSync(exe(n), args, { stdio: 'ignore' });
  assert.equal(r.status, 0, `${n} schlug fehl`);
};
lauf('initdb', ['-D', datadir, '-U', 'postgres', '--auth=trust', '-E', 'UTF8', '--locale=C']);
lauf('pg_ctl', ['-D', datadir, '-l', path.join(dir, 'server.log'), '-w', '-o',
  `-p ${port} -c listen_addresses=127.0.0.1 -c max_connections=20`, 'start']);

// Kleinster Client für das Protokoll 3.0 (nur Trust-Anmeldung, einfache Abfrage).
class Verbindung {
  static async auf() {
    const v = new Verbindung();
    v.puffer = Buffer.alloc(0);
    v.sock = net.connect(port, '127.0.0.1');
    v.sock.setNoDelay(true);
    v.sock.on('data', (d) => { v.puffer = Buffer.concat([v.puffer, d]); v.lesen(); });
    v.sock.on('error', (e) => v.warten?.nein(e));
    const kopf = Buffer.from('user\0postgres\0database\0postgres\0\0');
    const start = Buffer.alloc(8);
    start.writeInt32BE(8 + kopf.length, 0);
    start.writeInt32BE(196608, 4);
    const fertig = v.antwort();
    v.sock.write(Buffer.concat([start, kopf]));
    await fertig;
    return v;
  }
  antwort() {
    this.erg = { zeilen: [], hinweise: [], fehler: null };
    return new Promise((ja, nein) => { this.warten = { ja, nein }; });
  }
  lesen() {
    while (this.puffer.length >= 5) {
      const typ = String.fromCharCode(this.puffer[0]);
      const len = this.puffer.readInt32BE(1);
      if (this.puffer.length < len + 1) return;
      const inhalt = this.puffer.subarray(5, len + 1);
      this.puffer = this.puffer.subarray(len + 1);
      if (typ === 'D') {
        const z = [];
        let o = 2;
        for (let i = 0; i < inhalt.readInt16BE(0); i++) {
          const l = inhalt.readInt32BE(o); o += 4;
          z.push(l < 0 ? null : inhalt.toString('utf8', o, o + l));
          if (l > 0) o += l;
        }
        this.erg.zeilen.push(z);
      } else if (typ === 'E' || typ === 'N') {
        const text = inhalt.toString('utf8').split('\0').find((f) => f[0] === 'M')?.slice(1);
        if (typ === 'E') this.erg.fehler = text; else this.erg.hinweise.push(text);
      } else if (typ === 'Z') {
        const { ja, nein } = this.warten;
        if (this.erg.fehler) nein(new Error(this.erg.fehler)); else ja(this.erg);
      }
    }
    // Fehler beim Verbindungsaufbau: der Server schließt ohne 'Z'.
    if (this.erg.fehler && /clients|slots/.test(this.erg.fehler)) {
      this.warten.nein(new Error(this.erg.fehler));
    }
  }
  frage(sql) {
    const t = Buffer.from(`${sql}\0`);
    const kopf = Buffer.alloc(5);
    kopf.write('Q', 0);
    kopf.writeInt32BE(4 + t.length, 1);
    const fertig = this.antwort();
    this.sock.write(Buffer.concat([kopf, t]));
    return fertig;
  }
  async wert(sql) { return (await this.frage(sql)).zeilen[0][0]; }
  zu() { this.sock.end(Buffer.from([88, 0, 0, 0, 4])); }
}

// ---- Messhilfen ------------------------------------------------------------
const WH = Number(process.env.MESS_WH ?? 15);   // gewertete Läufe je Reihe
const AUF = 3;                                   // verworfene Aufwärmläufe davor
const MAXLAST = Number(process.env.MESS_MAXLAST ?? 100);
const roh = [];     // eine Zeile je Einzelmessung
const lasten = [];  // CPU-Last des Rechners vor jeder Messreihe
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const cpuLast = async (dauer = 2000) => {
  const lies = () => os.cpus().reduce((s, k) => [s[0] + k.times.idle,
    s[1] + Object.values(k.times).reduce((x, y) => x + y, 0)], [0, 0]);
  const vor = lies();
  await pause(dauer);
  const nach = lies();
  return 100 * (1 - (nach[0] - vor[0]) / (nach[1] - vor[1]));
};
const ruhe = async (reihe) => {
  const bis = Date.now() + 600000;
  let l = await cpuLast();
  while (l > MAXLAST && Date.now() < bis) { await pause(5000); l = await cpuLast(); }
  lasten.push([reihe, l]);
  return l;
};
// Lauf i (ab 0): die ersten AUF sind Aufwärmläufe und zählen nicht.
const merke = (reihe, variante, parameter, i, wert, einheit = 'ms') => roh.push([reihe, variante,
  parameter, i < AUF ? 'aufwaermen' : 'gewertet', i + 1, wert, einheit]);
const quantil = (s, p) => {
  const h = (s.length - 1) * p;
  const u = Math.floor(h);
  return s[u] + (h - u) * ((s[u + 1] ?? s[u]) - s[u]);
};
const kennwerte = (werte) => {
  const s = [...werte].sort((x, y) => x - y);
  const q1 = quantil(s, 0.25);
  const q3 = quantil(s, 0.75);
  const weit = 1.5 * (q3 - q1);
  return { median: quantil(s, 0.5), q1, q3, min: s[0], max: s.at(-1), n: s.length,
    aus: s.filter((v) => v < q1 - weit || v > q3 + weit).length };
};
const median = (werte) => kennwerte(werte).median;
const streu = (werte, st = 3) => {
  const k = kennwerte(werte);
  return `Median ${k.median.toFixed(st)} ms (Q1 ${k.q1.toFixed(st)}, Q3 ${k.q3.toFixed(st)}, `
    + `min ${k.min.toFixed(st)}, max ${k.max.toFixed(st)}, n=${k.n}, Ausreißer ${k.aus})`;
};
const stoppen = () => spawnSync(exe('pg_ctl'), ['-D', datadir, '-m', 'immediate', 'stop'],
  { stdio: 'ignore' });

try {
  const c = await Verbindung.auf();
  const x = async (sql) => c.frage(sql);
  const explain = async (sql) => JSON.parse(await c.wert(
    `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${sql}`))[0];
  const text = async (sql) => (await x(`EXPLAIN (ANALYZE, BUFFERS) ${sql}`))
    .zeilen.map((z) => z[0]).join('\n');
  // Execution Time aus EXPLAIN ANALYZE, AUF Aufwärmläufe und WH gewertete Läufe
  const messen = async (sql, reihe, variante, parameter = '') => {
    await ruhe(`${reihe} ${variante} ${parameter}`.trim());
    const zeiten = [];
    let letzter;
    for (let i = 0; i < AUF + WH; i++) {
      letzter = await explain(sql);
      merke(reihe, variante, parameter, i, letzter['Execution Time']);
      if (i >= AUF) zeiten.push(letzter['Execution Time']);
    }
    const p = letzter.Plan;
    return { ms: median(zeiten), zeiten, p,
      seiten: p['Shared Hit Blocks'] + p['Shared Read Blocks'] };
  };
  const f = (n, k = 3) => n.toFixed(k);

  console.log(`\nTeil 2: ${(await c.wert('SELECT version()')).split(/[ ,]+/).slice(0, 2).join(' ')}; ${
    os.cpus()[0].model.trim()}, ${os.cpus().length} logische Kerne, ${
    Math.round(os.totalmem() / 2 ** 30)} GiB, ${os.type()} ${os.release()}`);
  for (const n of ['shared_buffers', 'work_mem']) info(`${n} = ${await c.wert(`SHOW ${n}`)}`);
  await x('ALTER SYSTEM SET max_parallel_workers_per_gather = 0');
  await x('ALTER SYSTEM SET autovacuum = off');
  await x('SELECT pg_reload_conf()');
  await x('SET max_parallel_workers_per_gather = 0');
  // pg_reload_conf wirkt erst kurz danach: warten, bis der neue Wert gilt
  for (let i = 0; i < 50 && await c.wert('SHOW autovacuum') !== 'off'; i++) {
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.equal(await c.wert('SHOW autovacuum'), 'off');
  info('max_parallel_workers_per_gather = 0, autovacuum = off (nur für die Messung)');
  const einstellungen = [];
  for (const n of ['server_version', 'shared_buffers', 'work_mem', 'maintenance_work_mem',
    'effective_cache_size', 'random_page_cost', 'jit', 'fsync', 'synchronous_commit',
    'full_page_writes', 'checkpoint_timeout', 'max_wal_size', 'max_connections', 'autovacuum',
    'max_parallel_workers_per_gather', 'server_encoding', 'lc_collate']) {
    // lc_collate ist seit PostgreSQL 16 keine Einstellung mehr
    if (n === 'lc_collate') continue;
    einstellungen.push([n, await c.wert(`SHOW ${n}`)]);
  }
  info(einstellungen.map(([n, w]) => `${n}=${w}`).join('; '));
  info(`CPU-Last des Rechners vor den Messungen: ${(await cpuLast(3000)).toFixed(0)} %; `
    + `gewertete Läufe je Reihe: ${WH}, Aufwärmläufe: ${AUF}`);

  const laden = async (n) => {
    await x('DROP SCHEMA public CASCADE; CREATE SCHEMA public');
    await x(schema);
    await x(daten(n));
    await x('VACUUM ANALYZE');
  };

  // G20: Wachstum mit der Datenmenge
  const verlauf = 'SELECT * FROM ausleihe WHERE mitglied_id = 4711 ORDER BY von DESC';
  const reihe = [];
  for (const n of [10000, 50000, 100000, 500000, 1000000]) {
    await laden(n);
    const vor = await messen(verlauf, 'wachstum', 'ohne Index', n);
    await x('CREATE INDEX ausleihe_mitglied_von ON ausleihe (mitglied_id, von); ANALYZE ausleihe');
    const nach = await messen(verlauf, 'wachstum', 'mit Index', n);
    reihe.push({ n, treffer: n / 5000, vor, nach });
    info(`n=${n}: Treffer ${n / 5000}; ohne Index ${vor.seiten} Seiten, ${streu(vor.zeiten)}`);
    info(`n=${n}: mit Index ${nach.seiten} Seiten, ${streu(nach.zeiten)}`);
  }
  info(`pgfplots ohne: ${reihe.map((r) => `(${r.n},${f(r.vor.ms)})`).join(' ')}`);
  info(`pgfplots mit:  ${reihe.map((r) => `(${r.n},${f(r.nach.ms)})`).join(' ')}`);
  assert.ok(reihe.at(-1).vor.ms > 10 * reihe.at(-1).nach.ms);
  assert.ok(reihe.at(-1).vor.ms > 20 * reihe[0].vor.ms);
  ok('G20', 'ohne Index wächst die Zeit mit der Tabelle, mit Index kaum');

  // G21: Pläne vorher und nachher bei 500 000
  await laden(500000);
  console.log('Plan vorher:\n' + await text(verlauf));
  await x('CREATE INDEX ausleihe_mitglied_von ON ausleihe (mitglied_id, von); ANALYZE ausleihe');
  console.log('Plan nachher:\n' + await text(verlauf));
  info(`Tabelle ausleihe: ${await c.wert("SELECT pg_size_pretty(pg_relation_size('ausleihe'))")}, `
    + `Index: ${await c.wert("SELECT pg_size_pretty(pg_relation_size('ausleihe_mitglied_von'))")}`);
  const g21a = await explain(verlauf);
  await x('DROP INDEX ausleihe_mitglied_von');
  const g21b = await explain(verlauf);
  const scan = g21b.Plan.Plans[0];
  assert.equal(scan['Node Type'], 'Seq Scan');
  assert.equal(scan['Actual Rows'], 100);
  assert.equal(scan['Rows Removed by Filter'], 499900);
  assert.equal(scan['Shared Hit Blocks'] + scan['Shared Read Blocks'], 3185);
  assert.equal(scan['Total Cost'], 9435); // 3185 + 500000*0,01 + 500000*0,0025
  assert.equal(g21a.Plan.Plans[0]['Node Type'], 'Bitmap Heap Scan');
  assert.equal(g21a.Plan['Shared Hit Blocks'] + g21a.Plan['Shared Read Blocks'], 104);
  await x('CREATE INDEX ausleihe_mitglied_von ON ausleihe (mitglied_id, von); ANALYZE ausleihe');
  ok('G21', 'Pläne vor und nach dem Index: 3185 gegen 104 Seiten, Kosten 9435');

  // G22: Spaltenreihenfolge
  const bereich = `SELECT * FROM ausleihe
    WHERE mitglied_id = 4711 AND von >= DATE '2024-01-01'`;
  const r1 = await messen(bereich, 'spalten', '(mitglied_id, von)');
  await x(`DROP INDEX ausleihe_mitglied_von;
    CREATE INDEX ausleihe_von_mitglied ON ausleihe (von, mitglied_id); ANALYZE ausleihe;
    SET enable_seqscan = off`);
  const r2 = await messen(bereich, 'spalten', '(von, mitglied_id) erzwungen');
  await x('RESET enable_seqscan');
  const r3 = await messen(bereich, 'spalten', '(von, mitglied_id) freie Wahl');
  info(`(mitglied_id, von): ${r1.seiten} Seiten, ${r1.p['Actual Rows']} Zeilen, ${streu(r1.zeiten)}`);
  info(`(von, mitglied_id) erzwungen: ${r2.seiten} Seiten, ${streu(r2.zeiten)}`);
  info(`(von, mitglied_id) freie Wahl: ${r3.seiten} Seiten, ${r3.p['Node Type']}`
    + `, Index Searches: ${r3.p['Index Searches'] ?? 'nicht ausgewiesen'}, ${streu(r3.zeiten)}`);
  assert.ok(r2.seiten > 5 * r1.seiten);
  ok('G22', 'gleiche Abfrage, andere Spaltenreihenfolge: ein Vielfaches an Seiten');

  // G23: Teilindex. eine_offene_ausleihe aus dem Schema zuerst beiseite.
  await x('DROP INDEX ausleihe_von_mitglied');
  await x('DROP INDEX eine_offene_ausleihe');
  await x('ANALYZE ausleihe');
  const mahn = `SELECT * FROM ausleihe
    WHERE rueckgabe IS NULL AND faellig < DATE '2026-12-04'`;
  const kib = async (i) => Number(await c.wert(`SELECT pg_relation_size('${i}')`)) / 1024;
  const t0 = await messen(mahn, 'teilindex', 'ohne passenden Index');
  await x('CREATE INDEX voll ON ausleihe (faellig)');
  await x('ANALYZE ausleihe');
  const t1 = await messen(mahn, 'teilindex', 'ganzer Index');
  const gv = await kib('voll');
  await x('DROP INDEX voll');
  await x('CREATE INDEX offen_faellig ON ausleihe (faellig) WHERE rueckgabe IS NULL');
  await x('ANALYZE ausleihe');
  const t2 = await messen(mahn, 'teilindex', 'Teilindex');
  const gt = await kib('offen_faellig');
  await x('DROP INDEX offen_faellig');
  await x('CREATE UNIQUE INDEX eine_offene_ausleihe ON ausleihe (exemplar_id) '
    + 'WHERE rueckgabe IS NULL');
  await x('ANALYZE ausleihe');
  const t3 = await messen(mahn, 'teilindex', 'nur eine_offene_ausleihe');
  console.log('Plan nur mit eine_offene_ausleihe:\n' + await text(mahn));
  info(`ohne passenden Index: ${t0.seiten} S., ${streu(t0.zeiten)}`);
  info(`ganzer Index (${gv} KiB): ${t1.seiten} S., ${streu(t1.zeiten)}`);
  info(`Teilindex (${gt} KiB): ${t2.seiten} S., ${streu(t2.zeiten)}`);
  info(`nur eine_offene_ausleihe: ${t3.seiten} S., ${streu(t3.zeiten)}; Treffer ${t2.p['Actual Rows']}`);
  assert.ok(gt * 10 < gv && t2.ms * 5 < t0.ms && t3.ms * 5 < t0.ms);
  assert.equal(t1.seiten, t0.seiten); // der ganze Index wird nicht benutzt
  ok('G23', 'Teilindex nur über offene Ausleihen ist viel kleiner als der ganze Index');

  // G24: Schreiblast
  await x(`CREATE TABLE quelle AS SELECT exemplar_id, mitglied_id, von, faellig,
    coalesce(rueckgabe, faellig) AS rueckgabe FROM ausleihe LIMIT 100000`);
  const spalten = ['exemplar_id', 'mitglied_id', 'von', 'faellig', 'rueckgabe'];
  const stufenK = [0, 1, 3, 5];
  const einfuegen = new Map(stufenK.map((k) => [k, []]));
  const belegt = new Map();
  await ruhe('einfuegen');
  // Die Varianten wechseln sich in jedem Durchgang ab, damit eine Drift alle gleich trifft.
  for (let i = 0; i < AUF + WH; i++) {
    for (const k of stufenK) {
      await x('DROP TABLE IF EXISTS ziel; CREATE TABLE ziel (LIKE quelle)');
      for (const s of spalten.slice(0, k)) await x(`CREATE INDEX ON ziel (${s})`);
      await x('CHECKPOINT');
      const j = await explain('INSERT INTO ziel SELECT * FROM quelle');
      merke('einfuegen', 'Indizes', k, i, j['Execution Time']);
      if (i >= AUF) einfuegen.get(k).push(j['Execution Time']);
      belegt.set(k, Number(await c.wert("SELECT pg_indexes_size('ziel')")));
    }
  }
  const last = stufenK.map((k) => ({ k, ms: median(einfuegen.get(k)), platz: belegt.get(k) }));
  for (const l of last) {
    info(`${l.k} Indizes (${f(l.platz / 2 ** 20, 1)} MiB), 100000 Zeilen: ${
      streu(einfuegen.get(l.k), 0)}`);
  }
  info(`Tabelle ziel: ${await c.wert("SELECT pg_size_pretty(pg_relation_size('ziel'))")}`);
  info(`pgfplots Einfügen: ${last.map((l) => `(${l.k},${f(l.ms, 0)})`).join(' ')}`);
  assert.ok(last[3].ms > 2 * last[0].ms);
  for (let i = 1; i < last.length; i++) {
    assert.ok(last[i].ms > last[i - 1].ms && last[i].platz > last[i - 1].platz);
  }
  ok('G24', 'jeder weitere Index verteuert das Einfügen und belegt Platz');

  // G25: N+1. Liste offener Ausleihen, dann je Zeile eine Abfrage nach dem Namen.
  const nplus = [];
  for (const n of [20, 100, 500, 2000]) {
    const liste = `SELECT ausleihe_id, mitglied_id FROM ausleihe
      WHERE rueckgabe IS NULL ORDER BY exemplar_id LIMIT ${n}`;
    const einzeln = [];
    const zusammen = [];
    await ruhe(`nplus1 ${n}`);
    for (let i = 0; i < AUF + WH; i++) {
      let t = performance.now();
      for (const [, id] of (await x(liste)).zeilen) {
        await x(`SELECT name FROM mitglied WHERE mitglied_id = ${id}`);
      }
      const e = performance.now() - t;
      t = performance.now();
      const z = (await x(`SELECT a.ausleihe_id, m.name FROM ausleihe a
        JOIN mitglied m USING (mitglied_id)
        WHERE a.rueckgabe IS NULL ORDER BY a.exemplar_id LIMIT ${n}`)).zeilen;
      const g = performance.now() - t;
      assert.equal(z.length, n);
      merke('nplus1', 'N+1 Anweisungen', n, i, e);
      merke('nplus1', 'eine Anweisung', n, i, g);
      if (i >= AUF) { einzeln.push(e); zusammen.push(g); }
    }
    nplus.push({ n, a: median(einzeln), b: median(zusammen) });
    info(`N=${n}: ${n + 1} Anweisungen ${streu(einzeln, 1)}`);
    info(`N=${n}: eine Anweisung ${streu(zusammen, 2)}`);
  }
  info(`pgfplots N+1: ${nplus.map((p) => `(${p.n},${f(p.a, 1)})`).join(' ')}`);
  info(`pgfplots eine: ${nplus.map((p) => `(${p.n},${f(p.b, 1)})`).join(' ')}`);
  assert.ok(nplus.at(-1).a > 5 * nplus.at(-1).b);
  ok('G25', 'N+1 Anweisungen dauern länger als eine, trotz Schlüsselsuche und lokaler Verbindung');

  // zu viele Daten: alle Zeilen statt zehn, OFFSET
  const zeit = async (variante, sql) => {
    await ruhe(`menge ${variante}`);
    const z = [];
    for (let i = 0; i < AUF + WH; i++) {
      const t = performance.now();
      await x(sql);
      const d = performance.now() - t;
      merke('menge (Zeit beim Client)', variante, '', i, d);
      if (i >= AUF) z.push(d);
    }
    info(`${variante}: ${streu(z, 2)}`);
    return median(z);
  };
  const alles = await zeit('10000 volle Zeilen',
    'SELECT * FROM ausleihe WHERE mitglied_id <= 100');
  const zehn = await zeit('10 Zeilen mit 2 Spalten', `SELECT ausleihe_id, von FROM ausleihe
    WHERE mitglied_id <= 100 ORDER BY ausleihe_id LIMIT 10`);
  const o0 = await messen('SELECT * FROM ausleihe ORDER BY ausleihe_id LIMIT 10',
    'blaettern', 'OFFSET 0');
  const o1 = await messen('SELECT * FROM ausleihe ORDER BY ausleihe_id LIMIT 10 OFFSET 400000',
    'blaettern', 'OFFSET 400000');
  const o2 = await messen(`SELECT * FROM ausleihe WHERE ausleihe_id > 400000
    ORDER BY ausleihe_id LIMIT 10`, 'blaettern', 'ab Schluessel');
  info(`OFFSET 0: ${o0.seiten} S., ${streu(o0.zeiten)}`);
  info(`OFFSET 400000: ${o1.seiten} S., ${streu(o1.zeiten)}`);
  info(`ab Schlüssel: ${o2.seiten} S., ${streu(o2.zeiten)}`);
  assert.ok(o1.ms > 50 * o2.ms);
  assert.ok(alles > 5 * zehn);
  assert.equal(o0.seiten, 4);
  assert.equal(o1.seiten, 3643);
  assert.equal(o2.seiten, 4);
  ok('G26', 'übersprungene Zeilen werden berechnet; Blättern ab Schlüssel nicht');

  // G27: Fremdschlüssel ohne Index
  await x(`INSERT INTO exemplar (werk_id, signatur)
    SELECT 1, 'neu-' || g FROM generate_series(1, ${2 * (AUF + WH)}) g`);
  await x('VACUUM ANALYZE');
  // Jeder Lauf löscht ein anderes, nie ausgeliehenes Exemplar.
  const loeschen = async (variante, von) => {
    await ruhe(`fremdschluessel ${variante}`);
    const z = [];
    let j;
    for (let i = 0; i < AUF + WH; i++) {
      j = await explain(`DELETE FROM exemplar WHERE exemplar_id = ${von + i}`);
      merke('fremdschluessel', variante, '', i, j['Execution Time']);
      if (i >= AUF) z.push(j['Execution Time']);
    }
    return { ms: median(z), zeiten: z, letzte: j['Execution Time'], trigger: j.Triggers };
  };
  const d0 = await loeschen('ohne Index', 30001);
  await x('CREATE INDEX ausleihe_exemplar ON ausleihe (exemplar_id); ANALYZE ausleihe');
  const d1 = await loeschen('mit Index', 30001 + AUF + WH);
  assert.equal(await c.wert('SELECT count(*) FROM exemplar WHERE exemplar_id > 30000'), '0');
  info(`DELETE eines unbenutzten Exemplars ohne Index: ${streu(d0.zeiten)}`);
  info(`DELETE eines unbenutzten Exemplars mit Index: ${streu(d1.zeiten)}`);
  info(`Trigger ohne Index (letzter Lauf, ${f(d0.letzte)} ms): ${d0.trigger
    .map((t) => `${t['Constraint Name']} ${f(t.Time)} ms`).join('; ')}`);
  assert.ok(d0.ms > 10 * d1.ms);
  // fast die ganze Zeit steckt in der Fremdschlüsselprüfung (letzter Lauf ohne Index)
  assert.ok(d0.trigger[0].Time > 0.8 * d0.letzte);
  ok('G27', 'die Fremdschlüsselprüfung durchsucht ohne Index die verweisende Tabelle; '
    + 'der Teilindex eine_offene_ausleihe hilft ihr nicht');

  // G28: tote Zeilen und lange Transaktion
  await x('CREATE TABLE konto (id int PRIMARY KEY, stand int) WITH (autovacuum_enabled = false)');
  await x('INSERT INTO konto SELECT g, 0 FROM generate_series(1, 100000) g');
  await x('VACUUM ANALYZE konto');
  const mb = async () => Number(await c.wert("SELECT pg_relation_size('konto')")) / 2 ** 20;
  const vac = async () => (await x('VACUUM (VERBOSE) konto')).hinweise.join('\n')
    .match(/tuples: (\d+) removed, (\d+) remain, (\d+) are dead but not yet removable/);
  const alter = await Verbindung.auf();
  await alter.frage('BEGIN ISOLATION LEVEL REPEATABLE READ');
  assert.equal(await alter.wert('SELECT sum(stand) FROM konto'), '0');
  const stufen = [await mb()];
  for (let i = 0; i < 3; i++) { await x('UPDATE konto SET stand = stand + 1'); stufen.push(await mb()); }
  const m1 = await vac();
  info(`mit offener Transaktion: ${m1[0]}`);
  assert.equal(m1[1], '0');
  assert.equal(m1[3], '300000');
  assert.equal(await alter.wert('SELECT sum(stand) FROM konto'), '0');
  assert.equal(await c.wert('SELECT sum(stand) FROM konto'), '300000');
  const offen = (await x(`SELECT state, backend_xmin IS NOT NULL FROM pg_stat_activity
    WHERE state = 'idle in transaction'`)).zeilen;
  assert.deepEqual(offen, [['idle in transaction', 't']]);
  await alter.frage('COMMIT');
  const m2 = await vac();
  info(`nach COMMIT: ${m2[0]}`);
  assert.equal(m2[3], '0');
  const nachVac = await mb();
  await x('UPDATE konto SET stand = stand + 1');
  const nochmal = await mb();
  info(`Größe in MiB: ${stufen.map((s) => f(s, 1)).join(' -> ')}; nach VACUUM ${
    f(nachVac, 1)}; nach weiterem UPDATE ${f(nochmal, 1)}`);
  assert.ok(stufen[3] > 3 * stufen[0] && nachVac > 0.9 * stufen[3] && nochmal <= nachVac * 1.01);
  alter.zu();
  ok('G28', 'eine offene Momentaufnahme hält alle späteren toten Versionen fest');

  // G41: Read Committed. Wer nur gelesen hat, hält zwischen zwei Anweisungen nichts fest;
  // wer schon geschrieben hat (Transaktionsnummer vergeben), hält weiter fest.
  await x('CREATE TABLE notiz (t text)');
  await x('VACUUM konto');
  const offene = await Verbindung.auf();
  await offene.frage('BEGIN');
  await offene.frage('SELECT sum(stand) FROM konto');
  await x('UPDATE konto SET stand = stand + 1');
  const nurGelesen = await vac();
  info(`Read Committed, nur gelesen: ${nurGelesen[0]}`);
  assert.equal(nurGelesen[1], '100000');
  assert.equal(nurGelesen[3], '0');
  await offene.frage("INSERT INTO notiz VALUES ('x')");
  await x('UPDATE konto SET stand = stand + 1');
  const geschrieben = await vac();
  info(`Read Committed, hat geschrieben: ${geschrieben[0]}`);
  assert.equal(geschrieben[1], '0');
  assert.equal(geschrieben[3], '100000');
  await offene.frage('ROLLBACK');
  offene.zu();
  ok('G41', 'Read Committed: nur lesend offen hält nichts fest, nach einem Schreibzugriff schon');

  // G33: Änderungen an indizierten Spalten und HOT; ungenutzte Indizes
  await x(`CREATE TABLE heiss (id int PRIMARY KEY, a int, b int)
    WITH (fillfactor = 50, autovacuum_enabled = false)`);
  await x('INSERT INTO heiss SELECT g, 0, 0 FROM generate_series(1, 10000) g');
  await x('CREATE INDEX heiss_b ON heiss (b)');
  const hot = async (spalte) => {
    await x('SELECT pg_stat_reset()');
    await x(`UPDATE heiss SET ${spalte} = ${spalte} + 1 WHERE id <= 1000`);
    await new Promise((r) => setTimeout(r, 1500));
    await x('SELECT pg_stat_force_next_flush()');
    await new Promise((r) => setTimeout(r, 500));
    return (await x(`SELECT n_tup_upd, n_tup_hot_upd FROM pg_stat_user_tables
      WHERE relname = 'heiss'`)).zeilen[0].map(Number);
  };
  const ha = await hot('a');
  const hb = await hot('b');
  info(`Änderung an a (ohne Index): ${ha[0]} Zeilen, davon HOT ${ha[1]}; `
    + `an b (mit Index): ${hb[0]}, davon HOT ${hb[1]}`);
  assert.ok(ha[1] > 900 && hb[1] === 0);
  ok('G33', 'ein Index auf der geänderten Spalte verhindert die HOT-Änderung');
  await x('ANALYZE heiss');
  await x('SELECT pg_stat_reset()');
  for (let i = 0; i < 5; i++) await x('SELECT * FROM heiss WHERE id = 7');
  await new Promise((r) => setTimeout(r, 1500));
  await x('SELECT pg_stat_force_next_flush()');
  await new Promise((r) => setTimeout(r, 500));
  const nutzung = (await x(`SELECT indexrelname, idx_scan FROM pg_stat_user_indexes
    WHERE relname = 'heiss' ORDER BY 1`)).zeilen;
  info(`idx_scan: ${nutzung.map((z) => z.join(' = ')).join(', ')}`);
  assert.deepEqual(nutzung, [['heiss_b', '0'], ['heiss_pkey', '5']]);
  ok('G34', 'pg_stat_user_indexes zeigt den nie benutzten Index mit 0 Zugriffen');

  // G29: Verbindungen
  const kurz = async (variante, neuJedesMal) => {
    await ruhe(`verbindungen ${variante}`);
    const dauer = [];
    const bestehend = neuJedesMal ? null : await Verbindung.auf();
    for (let i = 0; i < 10 + 200; i++) {
      const t = performance.now();
      const v = bestehend ?? await Verbindung.auf();
      await v.frage('SELECT 1');
      if (!bestehend) v.zu();
      const d = performance.now() - t;
      roh.push(['verbindungen', variante, '', i < 10 ? 'aufwaermen' : 'gewertet', i + 1, d, 'ms']);
      if (i >= 10) dauer.push(d);
    }
    bestehend?.zu();
    info(`je Abfrage, ${variante}: ${streu(dauer)}`);
    return median(dauer);
  };
  const jede = await kurz('neue Verbindung', true);
  const eine = await kurz('bestehende Verbindung', false);
  assert.ok(jede > 5 * eine);
  await new Promise((r) => setTimeout(r, 1500));
  const viele = [];
  let meldung = '';
  try { for (let i = 0; i < 40; i++) viele.push(await Verbindung.auf()); }
  catch (e) { meldung = e.message; }
  info(`max_connections = 20: ${viele.length} weitere angenommen, dann: ${meldung}`);
  assert.match(meldung, /clients|slots/);
  viele.forEach((v) => v.zu());
  ok('G29', 'neue Verbindungen kosten Zeit; über der Grenze weist der Server ab');

  info(`CPU-Last des Rechners vor den Messreihen: Median ${
    median(lasten.map((l) => l[1])).toFixed(0)} %, höchstens ${
    Math.max(...lasten.map((l) => l[1])).toFixed(0)} % (${lasten.length} Reihen)`);
  if (process.env.MESSDATEN) {
    mkdirSync(process.env.MESSDATEN, { recursive: true });
    const csv = (zeilen) => zeilen.map((z) => z.map((w) => (/[;"\n]/.test(String(w))
      ? `"${String(w).replaceAll('"', '""')}"` : String(w))).join(';')).join('\n') + '\n';
    writeFileSync(path.join(process.env.MESSDATEN, 'kapitel-09-messung.csv'),
      csv([['reihe', 'variante', 'parameter', 'phase', 'lauf', 'wert', 'einheit'], ...roh]));
    writeFileSync(path.join(process.env.MESSDATEN, 'kapitel-09-umgebung.csv'),
      csv([['merkmal', 'wert'], ['cpu', os.cpus()[0].model.trim()],
        ['logische Kerne', os.cpus().length], ['Hauptspeicher GiB', Math.round(os.totalmem() / 2 ** 30)],
        ['Betriebssystem', `${os.type()} ${os.release()}`], ['node', process.version],
        ['datum', new Date().toISOString()], ...einstellungen,
        ...lasten.map(([r2, l]) => [`CPU-Last % vor: ${r2}`, l.toFixed(1)])]));
  }

  // G39: pg_stat_statements zählt je Anweisungsform; ohne Vorladen beim Start liefert es nichts.
  const erweiterung = (await x(`SELECT count(*) FROM pg_available_extensions
    WHERE name = 'pg_stat_statements'`)).zeilen[0][0];
  if (erweiterung === '0') {
    (await import('./umgebung.mjs')).ueberspringe(['G39'], 'Erweiterung pg_stat_statements fehlt');
    c.zu();
  } else {
    await x('CREATE EXTENSION pg_stat_statements');
    await assert.rejects(x('SELECT count(*) FROM pg_stat_statements'),
      /shared_preload_libraries/);
    c.zu();
    stoppen();
    lauf('pg_ctl', ['-D', datadir, '-l', path.join(dir, 'server.log'), '-w', '-o',
      `-p ${port} -c listen_addresses=127.0.0.1 -c shared_preload_libraries=pg_stat_statements`,
      'start']);
    const s = await Verbindung.auf();
    await s.frage('SELECT pg_stat_statements_reset()');
    for (let i = 1; i <= 200; i++) {
      await s.frage(`SELECT name FROM mitglied WHERE mitglied_id = ${i}`);
    }
    const zeilen = (await s.frage(`SELECT calls, total_exec_time > 0, query
      FROM pg_stat_statements WHERE query LIKE 'SELECT name FROM mitglied%'`)).zeilen;
    assert.deepEqual(zeilen, [['200', 't', 'SELECT name FROM mitglied WHERE mitglied_id = $1']]);
    s.zu();
    ok('G39', 'pg_stat_statements fasst 200 Aufrufe mit verschiedenen Werten zu einer Zeile zusammen');
  }
} finally {
  stoppen();
  rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
}
process.exit();
