// Prüfprogramm zu Kapitel 5. Aufruf im Ordner manuskript:
//   node pruefprogramme/kapitel-05.mjs
// Prüfungen C1 bis C40 (C33 bis C36 seit der Korrektur vom 5.12.2026, C37 bis C40 seit
// der Kapitelprüfung vom 5.12.2026; C37 ist die Messreihe zur Indexgröße).
// Die Listings k05-schluessel, k05-zeit, k05-rest, k05-notin und k05-koll liest das
// Programm wörtlich aus kapitel-05.tex und führt sie aus.
// Läuft mit PostgreSQL 19 (PGlite) und mit SQLite (node:sqlite).
// Die Sortier- und Kollationsprüfungen brauchen die Sprachdaten von ICU,
// die PGlite nicht mitbringt. Sie laufen in einem eigenen Wegwerf-Cluster
// (Port PG05_PORT, Vorgabe 54305, nur 127.0.0.1), den das Programm anlegt
// und wieder stoppt. PG_BIN und PG_ARBEIT überschreiben die Ordner.
// Lauf vom 5.12.2026 mit einem Server PostgreSQL 19.0:
//   PG_BIN=<Ordner von PostgreSQL 19>/bin PG05_PORT=54401 node pruefprogramme/kapitel-05.mjs
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync }
  from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const { PGlite } = await (await import('./umgebung.mjs')).ladePGlite();
const pg = await PGlite.create();
const lite = new DatabaseSync(':memory:');

const q = async (s) => (await pg.query(s)).rows;
const wert = async (s) => Object.values((await q(s))[0])[0];
const l = (s) => lite.prepare(s).all().map((z) => ({ ...z }));
const lwert = (s) => Object.values(l(s)[0])[0];
const scheitert = (s, muster) => assert.rejects(pg.exec(s), muster);
const ok = (nr, text) => console.log(`${nr} bestanden: ${text}`);

const tex = (await import('./umgebung.mjs')).kapitelText(5)
  .replace(/\r\n/g, '\n');
const listing = (name) => {
  const m = tex.match(new RegExp(
    `label=\\{lst:${name}\\}[^\\n]*\\n([\\s\\S]*?)\\\\end\\{lstlisting\\}`));
  assert.ok(m, `Listing ${name} fehlt`);
  return m[1];
};

const pgv = (await wert('SELECT version()')).split(' ').slice(0, 2).join(' ');
console.log(`${pgv} (PGlite), SQLite ${lwert('SELECT sqlite_version()')}`);

// Das gemeinsame Schema des Buchs muss sich anlegen lassen.
await pg.exec(readFileSync(new URL('buecherei.sql', import.meta.url), 'utf8'));

// ---------------------------------------------------------------- 5.1
await pg.exec(`CREATE TABLE band_isbn (isbn text PRIMARY KEY, regal text);
  INSERT INTO band_isbn VALUES ('9783000000010', 'R 1')`);
await scheitert(
  "INSERT INTO band_isbn VALUES ('9783000000010', 'R 2')", /duplicate/);
await pg.exec(`
  INSERT INTO werk (titel, isbn) VALUES ('Der Garten', '9783000000010');
  INSERT INTO exemplar (werk_id, signatur) VALUES (1, 'G-1'), (1, 'G-2')`);
assert.equal(await wert('SELECT count(*)::int FROM exemplar'), 2);
await scheitert(
  "INSERT INTO exemplar (werk_id, signatur) VALUES (1, 'G-2')", /duplicate/);
// Listing wörtlich, in einem eigenen Schema mit einer Werktabelle als Ziel des Verweises
await pg.exec(`CREATE SCHEMA l5; SET search_path = l5;
  CREATE TABLE werk (werk_id int PRIMARY KEY); INSERT INTO werk VALUES (1);`);
await pg.exec(listing('k05-schluessel'));
await pg.exec("INSERT INTO exemplar (werk_id, signatur) VALUES (1, 'G-1')");
await scheitert(
  "INSERT INTO exemplar (werk_id, signatur) VALUES (1, 'G-1')", /duplicate/);
assert.equal(await wert('SELECT praesenz FROM exemplar'), false);
await pg.exec('RESET search_path; DROP SCHEMA l5 CASCADE');
ok('C1', 'ISBN als Schlüssel weist den zweiten Band ab, Signatur trennt sie; Listing ausgeführt');

// C41: Prüfziffer der ISBN-13 (ergaenzung-isbn.sql)
{
  await pg.exec(readFileSync(new URL('./ergaenzung-isbn.sql', import.meta.url), 'utf8'));
  const g = async (s) => (await pg.query('SELECT isbn13_gueltig($1) AS g', [s])).rows[0].g;
  const faelle = [['9780306406157', true], ['9780306406158', false], ['9783161484100', true],
    ['9791090636071', true], ['9790000000001', false], ['12345', false], ['97803064061AB', false],
    ['978-0306406157', false], ['97803064061570', false], ['9770306406158', false], ['', false], [null, null]];
  for (const [s, soll] of faelle) assert.equal(await g(s), soll, String(s));
  await pg.exec('CREATE TABLE ausgabe_isbn (isbn text CHECK (isbn13_gueltig(isbn)))');
  await pg.exec("INSERT INTO ausgabe_isbn VALUES ('9780306406157'), (NULL)");
  await scheitert("INSERT INTO ausgabe_isbn VALUES ('9780306406158')", /violates check constraint/);
  await pg.exec('DROP TABLE ausgabe_isbn; DROP FUNCTION isbn13_gueltig(text)');
  ok('C41', 'ISBN-13: Prüfziffer, Länge, Zeichen und Präfix geprüft (979-0 abgewiesen); NULL bleibt erlaubt');
}

const pz = `
  SELECT (10 - sum(substr(z, i, 1)::int
                   * CASE WHEN i % 2 = 1 THEN 1 ELSE 3 END) % 10) % 10
  FROM (VALUES ('978929505512')) AS t(z), generate_series(1, 12) AS i`;
assert.equal(Number(await wert(pz)), 4);
// UNIQUE prüft die Prüfziffer nicht:
await pg.exec(
  "INSERT INTO werk (titel, isbn) VALUES ('Falsch', '9789295055125')");
await pg.exec("DELETE FROM werk WHERE titel = 'Falsch'");
assert.equal(Number(await wert(`SELECT
  sum(substr(z, i, 1)::int * CASE WHEN i % 2 = 1 THEN 1 ELSE 3 END)
  FROM (VALUES ('978929505512')) AS t(z), generate_series(1, 12) AS i`)), 126);
ok('C2', 'Beispiel 978-92-95055-12: Summe 126, Prüfziffer 4; UNIQUE prüft nicht');

// C35: Schreibweisen derselben ISBN
await pg.exec(`CREATE TABLE isbn_frei (isbn text UNIQUE);
  INSERT INTO isbn_frei VALUES ('978-3-16-148410-0'), ('9783161484100')`);
assert.equal(await wert('SELECT count(*)::int FROM isbn_frei'), 2);
await scheitert(
  "INSERT INTO werk (titel, isbn) VALUES ('Mit Strichen', '978-3-16-148410-0')", /check/);
// dreizehn Ziffern allein genügen nicht: ohne 978 oder 979 abgewiesen
await scheitert(
  "INSERT INTO werk (titel, isbn) VALUES ('Anfang', '1234567890123')", /check/);
// die Formregel des gemeinsamen Schemas prüft die Prüfziffer nicht
await pg.exec(
  "INSERT INTO werk (titel, isbn) VALUES ('Falsch', '9789295055125')");
await pg.exec("DELETE FROM werk WHERE titel = 'Falsch'");
ok('C35', 'ohne Formregel zwei Schreibweisen derselben ISBN; das gemeinsame Schema verlangt 13 Ziffern ab 978 oder 979');

for (const db of ['pg', 'lite']) {
  const s = `
    CREATE TABLE regal_n (signatur text PRIMARY KEY);
    CREATE TABLE leihe_n (signatur text REFERENCES regal_n);
    INSERT INTO regal_n VALUES ('G-1');
    INSERT INTO leihe_n VALUES ('G-1');`;
  const um = "UPDATE regal_n SET signatur = 'A-1' WHERE signatur = 'G-1'";
  if (db === 'pg') {
    await pg.exec(s);
    await scheitert(um, /foreign key/);
  } else {
    lite.exec('PRAGMA foreign_keys = ON');
    lite.exec(s);
    assert.throws(() => lite.exec(um), /FOREIGN KEY/);
  }
}
await pg.exec("UPDATE exemplar SET signatur = 'A-1' WHERE signatur = 'G-1'");
assert.equal(await wert(
  "SELECT exemplar_id FROM exemplar WHERE signatur = 'A-1'"), 1);
await pg.exec(`CREATE TABLE regal_c (signatur text PRIMARY KEY);
  CREATE TABLE leihe_c (signatur text
    REFERENCES regal_c ON UPDATE CASCADE);
  INSERT INTO regal_c VALUES ('G-1');
  INSERT INTO leihe_c VALUES ('G-1');
  UPDATE regal_c SET signatur = 'A-1'`);
assert.equal(await wert('SELECT signatur FROM leihe_c'), 'A-1');
ok('C3', 'natürlicher Schlüssel: Änderung abgewiesen, mit CASCADE nachgezogen');

// ---------------------------------------------------------------- 5.2
await pg.exec(`CREATE TABLE nr (id int GENERATED ALWAYS AS IDENTITY
  PRIMARY KEY, name text NOT NULL)`);
await scheitert("INSERT INTO nr (id, name) VALUES (7, 'x')",
  /cannot insert|non-DEFAULT/);
await pg.exec("INSERT INTO nr (name) VALUES ('a')");
await pg.exec("BEGIN; INSERT INTO nr (name) VALUES ('b'); ROLLBACK");
await scheitert('INSERT INTO nr (name) VALUES (NULL)', /null value/);
await pg.exec("INSERT INTO nr (name) VALUES ('c')");
const ids = (await q('SELECT id FROM nr ORDER BY id')).map((z) => z.id);
console.log(`   Nummern nach Abbruch und Fehler: ${ids.join(', ')}`);
assert.deepEqual(ids, [1, 4]);
ok('C4', 'Identität: kein eigener Wert ohne Zusatz, Lücken nach Abbruch');

// C38: BY DEFAULT nimmt den angegebenen Wert, die Sequenz rückt dabei nicht nach
await pg.exec(`CREATE TABLE vorg (id int GENERATED BY DEFAULT AS IDENTITY
  PRIMARY KEY, name text); INSERT INTO vorg VALUES (1, 'von Hand')`);
await scheitert("INSERT INTO vorg (name) VALUES ('erste Nummer')", /duplicate/);
await pg.exec("INSERT INTO vorg (name) VALUES ('zweiter Versuch')");
assert.equal(await wert("SELECT id FROM vorg WHERE name = 'zweiter Versuch'"), 2);
ok('C38', 'BY DEFAULT: Wert von Hand führt später zu doppeltem Schlüssel');

// C39: SQLite lässt NULL in einer PRIMARY-KEY-Spalte zu, außer in den genannten Fällen
lite.exec(`CREATE TABLE k_roh (a TEXT PRIMARY KEY);
  INSERT INTO k_roh VALUES (NULL), (NULL);
  CREATE TABLE k_paar (a TEXT, b TEXT, PRIMARY KEY (a, b));
  INSERT INTO k_paar VALUES ('x', NULL), ('x', NULL);`);
assert.equal(lwert('SELECT count(*) FROM k_roh WHERE a IS NULL'), 2);
assert.equal(lwert('SELECT count(*) FROM k_paar'), 2);
for (const [name, ddl] of [
  ['k_nn', 'CREATE TABLE k_nn (a TEXT NOT NULL PRIMARY KEY)'],
  ['k_ohne', 'CREATE TABLE k_ohne (a TEXT PRIMARY KEY) WITHOUT ROWID'],
  ['k_streng', 'CREATE TABLE k_streng (a TEXT PRIMARY KEY) STRICT']]) {
  lite.exec(ddl);
  assert.throws(() => lite.exec(`INSERT INTO ${name} VALUES (NULL)`), /NOT NULL/);
}
lite.exec('CREATE TABLE k_int (a INTEGER PRIMARY KEY); INSERT INTO k_int VALUES (NULL)');
assert.equal(lwert('SELECT a FROM k_int'), 1);
await pg.exec('CREATE TABLE k_pg (a text PRIMARY KEY)');
await scheitert('INSERT INTO k_pg VALUES (NULL)', /null value/);
ok('C39', 'SQLite: NULL im Primärschlüssel möglich; mit NOT NULL, WITHOUT ROWID, STRICT nicht');

for (const auto of ['', 'AUTOINCREMENT']) {
  lite.exec(`DROP TABLE IF EXISTS r;
    CREATE TABLE r (id INTEGER PRIMARY KEY ${auto}, n text);
    INSERT INTO r (n) VALUES ('a'), ('b');
    DELETE FROM r WHERE id = 2;
    INSERT INTO r (n) VALUES ('c');`);
  assert.equal(lwert('SELECT max(id) FROM r'), auto ? 3 : 2);
}
ok('C5', 'SQLite vergibt die höchste Nummer neu, mit AUTOINCREMENT nicht');

assert.equal(await wert('SELECT 2147483647::int'), 2147483647);
await assert.rejects(pg.query('SELECT 2147483647::int + 1'), /out of range/);
assert.equal(String(await wert('SELECT 2147483647::bigint + 1')), '2147483648');
const gr = (await q(`SELECT pg_column_size(1::int) AS i,
  pg_column_size(1::bigint) AS b`))[0];
assert.deepEqual(gr, { i: 4, b: 8 });
assert.ok(2147483647 / (1000 * 366) > 5000);
ok('C6', 'int endet bei 2147483647; 4 und 8 Byte; 1000 je Tag > 5000 Jahre');

const u7 = (await q(`SELECT uuid_extract_version(u) AS v,
  abs(extract(epoch FROM uuid_extract_timestamp(u) - clock_timestamp())) < 60
  AS jetzt FROM (SELECT uuidv7() AS u) AS t`))[0];
assert.deepEqual(u7, { v: 7, jetzt: true });
assert.equal(await wert('SELECT uuid_extract_version(uuidv4())'), 4);
const verletzt = async (f) => Number(await wert(`
  WITH f AS MATERIALIZED
    (SELECT i, ${f}() AS u FROM generate_series(1, 1000) AS i)
  SELECT count(*) FROM
    (SELECT u, lag(u) OVER (ORDER BY i) AS vor FROM f) AS t
  WHERE u < vor`));
assert.equal(await verletzt('uuidv7'), 0);
assert.ok(await verletzt('uuidv4') > 300);
assert.deepEqual((await q(`SELECT pg_column_size(uuidv4()) AS u,
  octet_length(uuidv4()::text) AS t`))[0], { u: 16, t: 36 });
ok('C7', 'uuidv7 aufsteigend, uuidv4 ungeordnet; 16 Byte, als Text 36 Zeichen');

// Indexgröße je Schlüsseltyp (Abbildung im Kapitel)
const typen = [
  ['bigint', 'bigint GENERATED ALWAYS AS IDENTITY'],
  ['uuidv7', 'uuid DEFAULT uuidv7()'],
  ['uuidv4', 'uuid DEFAULT uuidv4()'],
];
const mib = {};
console.log('   Indexgröße in MiB nach Zeilen (Block 8 KiB, je 1000 Zeilen):');
for (const [name, spalte] of typen) {
  await pg.exec(`CREATE TABLE m_${name} (id ${spalte} PRIMARY KEY, n int)`);
  mib[name] = [];
  for (let block = 1; block <= 200; block += 1) {
    await pg.exec(`INSERT INTO m_${name} (n)
      SELECT g FROM generate_series(1, 1000) AS g`);
    if (block % 40 === 0) {
      const b = Number(await wert(`SELECT pg_relation_size('m_${name}_pkey')`));
      mib[name].push([block * 1000, b / 1048576]);
    }
  }
  console.log(`   ${name}: ` + mib[name]
    .map(([n, m]) => `${n}:${m.toFixed(2)}`).join('  '));
}
const letzt = (n) => mib[n].at(-1)[1];
assert.ok(letzt('bigint') < letzt('uuidv7'));
assert.ok(letzt('uuidv7') < letzt('uuidv4'));
console.log(`   Verhältnis uuidv4/uuidv7: ${
  (letzt('uuidv4') / letzt('uuidv7')).toFixed(2)}, uuidv7/bigint: ${
  (letzt('uuidv7') / letzt('bigint')).toFixed(2)}`);
ok('C8', 'bei 200000 Zeilen: Index bigint < uuidv7 < uuidv4');

// ---------------------------------------------------------------- 5.3
await pg.exec("SET timezone = 'Europe/Berlin'");
await pg.exec(`CREATE TABLE zp (t timestamptz);
  INSERT INTO zp VALUES ('2027-03-01 10:00+01'), ('2027-03-01 04:00-05')`);
assert.equal(await wert('SELECT count(DISTINCT t)::int FROM zp'), 1);
assert.equal(await wert('SELECT min(t)::text FROM zp'),
  '2027-03-01 10:00:00+01');
await pg.exec("SET timezone = 'America/New_York'");
assert.equal(await wert('SELECT min(t)::text FROM zp'),
  '2027-03-01 04:00:00-05');
await pg.exec("SET timezone = 'Europe/Berlin'");
ok('C9', 'timestamptz: ein Zeitpunkt, Anzeige nach Sitzungszone');

assert.equal(await wert("SELECT '2027-03-01 10:00+05'::timestamp::text"),
  '2027-03-01 10:00:00');
assert.equal(lwert("SELECT datetime('2027-03-01 10:00+05:00')"),
  '2027-03-01 05:00:00');
ok('C10', 'timestamp verwirft den Versatz; SQLite rechnet nach UTC um');

const dst = (await q(`SELECT
  (timestamptz '2027-03-27 12:00' + interval '1 day')::text AS tag,
  (timestamptz '2027-03-27 12:00' + interval '24 hours')::text AS std,
  (timestamptz '2027-03-28 12:00' - timestamptz '2027-03-27 12:00')::text
    AS abstand`))[0];
assert.deepEqual(dst, { tag: '2027-03-28 12:00:00+02',
  std: '2027-03-28 13:00:00+02', abstand: '23:00:00' });
// Listing wörtlich: Ergebnisse stehen als Kommentare darunter
const zl = listing('k05-zeit');
const erwartetZl = [...zl.matchAll(/^-- (.+)$/gm)].map((m) => m[1].trim());
const anweisungen = zl.replace(/--.*$/gm, '').split(';')
  .map((t) => t.trim()).filter(Boolean);
assert.equal(anweisungen.length, 3);
await pg.exec(anweisungen[0]);
for (const [i, a] of anweisungen.slice(1).entries()) {
  assert.equal(await wert(`SELECT (${a.replace(/^SELECT /, '')})::text`), erwartetZl[i]);
}
ok('C11', 'Umstellung 28.3.2027: 1 Tag und 24 Stunden sind verschieden; Listing ausgeführt');

// C40: Ortszeiten, die es nicht oder zweimal gibt; "1 day" hängt an der Zone der Sitzung
assert.equal(await wert("SELECT timestamptz '2027-03-28 02:30'::text"),
  '2027-03-28 03:30:00+02');
assert.equal(await wert("SELECT timestamptz '2027-10-31 02:30'::text"),
  '2027-10-31 02:30:00+01');
// beide Instanten, die in Berlin 02:30 heißen
assert.equal(await wert(`SELECT (timestamptz '2027-10-31 02:30+01'
  - timestamptz '2027-10-31 02:30+02')::text`), '01:00:00');
const tagAb = "SELECT extract(epoch FROM (t + interval '1 day') - t)::int / 3600 "
  + "FROM (SELECT timestamptz '2027-03-27 12:00+01' AS t) AS x";
assert.equal(await wert(tagAb), 23);
await pg.exec("SET timezone = 'UTC'");
assert.equal(await wert(tagAb), 24);
await pg.exec("SET timezone = 'Europe/Berlin'");
ok('C40', '02:30 fehlt im März und kommt im Oktober zweimal; 1 day je nach Sitzungszone 23 oder 24 h');

assert.equal(await wert("SELECT (date '2027-03-15' + 28)::text"),
  '2027-04-12');
assert.equal(lwert("SELECT date('2027-03-15', '+28 days')"), '2027-04-12');
await pg.exec(`CREATE TABLE besuch (t timestamptz);
  INSERT INTO besuch VALUES ('2027-04-12 15:00'), ('2027-04-13 00:00')`);
const zahl = async (w) => Number(
  await wert(`SELECT count(*) FROM besuch WHERE ${w}`));
assert.equal(await zahl("t BETWEEN '2027-04-12' AND '2027-04-13'"), 2);
assert.equal(await zahl("t >= '2027-04-12' AND t < '2027-04-13'"), 1);
assert.equal(await zahl("t <= date '2027-04-12'"), 0);
ok('C12', 'Frist als date; BETWEEN zählt Mitternacht des Folgetags mit');

await pg.exec("SET timezone = 'Pacific/Kiritimati'");
const tag1 = await wert('SELECT current_date::text');
await pg.exec("SET timezone = 'Pacific/Pago_Pago'");
const tag2 = await wert('SELECT current_date::text');
assert.notEqual(tag1, tag2);
await pg.exec("SET timezone = 'Europe/Berlin'");
ok('C32', 'CURRENT_DATE hängt an der Zeitzone der Sitzung');

// ---------------------------------------------------------------- 5.4
assert.equal(await wert('SELECT 0.1::float8 + 0.2::float8 = 0.3::float8'),
  false);
assert.equal(await wert('SELECT 0.1::numeric + 0.2::numeric = 0.3'), true);
assert.equal(lwert('SELECT 0.1 + 0.2 = 0.3'), 0);
assert.equal(0.1 + 0.2 === 0.3, false);
const zehn = (await q(`SELECT sum(0.10::float8) AS f,
  sum(0.10::numeric)::text AS n, sum(10) AS c
  FROM generate_series(1, 10)`))[0];
console.log(`   zehnmal 0,10: float8 ${zehn.f}, numeric ${zehn.n}`);
assert.equal(zehn.f, 0.9999999999999999);
assert.equal(zehn.n, '1.00');
assert.equal(Number(zehn.c), 100);
ok('C13', 'Gleitkomma trifft Zehntel nicht, numeric und Cent schon');

const rund = (await q(`SELECT round(2.5::numeric)::text AS n,
  round(2.5::float8)::text AS f, 0.125::numeric(8,2)::text AS s,
  ('10.00'::money / 6)::text AS m,
  round(10.00 / 6, 2)::text AS g`))[0];
console.log(`   10,00 / 6: money ${rund.m}, numeric gerundet ${rund.g}`);
assert.deepEqual([rund.n, rund.f, rund.s], ['3', '2', '0.13']);
assert.deepEqual([rund.m, rund.g], ['$1.66', '1.67']);
ok('C14', 'numeric rundet die Mitte von null weg, float8 zur geraden Zahl');

// C33: NaN ist ein Wert von numeric und gilt als größer als jede Zahl
await pg.exec(`CREATE TABLE nur_positiv (betrag numeric(8,2) CHECK (betrag > 0));
  INSERT INTO nur_positiv VALUES ('NaN'), (2.50)`);
const nan = (await q(`SELECT sum(betrag)::text AS s, max(betrag)::text AS m,
  ('NaN'::numeric > 999999) AS gross FROM nur_positiv`))[0];
assert.deepEqual(nan, { s: 'NaN', m: 'NaN', gross: true });
await assert.rejects(pg.exec("INSERT INTO nur_positiv VALUES ('Infinity')"),
  (f) => /overflow/.test(f.message) && /infinite/.test(f.detail));
await pg.exec(`CREATE TABLE ohne_nan
  (betrag numeric(8,2) CHECK (betrag > 0 AND betrag <> 'NaN'))`);
await scheitert("INSERT INTO ohne_nan VALUES ('NaN')", /check/);
// das gemeinsame Schema weist NaN als Gebühr ab
await pg.exec(`INSERT INTO mitglied (name, anschrift, eintritt)
    VALUES ('Ada Berg', 'Hauptstr. 3', '2027-01-04');
  INSERT INTO ausleihe (exemplar_id, mitglied_id, von, faellig)
    VALUES (2, 1, '2027-01-04', date '2027-01-04' + 28);`);
await scheitert(`INSERT INTO gebuehr (ausleihe_id, betrag, entstanden)
  VALUES (1, 'NaN', '2027-02-02')`, /check/);
await pg.exec(`INSERT INTO gebuehr (ausleihe_id, betrag, entstanden)
  VALUES (1, 2.50, '2027-02-02')`);
console.log(`   CHECK (betrag > 0) mit NaN und 2,50: Summe ${nan.s}, Maximum ${nan.m}`);
ok('C33', 'NaN besteht betrag > 0 und macht die Summe zu NaN; mit <> NaN abgewiesen');

// C34: infinity in Datums- und Zeitspalten
await pg.exec(`CREATE TABLE frist_roh (von date NOT NULL, faellig date NOT NULL,
    CHECK (faellig >= von));
  INSERT INTO frist_roh VALUES ('2027-01-04', 'infinity');
  CREATE TABLE warte_roh (mitglied int, erfasst timestamptz NOT NULL);
  INSERT INTO warte_roh VALUES (1, '2027-03-15 14:07+01'), (2, '-infinity');`);
assert.equal(await wert('SELECT count(*)::int FROM frist_roh'), 1);
assert.equal(await wert('SELECT mitglied FROM warte_roh ORDER BY erfasst LIMIT 1'), 2);
const infCode = async (s) => {
  try { await pg.exec(s); } catch (f) { return f.code; }
  return 'angenommen';
};
const inf = [
  await infCode(`INSERT INTO mitglied (name, anschrift, eintritt)
    VALUES ('Ben Roth', 'Am Markt 1', 'infinity')`),
  await infCode("UPDATE ausleihe SET rueckgabe = 'infinity' WHERE ausleihe_id = 1"),
  await infCode(`INSERT INTO vormerkung (werk_id, mitglied_id, erfasst)
    VALUES (1, 1, '-infinity')`),
];
console.log(`   gemeinsames Schema: eintritt infinity ${inf[0]}, rueckgabe infinity ${
  inf[1]}, erfasst -infinity ${inf[2]}`);
assert.deepEqual(inf, ['23514', '23514', '23514']);
ok('C34', 'infinity besteht faellig >= von, -infinity steht vorn; das gemeinsame Schema weist beide ab');

assert.equal(await wert(
  'SELECT (round(10.00 / 3, 2) * 3)::text'), '9.99');
await pg.exec(`CREATE TABLE anteil (pos int PRIMARY KEY);
  INSERT INTO anteil VALUES (1), (2), (3)`);
const anteile = (await q(listing('k05-rest'))).map((z) => Number(z.cent));
assert.deepEqual(anteile, [334, 333, 333]);
assert.equal(anteile.reduce((a, b) => a + b), 1000);
// Grenze: das Listing gilt nur für Beträge ab 0; bei -1000 fehlt ein Cent
const negativ = (await q(listing('k05-rest').replace(/\b1000\b/g, '(-1000)')))
  .map((z) => Number(z.cent));
assert.equal(negativ.reduce((a, b) => a + b), -999);
ok('C15', 'Rest verteilt: 334 + 333 + 333 = 1000 Cent; gerundet nur 9,99; bei -1000 nur -999');

// ---------------------------------------------------------------- 5.5
assert.equal(await wert('SELECT (NULL = NULL) IS NULL'), true);
assert.equal(lwert('SELECT (NULL = NULL) IS NULL'), 1);
assert.equal(await wert('SELECT NULL IS NOT DISTINCT FROM NULL'), true);
assert.equal(await wert("SELECT ('a' || NULL) IS NULL"), true);
const wahr = (await q(`SELECT (true OR NULL) AS o, (false AND NULL) AS a,
  (true AND NULL) AS u, (NOT NULL::boolean) AS n`))[0];
assert.deepEqual(wahr, { o: true, a: false, u: null, n: null });
const rueck = `
  CREATE TABLE a5 (nr int, rueckgabe date);
  INSERT INTO a5 VALUES (1, '2027-03-01'), (2, '2027-03-09'), (3, NULL);`;
await pg.exec(rueck);
lite.exec(rueck);
for (const [bed, erwartet] of [
  ["rueckgabe < '2027-03-05'", 1],
  ["NOT (rueckgabe < '2027-03-05')", 1],
  ['rueckgabe IS NULL', 1],
  ["rueckgabe = NULL", 0]]) {
  const s = `SELECT count(*) AS n FROM a5 WHERE ${bed}`;
  assert.equal(Number(await wert(s)), erwartet);
  assert.equal(lwert(s), erwartet);
}
ok('C16', 'WHERE behält nur wahr; eine Zeile fällt aus beiden Hälften');

const nichtIn = `
  CREATE TABLE m5 (id int);
  CREATE TABLE v5 (mitglied int);
  INSERT INTO m5 VALUES (1), (2);
  INSERT INTO v5 VALUES (1), (NULL);`;
await pg.exec(nichtIn);
lite.exec(nichtIn);
const n1 = 'SELECT count(*) FROM m5 WHERE id NOT IN (SELECT mitglied FROM v5)';
const n2 = `SELECT count(*) FROM m5 WHERE NOT EXISTS
  (SELECT 1 FROM v5 WHERE v5.mitglied = m5.id)`;
assert.equal(Number(await wert(n1)), 0);
assert.equal(lwert(n1), 0);
assert.equal(Number(await wert(n2)), 1);
assert.equal(lwert(n2), 1);
// Listing wörtlich: zwei Abfragen, 0 und 1 Zeile
const teile = listing('k05-notin').replace(/--.*$/gm, '')
  .split(';').map((t) => t.trim()).filter(Boolean);
assert.equal(teile.length, 2);
for (const [i, n] of [[0, 0], [1, 1]]) {
  assert.equal(Number(await wert(teile[i])), n);
  assert.equal(lwert(teile[i]), n);
}
ok('C17', 'NOT IN mit NULL liefert nichts, NOT EXISTS das Mitglied 2');

const regeln = `
  CREATE TABLE p5 (betrag int CHECK (betrag > 0), mail text UNIQUE,
    art text DEFAULT 'Buch');
  INSERT INTO p5 (betrag, mail) VALUES (NULL, NULL), (NULL, NULL);
  INSERT INTO p5 (betrag, art) VALUES (1, NULL);`;
await pg.exec(regeln);
lite.exec(regeln);
for (const [s, erwartet] of [
  ['SELECT count(*) FROM p5', 3],
  ["SELECT count(*) FROM p5 WHERE art = 'Buch'", 2],
  ['SELECT count(*) FROM p5 WHERE art IS NULL', 1]]) {
  assert.equal(Number(await wert(s)), erwartet);
  assert.equal(lwert(s), erwartet);
}
await pg.exec('CREATE TABLE p6 (mail text UNIQUE NULLS NOT DISTINCT)');
await pg.exec('INSERT INTO p6 VALUES (NULL)');
await scheitert('INSERT INTO p6 VALUES (NULL)', /duplicate/);
ok('C18', 'CHECK und UNIQUE lassen NULL durch; NULL schlägt die Vorgabe');

// C36: UNIQUE über zwei Spalten mit einem NULL; alternativer Schlüssel braucht NOT NULL
const paar = `CREATE TABLE paar5 (a int NOT NULL, b int, UNIQUE (a, b));
  INSERT INTO paar5 VALUES (1, NULL), (1, NULL);`;
await pg.exec(paar);
lite.exec(paar);
assert.equal(await wert('SELECT count(*)::int FROM paar5'), 2);
assert.equal(lwert('SELECT count(*) FROM paar5'), 2);
await pg.exec(`CREATE TABLE paar6 (a int NOT NULL, b int, UNIQUE NULLS NOT DISTINCT (a, b));
  INSERT INTO paar6 VALUES (1, NULL)`);
await scheitert('INSERT INTO paar6 VALUES (1, NULL)', /duplicate/);
// im gemeinsamen Schema: Werke ohne ISBN beliebig oft, Exemplar ohne Signatur nie
await pg.exec("INSERT INTO werk (titel) VALUES ('Ohne Nummer 1'), ('Ohne Nummer 2')");
assert.equal(await wert('SELECT count(*)::int FROM werk WHERE isbn IS NULL'), 2);
await scheitert("INSERT INTO exemplar (werk_id, signatur) VALUES (1, NULL)", /null value/);
ok('C36', 'UNIQUE (a, b) nimmt (1, NULL) zweimal; ISBN darf fehlen, Signatur nicht');

const len = (await q(`SELECT char_length('Müller') AS z,
  octet_length('Müller') AS b, char_length(U&'\\+01F4DA') AS ez,
  octet_length(U&'\\+01F4DA') AS eb`))[0];
assert.deepEqual(len, { z: 6, b: 7, ez: 1, eb: 4 });
assert.equal(await wert("SELECT '01067'::int"), 1067);
lite.exec("CREATE TABLE plz (a INTEGER, b TEXT)");
lite.exec("INSERT INTO plz VALUES ('01067', '01067')");
assert.deepEqual(l('SELECT a, b FROM plz'), [{ a: 1067, b: '01067' }]);
ok('C19', 'Zeichen sind nicht Bytes; als Zahl verliert 01067 die Null');

const nf = (await q(`SELECT
  'Müller' = normalize('Müller', NFD) AS roh,
  char_length(normalize('Müller', NFD)) AS lang,
  'Müller' = normalize(normalize('Müller', NFD), NFC) AS norm`))[0];
assert.deepEqual(nf, { roh: false, lang: 7, norm: true });
assert.equal(lwert(`SELECT 'M' || char(252) || 'ller'
  = 'Mu' || char(776) || 'ller'`), 0);
await pg.exec('CREATE TABLE nfc (name text CHECK (name IS NFC NORMALIZED))');
await pg.exec("INSERT INTO nfc VALUES ('Müller')");
await scheitert("INSERT INTO nfc VALUES (normalize('Müller', NFD))", /check/);
// varchar(n) zählt Codepunkte: die zerlegte Schreibweise braucht einen mehr
await pg.exec("CREATE TABLE sechs (s varchar(6)); INSERT INTO sechs VALUES ('Müller')");
await scheitert("INSERT INTO sechs VALUES (normalize('Müller', NFD))", /too long/);
ok('C20', 'zerlegtes ü erst normalisiert gleich; IS NFC NORMALIZED weist es ab; passt nicht in varchar(6)');

assert.equal(lwert("SELECT 'ADA' = 'ada' COLLATE NOCASE"), 1);
assert.equal(lwert("SELECT 'MÜLLER' = 'müller' COLLATE NOCASE"), 0);
ok('C21', 'SQLite NOCASE faltet nur die ASCII-Buchstaben');

await pg.exec(`CREATE TABLE konto (mail text NOT NULL);
  CREATE UNIQUE INDEX konto_mail ON konto (lower(mail));
  INSERT INTO konto VALUES ('Ada@example.org')`);
await scheitert("INSERT INTO konto VALUES ('ada@example.org')", /duplicate/);
// lower() gleicht keine Normalformen an:
await pg.exec(`INSERT INTO konto VALUES ('müller@example.org');
  INSERT INTO konto
    VALUES (normalize('müller@example.org', NFD))`);
assert.equal(await wert(`SELECT count(*)::int FROM konto
  WHERE normalize(mail, NFC) = 'müller@example.org'`), 2);
assert.equal(await wert(`SELECT lower('MÜLLER' COLLATE "C")`), 'mÜller');
assert.equal(await wert(`SELECT casefold('MÜLLER' COLLATE "C")`), 'mÜller');
assert.equal(await wert(
  `SELECT casefold('MÜLLER' COLLATE pg_unicode_fast)`), 'müller');
ok('C22', 'Index über lower(): Normalform bleibt; Kollation C lässt Ü groß');

// ------------------------------------------------------------- Ergänzungen
assert.equal(await wert(
  "SELECT (date '2027-03-31' + interval '1 month')::date::text"),
  '2027-04-30');
assert.equal(lwert("SELECT date('2027-03-31', '+1 month')"), '2027-05-01');
assert.equal(lwert("SELECT date('2027-03-31', '+1 month', 'floor')"),
  '2027-04-30');
ok('C24', 'ein Monat nach dem 31.3.: PostgreSQL 30.4., SQLite ohne floor 1.5.');

const reihe = (await q(`SELECT sum(round(x, 2))::text AS einzeln,
  round(sum(x), 2)::text AS summe
  FROM (VALUES (0.125), (0.125), (0.125)) AS t(x)`))[0];
assert.deepEqual(reihe, { einzeln: '0.39', summe: '0.38' });
ok('C25', 'erst runden, dann addieren: 0,39; erst addieren: 0,38');

const leer = `CREATE TABLE le (name text NOT NULL);
  INSERT INTO le VALUES ('')`;
await pg.exec(leer);
lite.exec(leer);
const s26 = 'SELECT count(*) FROM le WHERE name IS NULL';
assert.equal(Number(await wert(s26)), 0);
assert.equal(lwert(s26), 0);
await pg.exec(`DELETE FROM le;
  ALTER TABLE le ADD CHECK (btrim(name) <> '')`);
await scheitert("INSERT INTO le VALUES ('')", /check/);
await scheitert("INSERT INTO le VALUES ('   ')", /check/);
// btrim entfernt in der Vorgabe nur Leerzeichen:
await pg.exec("INSERT INTO le VALUES (E'\\t')");
await pg.exec('CREATE TABLE le2 (name text CHECK (name ~ \'[^[:space:]]\'))');
await scheitert("INSERT INTO le2 VALUES (E'\\t')", /check/);
await scheitert("INSERT INTO le2 VALUES ('  ')", /check/);
await pg.exec("INSERT INTO le2 VALUES ('Ada')");
// Das gemeinsame Schema trägt die Regel:
await scheitert(`INSERT INTO mitglied (name, anschrift, eintritt)
  VALUES ('  ', 'x', '2027-01-01')`, /check/);
ok('C26', 'leerer Text ist nicht NULL; CHECK mit btrim, Tabulator bleibt');

lite.exec(`CREATE TABLE s5 (n TEXT COLLATE NOCASE);
  CREATE INDEX s5_n ON s5 (n);`);
const lplan = (s) => l(`EXPLAIN QUERY PLAN ${s}`).map((z) => z.detail).join(' | ');
assert.doesNotMatch(lplan('SELECT n FROM s5 ORDER BY n'), /TEMP B-TREE/);
assert.match(lplan('SELECT n FROM s5 ORDER BY n COLLATE BINARY'),
  /TEMP B-TREE/);
ok('C31', 'SQLite: Index erbt die Sortierfolge der Spalte');

await pg.exec(`INSERT INTO person (name) VALUES ('Cem Kaya');
  INSERT INTO werk_person VALUES (1, 1, 'Text'), (1, 1, 'Bild')`);
await scheitert("INSERT INTO werk_person VALUES (1, 1, 'Text')",
  /duplicate/);
ok('C27', 'zusammengesetzter Schlüssel: zwei Rollen ja, dieselbe zweimal nein');

// ---------------------------------------------------------- Zum Nachprüfen
await pg.exec(`CREATE TABLE zehn (
  mitgliedsnummer int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name            text NOT NULL,
  postleitzahl    text,
  isbn            text CHECK (isbn ~ '^[0-9]{13}$'),
  jahr            int,
  eintritt        date NOT NULL DEFAULT current_date,
  faellig         date NOT NULL,
  rueckgabe       date,
  vorgemerkt      timestamptz NOT NULL DEFAULT now(),
  mahngebuehr     numeric(8,2) CHECK (mahngebuehr > 0 AND mahngebuehr <> 'NaN'))`);
await pg.exec(`INSERT INTO zehn (name, postleitzahl, faellig)
  VALUES ('Ada Berg', '01067', '2027-04-12')`);
for (const [s, m] of [
  ["INSERT INTO zehn (faellig) VALUES ('2027-04-12')", /null value/],
  ["INSERT INTO zehn (name) VALUES ('x')", /null value/],
  ["INSERT INTO zehn (name, faellig) VALUES ('x', '2027-02-30')",
    /out of range/],
  ["INSERT INTO zehn (name, faellig, isbn) VALUES ('x', '2027-04-12', '12')",
    /check/],
  [`INSERT INTO zehn (name, faellig, mahngebuehr)
    VALUES ('x', '2027-04-12', 0)`, /check/],
  [`INSERT INTO zehn (name, faellig, mahngebuehr)
    VALUES ('x', '2027-04-12', 'NaN')`, /check/],
  [`INSERT INTO zehn (name, faellig, mahngebuehr)
    VALUES ('x', '2027-04-12', 1000000)`, /overflow/]]) {
  await scheitert(s, m);
}
assert.equal(await wert('SELECT postleitzahl FROM zehn'), '01067');
ok('C23', 'Lösung der Übung: sieben falsche Einfügungen scheitern');

await pg.close();
lite.close();

// -------------------------------------------- 5.6 mit PostgreSQL-Server (19.0) und ICU
const bin = process.env.PG_BIN ?? 'C:/Program Files/PostgreSQL/19/bin';
const arbeit = process.env.PG_ARBEIT ?? join(tmpdir(), 'pg05');
const port = process.env.PG05_PORT ?? '54305';
if (!existsSync(join(bin, 'initdb.exe')) && !existsSync(join(bin, 'initdb'))) {
  (await import('./umgebung.mjs')).ueberspringe(['C28', 'C29', 'C30'], 'kein PostgreSQL-Server gefunden (PG_BIN)');
  await new Promise((r) => setTimeout(r, 200));
  process.exit();
}
const daten = join(arbeit, 'daten');
rmSync(daten, { recursive: true, force: true });
mkdirSync(arbeit, { recursive: true });
const lauf = (prog, args, opt = {}) => execFileSync(join(bin, prog), args,
  { encoding: 'utf8', ...opt });
lauf('initdb', ['-D', daten, '-U', 'pruef', '-E', 'UTF8', '--locale=C',
  '--auth=trust']);
lauf('pg_ctl', ['-D', daten, '-l', join(arbeit, 'log.txt'), '-w', '-o',
  `-p ${port} -c listen_addresses=127.0.0.1`, 'start'], { stdio: 'ignore' });
try {
  const sql = (s) => {
    const datei = join(arbeit, 'frage.sql');
    writeFileSync(datei, `SET client_min_messages = warning;\n${s}`, 'utf8');
    return lauf('psql', ['-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1',
      '-h', '127.0.0.1', '-p', port, '-U', 'pruef', '-d', 'postgres',
      '-f', datei], { env: { ...process.env, PGCLIENTENCODING: 'UTF8' },
      stdio: ['ignore', 'pipe', 'pipe'] }).trim().split(/\r?\n/);
  };
  console.log(sql('SELECT version()')[0].split(',')[0]);
  sql(`CREATE TABLE n (name text);
    INSERT INTO n VALUES ('Muffler'), ('Mueller'), ('Muller'), ('Müller'),
      ('Mulz'), ('muster'), ('Özdemir'), ('Zander');
    CREATE TABLE mitglied (name text);
    INSERT INTO mitglied SELECT name FROM n;`);
  // Listing wörtlich: legt de_wb und de_tb an und sortiert mitglied nach de_wb
  const ausListing = sql(listing('k05-koll'));
  console.log(`   ICU-Kollationsversion von de_wb: ${
    sql("SELECT collversion FROM pg_collation WHERE collname = 'de_wb'")[0]}`);
  const folgen = {};
  for (const k of ['"C"', 'de_wb', 'de_tb']) {
    folgen[k] = sql(`SELECT name FROM n ORDER BY name COLLATE ${k}`);
    console.log(`   ${k}: ${folgen[k].join(', ')}`);
  }
  assert.deepEqual(folgen['"C"'], ['Mueller', 'Muffler', 'Muller', 'Mulz',
    'Müller', 'Zander', 'muster', 'Özdemir']);
  assert.deepEqual(folgen.de_wb, ['Mueller', 'Muffler', 'Muller', 'Müller',
    'Mulz', 'muster', 'Özdemir', 'Zander']);
  assert.deepEqual(folgen.de_tb, ['Mueller', 'Müller', 'Muffler', 'Muller',
    'Mulz', 'muster', 'Özdemir', 'Zander']);
  assert.deepEqual(ausListing, folgen.de_wb);
  ok('C28', 'Byte-Folge, Wörterbuch und Telefonbuch ordnen verschieden; Listing ausgeführt');

  sql(`CREATE COLLATION ohne_gross (provider = icu,
      locale = 'und-u-ks-level2', deterministic = false);
    CREATE TABLE k (mail text COLLATE ohne_gross UNIQUE);
    INSERT INTO k VALUES ('müller@example.org');`);
  assert.throws(() => sql("INSERT INTO k VALUES ('MÜLLER@example.org')"),
    (f) => /duplicate key/.test(f.stderr));
  assert.deepEqual(sql(
    "SELECT count(*) FROM k WHERE mail = 'Müller@Example.org'"), ['1']);
  ok('C29', 'nichtdeterministische Kollation: Vergleich und UNIQUE ohne Groß');

  sql(`CREATE TABLE gross (name text);
    INSERT INTO gross SELECT 'n' || g FROM generate_series(1, 20000) AS g;
    CREATE INDEX gross_c ON gross (name COLLATE "C");
    ANALYZE gross;`);
  const plan = (k) => sql(`SET enable_seqscan = off;
    EXPLAIN (COSTS OFF) SELECT * FROM gross
    ORDER BY name COLLATE ${k} LIMIT 5;`).join(' | ');
  // Passend: der Index liefert die Reihenfolge. Sonst wird neu sortiert.
  assert.match(plan('"C"'), /Index.*gross_c/);
  assert.doesNotMatch(plan('"C"'), /Sort/);
  assert.match(plan('de_wb'), /Sort Key/);
  console.log(`   Plan mit C: ${plan('"C"')}`);
  console.log(`   Plan mit de_wb: ${plan('de_wb')}`);
  ok('C30', 'ein Index dient nur Abfragen mit seiner Kollation');

  // C37: Messreihe zur Indexgröße (Werte in Abschnitt 5.2 und Abbildung k05-index).
  // Fünf Läufe je Schlüsseltyp, je Lauf neue Tabelle, 200 Einfügungen zu 1000 Zeilen,
  // jede in eigener Transaktion; Größe des Primärschlüsselindex alle 40 Einfügungen.
  // Die Reihenfolge der Typen wechselt von Lauf zu Lauf. Rohwerte zusätzlich als CSV
  // in den Ordner MESSDATEN, falls gesetzt.
  if (Number(sql("SELECT current_setting('server_version_num')")[0]) < 180000) {
    (await import('./umgebung.mjs')).ueberspringe(['C37'], 'uuidv7() erst ab PostgreSQL 18');
  } else {
    sql('CREATE EXTENSION pgstattuple');
    console.log('   Einstellungen: ' + ['block_size', 'shared_buffers', 'fsync',
      'synchronous_commit', 'full_page_writes', 'autovacuum', 'max_parallel_workers_per_gather']
      .map((n) => `${n}=${sql(`SELECT current_setting('${n}')`)[0]}`).join(', '));
    const LAEUFE = 5;
    const reihen = {};
    const roh = ['lauf;typ;zeilen;index_bytes;blattdichte_prozent'];
    for (let lauf_nr = 1; lauf_nr <= LAEUFE; lauf_nr += 1) {
      const folge = typen.map((_, i) => typen[(i + lauf_nr - 1) % typen.length]);
      for (const [name, spalte] of folge) {
        let skript = `DROP TABLE IF EXISTS m;
          CREATE TABLE m (id ${spalte} PRIMARY KEY, n int);\n`;
        for (let block = 1; block <= 200; block += 1) {
          skript += 'INSERT INTO m (n) SELECT g FROM generate_series(1, 1000) AS g;\n';
          if (block % 40 === 0) skript += "SELECT pg_relation_size('m_pkey');\n";
        }
        skript += `SELECT count(*) FROM m;
          SELECT avg_leaf_density FROM pgstatindex('m_pkey');`;
        const aus = sql(skript);
        assert.equal(aus.length, 7);
        assert.equal(aus[5], '200000');
        const bytes = aus.slice(0, 5).map(Number);
        (reihen[name] ??= []).push({ bytes, dichte: Number(aus[6]) });
        bytes.forEach((b, i) => roh.push(
          `${lauf_nr};${name};${(i + 1) * 40000};${b};${i === 4 ? aus[6] : ''}`));
        console.log(`   Lauf ${lauf_nr} ${name}: ${bytes.map((b) => (b / 1048576).toFixed(2))
          .join('  ')} MiB, Blattdichte ${aus[6]} %`);
      }
    }
    const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
    const med = {};
    for (const [name] of typen) {
      med[name] = [0, 1, 2, 3, 4].map((i) => median(reihen[name].map((r) => r.bytes[i])));
      const ende = reihen[name].map((r) => r.bytes[4] / 1048576);
      console.log(`   Median ${name}: ${med[name].map((b) => (b / 1048576).toFixed(2))
        .join('  ')} MiB; bei 200000 Zeilen ${Math.min(...ende).toFixed(2)} bis ${
        Math.max(...ende).toFixed(2)}; Blattdichte Median ${
        median(reihen[name].map((r) => r.dichte)).toFixed(1)} %`);
    }
    if (process.env.MESSDATEN) {
      mkdirSync(process.env.MESSDATEN, { recursive: true });
      writeFileSync(join(process.env.MESSDATEN, 'k05-indexgroesse.csv'),
        `${roh.join('\n')}\n`, 'utf8');
    }
    // Aussage des Kapitels: die Reihenfolge gilt in jedem einzelnen Lauf.
    for (let i = 0; i < LAEUFE; i += 1) {
      assert.ok(reihen.bigint[i].bytes[4] < reihen.uuidv7[i].bytes[4]);
      assert.ok(reihen.uuidv7[i].bytes[4] < reihen.uuidv4[i].bytes[4]);
      assert.ok(reihen.uuidv4[i].dichte < reihen.uuidv7[i].dichte);
    }
    ok('C37', 'fünf Läufe: Index bigint < uuidv7 < uuidv4, Blattseiten bei uuidv4 schlechter gefüllt');
  }
} finally {
  lauf('pg_ctl', ['-D', daten, '-m', 'fast', '-w', 'stop'], { stdio: 'ignore' });
  rmSync(daten, { recursive: true, force: true });
}
