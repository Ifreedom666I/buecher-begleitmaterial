// Prüfprogramm zu Kapitel 10. Aufruf im Ordner manuskript:
//   node pruefprogramme/kapitel-10.mjs
// Die Listings des Kapitels werden aus kapitel-10.tex gelesen und so ausgeführt, wie sie dort stehen.
// Teil 1 läuft mit PostgreSQL (PGlite) und SQLite (node:sqlite).
// Teil 2 braucht zwei Sitzungen und einen echten Server. Er läuft nur,
// wenn PG_BIN (Ordner mit initdb, pg_ctl, psql) und PG10_DIR (leerer
// Ordner für einen Wegwerf-Cluster) gesetzt sind; PG10_PORT ist 54310.
// Messungen (H38, H39): je Anweisung 3 verworfene Aufwärmläufe, dann MESS_WH (Vorgabe 15) gewertete
//   Läufe; das Umfüllen wird MESS_WH_UMFUELLEN (Vorgabe 5) mal nach einem Aufwärmlauf wiederholt.
//   Ausgegeben werden Median, Quartile, Spanne und Ausreißer (außerhalb des 1,5-fachen
//   Quartilsabstands). MESS_MAXLAST: vor jeder Reihe warten, bis die CPU-Last in Prozent darunter
//   liegt (Vorgabe 100). MESSDATEN: Ordner für die Rohdaten als CSV.
// Messwerte hängen vom Rechner ab; die Prüfungen verlangen nur die Richtung.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, rmSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';

const { PGlite } = await (await import('./umgebung.mjs')).ladePGlite();
const pg = await PGlite.create();

const tex = (await import('./umgebung.mjs')).kapitelText(10)
  .replace(/\r/g, '');
const listing = (label) => {
  const m = [...tex.matchAll(
    /\\begin\{lstlisting\}\[([^\n]*)\]\n([\s\S]*?)\\end\{lstlisting\}/g)]
    .find((x) => x[1].includes(`label={${label}}`));
  assert.ok(m, `Listing ${label} fehlt`);
  return m[2];
};

const ok = (nr, text) => console.log(`${nr} bestanden: ${text}`);
const zeilen = async (s) => (await pg.query(s)).rows;
const wert = async (s) => Object.values((await zeilen(s))[0])[0];
const zahl = async (s) => Number(await wert(s));

const pgv = await wert('SELECT version()');
const lite0 = new DatabaseSync(':memory:');
const lv = lite0.prepare('SELECT sqlite_version() AS v').get().v;
lite0.close();
console.log(`${pgv.split(' ').slice(0, 2).join(' ')}, SQLite ${lv}`);

// ------------------------------------------------------------------ 10.1
// Kleiner Migrationslauf: Nummer, Prüfsumme, eine Transaktion je Schritt.
const summe = (s) => createHash('sha256').update(s).digest('hex').slice(0, 12);
const migrationen = [
  [1, `CREATE TABLE mitglied (mitglied_id int GENERATED ALWAYS AS IDENTITY
       PRIMARY KEY, name text NOT NULL)`],
  [2, `ALTER TABLE mitglied ADD COLUMN anrede_name text`],
];
async function migriere(db, liste) {
  await db.exec(`CREATE TABLE IF NOT EXISTS schema_version
    (nummer int PRIMARY KEY, pruefsumme text NOT NULL)`);
  const getan = new Map((await db.zeilen('SELECT * FROM schema_version'))
    .map((z) => [Number(z.nummer), z.pruefsumme]));
  const neu = [];
  for (const [nr, sql] of [...liste].sort((a, b) => a[0] - b[0])) {
    if (getan.has(nr)) {
      if (getan.get(nr) !== summe(sql)) {
        throw new Error(`Migration ${nr} wurde nachtraeglich geaendert`);
      }
      continue;
    }
    await db.exec('BEGIN');
    try {
      await db.exec(sql);
      await db.exec(`INSERT INTO schema_version
        VALUES (${nr}, '${summe(sql)}')`);
      await db.exec('COMMIT');
    } catch (fehler) {
      await db.exec('ROLLBACK');
      throw fehler;
    }
    neu.push(nr);
  }
  return neu;
}
const lite = new DatabaseSync(':memory:');
const beide = [
  { name: 'PostgreSQL', exec: (s) => pg.exec(s), zeilen },
  {
    name: 'SQLite',
    exec: async (s) => lite.exec(s.replace(
      'int GENERATED ALWAYS AS IDENTITY\n       PRIMARY KEY', 'INTEGER PRIMARY KEY')),
    zeilen: async (s) => lite.prepare(s).all().map((z) => ({ ...z })),
  },
];
for (const db of beide) {
  assert.deepEqual(await migriere(db, migrationen), [1, 2]);
}
ok('H1', 'zwei Migrationen laufen in beiden Systemen und werden vermerkt');
for (const db of beide) {
  assert.deepEqual(await migriere(db, migrationen), []);
}
ok('H2', 'zweiter Lauf wendet nichts an');
for (const db of beide) {
  const anders = [migrationen[0],
    [2, 'ALTER TABLE mitglied ADD COLUMN anrede text']];
  await assert.rejects(migriere(db, anders), /nachtraeglich geaendert/);
}
ok('H3', 'geänderte, schon angewandte Migration fällt an der Prüfsumme auf');
for (const db of beide) {
  const kaputt = [...migrationen, [3,
    `ALTER TABLE mitglied ADD COLUMN telefon text;
     INSERT INTO gibt_es_nicht VALUES (1)`]];
  await assert.rejects(migriere(db, kaputt), /gibt_es_nicht/);
  await assert.rejects(async () =>
    db.zeilen('SELECT telefon FROM mitglied'), /telefon/);
  const n = await db.zeilen('SELECT count(*) AS n FROM schema_version');
  assert.equal(Number(n[0].n), 2);
}
ok('H4', 'gescheiterte Migration: Spalte und Vermerk sind zurückgerollt');

await pg.exec('CREATE INDEX mitglied_anrede ON mitglied (anrede_name)');
await pg.exec('CREATE INDEX IF NOT EXISTS mitglied_anrede ON mitglied (name)');
assert.match(await wert(`SELECT indexdef FROM pg_indexes
  WHERE indexname = 'mitglied_anrede'`), /\(anrede_name\)/);
await pg.exec('CREATE TABLE IF NOT EXISTS mitglied (ganz_anders int)');
await assert.rejects(pg.query('SELECT ganz_anders FROM mitglied'));
lite.exec('CREATE TABLE IF NOT EXISTS mitglied (ganz_anders int)');
assert.throws(() => lite.prepare('SELECT ganz_anders FROM mitglied'));
ok('H5', 'IF NOT EXISTS prüft nur den Namen, nicht den Inhalt');
lite.close();
await pg.exec(listing('lst:k10-schritt'));
assert.equal(Number(await wert('SELECT count(*) FROM schema_version')), 3);
await pg.query('SELECT vorname, nachname FROM mitglied');
console.log('   Listing lst:k10-schritt ausgeführt');
await pg.exec('DROP TABLE mitglied; DROP TABLE schema_version');

// ------------------------------------------------------------------ 10.2
await pg.exec(`CREATE TABLE mitglied (
  mitglied_id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL);
INSERT INTO mitglied (name) VALUES
  ('Ada Berg'), ('Jan van der Meer'), ('Luisa Maria Ortega Blanco'),
  ('Sari'), ('Chen Wei')`);
const datei = () => wert("SELECT pg_relation_filenode('mitglied')");
let vorher = await datei();
await pg.exec(`ALTER TABLE mitglied
  ADD COLUMN vorname text, ADD COLUMN nachname text`);
assert.equal(await datei(), vorher);
ok('H6', 'neue Spalten ohne Vorgabewert: Tabelle wird nicht neu geschrieben');

await pg.exec("ALTER TABLE mitglied ADD COLUMN aktiv boolean DEFAULT true");
assert.equal(await datei(), vorher);
assert.equal(await zahl('SELECT count(*) FROM mitglied WHERE aktiv'), 5);
await pg.exec(`ALTER TABLE mitglied
  ADD COLUMN stand timestamptz DEFAULT clock_timestamp()`);
assert.notEqual(await datei(), vorher);
ok('H7', 'feste Vorgabe: kein Neuschreiben; flüchtige Vorgabe: Neuschreiben');
await pg.exec('ALTER TABLE mitglied DROP COLUMN aktiv, DROP COLUMN stand');

// naive Zerlegung am letzten Leerzeichen
const naiv = await zeilen(`SELECT name,
  CASE WHEN position(' ' IN name) = 0 THEN name
       ELSE regexp_replace(name, '\\s+\\S+$', '') END AS vor,
  CASE WHEN position(' ' IN name) = 0 THEN NULL
       ELSE regexp_replace(name, '^.*\\s', '') END AS nach
  FROM mitglied ORDER BY mitglied_id`);
for (const z of naiv) console.log(`   ${z.name} -> ${z.vor} | ${z.nach}`);
const k = Object.fromEntries(naiv.map((z) => [z.name, [z.vor, z.nach]]));
assert.deepEqual(k['Ada Berg'], ['Ada', 'Berg']);
assert.deepEqual(k['Jan van der Meer'], ['Jan van der', 'Meer']);
assert.deepEqual(k['Luisa Maria Ortega Blanco'], ['Luisa Maria Ortega', 'Blanco']);
assert.deepEqual(k.Sari, ['Sari', null]);
assert.deepEqual(k['Chen Wei'], ['Chen', 'Wei']);
ok('H8', 'Zerlegung am letzten Leerzeichen liefert falsche Namensteile');

// nur eindeutige Fälle füllen, der Rest bleibt zur Prüfung stehen
await pg.exec(`UPDATE mitglied SET
  vorname = split_part(name, ' ', 1), nachname = split_part(name, ' ', 2)
  WHERE name ~ '^\\S+ \\S+$'`);
const offen = await zeilen(
  'SELECT name FROM mitglied WHERE vorname IS NULL ORDER BY mitglied_id');
assert.deepEqual(offen.map((z) => z.name),
  ['Jan van der Meer', 'Luisa Maria Ortega Blanco', 'Sari']);
assert.equal(await wert(
  "SELECT vorname FROM mitglied WHERE name = 'Chen Wei'"), 'Chen');
ok('H9', 'drei Fälle bleiben offen; "Chen Wei" rutscht trotz Filter durch');

await assert.rejects(
  pg.query('ALTER TABLE mitglied ALTER COLUMN nachname SET NOT NULL'),
  /null values/);
ok('H10', 'NOT NULL auf dem Nachnamen scheitert an echten Namen');

// Nachziehen in Portionen: Bereichsschleife gegen Restschleife
await pg.exec(`CREATE TABLE posten (id int PRIMARY KEY, alt text, neu text);
  INSERT INTO posten SELECT g, 'x', NULL FROM generate_series(1, 100) g;
  INSERT INTO posten SELECT g, 'x', NULL FROM generate_series(501, 600) g`);
let von = 1, getan;
do {
  getan = (await pg.query(`UPDATE posten SET neu = alt
    WHERE id >= ${von} AND id < ${von + 50} AND neu IS NULL`)).affectedRows;
  von += 50;
} while (getan > 0);
assert.equal(await zahl('SELECT count(*) FROM posten WHERE neu IS NULL'), 100);
ok('H11', 'Schleife über ID-Bereiche endet an der Lücke: 100 Zeilen fehlen');
// eine Zeile ohne alten Wert: ohne "alt IS NOT NULL" fände die Schleife kein Ende
await pg.exec('INSERT INTO posten VALUES (601, NULL, NULL)');
const portion = listing('lst:k10-portion');
let laeufe = 0;
do {
  getan = (await pg.query(portion)).affectedRows;
  laeufe += 1;
  assert.ok(laeufe < 20);
} while (getan > 0);
assert.equal(await zahl(
  'SELECT count(*) FROM posten WHERE neu IS NULL AND alt IS NOT NULL'), 0);
assert.equal(laeufe, 3);
const ohne = portion.replace(/\s+AND alt IS NOT NULL/, '');
assert.notEqual(ohne, portion);
for (let i = 0; i < 3; i += 1) {
  assert.equal((await pg.query(ohne)).affectedRows, 1);
}
ok('H12', 'Schleife über offene Zeilen füllt alle; ohne alt IS NOT NULL endlos');

// ------------------------------------------------------------------ 10.3
await pg.exec(`CREATE TABLE exemplar (exemplar_id int PRIMARY KEY);
  CREATE TABLE ausleihe (ausleihe_id int PRIMARY KEY, exemplar_id int,
    von date, rueckgabe date);
  INSERT INTO exemplar SELECT generate_series(1, 5);
  INSERT INTO ausleihe VALUES (1, 1, '2026-11-01', NULL)`);
async function sperren(sql, tabelle = 'ausleihe') {
  await pg.exec('BEGIN');
  await pg.exec(sql);
  const z = await zeilen(`SELECT mode FROM pg_locks
    WHERE relation = '${tabelle}'::regclass ORDER BY mode`);
  await pg.exec('ROLLBACK');
  return z.map((x) => x.mode);
}
const hat = async (sql, modus, tabelle) => {
  const m = await sperren(sql, tabelle);
  console.log(`   ${modus.padEnd(24)} ${sql.replace(/\s+/g, ' ')}`);
  assert.ok(m.includes(modus), `${sql}: ${m}`);
};
await hat('SELECT * FROM ausleihe', 'AccessShareLock');
await hat('UPDATE ausleihe SET rueckgabe = NULL', 'RowExclusiveLock');
await hat('ALTER TABLE ausleihe ADD COLUMN notiz text', 'AccessExclusiveLock');
await hat('ALTER TABLE ausleihe RENAME COLUMN von TO beginn',
  'AccessExclusiveLock');
await hat('CREATE INDEX ON ausleihe (exemplar_id)', 'ShareLock');
const fk = `ALTER TABLE ausleihe ADD CONSTRAINT fk_ex
  FOREIGN KEY (exemplar_id) REFERENCES exemplar NOT VALID`;
await hat(fk, 'ShareRowExclusiveLock');
await hat(fk, 'ShareRowExclusiveLock', 'exemplar');
await hat(`ALTER TABLE ausleihe ADD CONSTRAINT c_von
  CHECK (von IS NOT NULL) NOT VALID`, 'AccessExclusiveLock');
await pg.exec(`ALTER TABLE ausleihe ADD CONSTRAINT c_von
  CHECK (von IS NOT NULL) NOT VALID`);
const v = await sperren('ALTER TABLE ausleihe VALIDATE CONSTRAINT c_von');
console.log(`   VALIDATE: ${v.join(', ')}`);
assert.ok(v.includes('ShareUpdateExclusiveLock'));
assert.ok(!v.includes('AccessExclusiveLock'));
ok('H13', 'Sperrstufen der Anweisungen aus pg_locks');
await assert.rejects(pg.exec(
  'CREATE INDEX CONCURRENTLY a_i ON ausleihe (von); SELECT 1'),
/cannot run inside a transaction block|cannot be executed within/);
await pg.exec('BEGIN');
await assert.rejects(
  pg.query('CREATE INDEX CONCURRENTLY a_i ON ausleihe (von)'),
  /cannot run inside a transaction block/);
await pg.exec('ROLLBACK');
ok('H14', 'CREATE INDEX CONCURRENTLY läuft nicht in einer Transaktion');
await pg.exec('ALTER TABLE ausleihe DROP CONSTRAINT c_von');

// ------------------------------------------------------------------ 10.4
await pg.exec(`CREATE TABLE notizen (id int, text text);
  INSERT INTO notizen VALUES (1, 'Mahnung verschickt')`);
await pg.exec('ALTER TABLE notizen DROP COLUMN text');
await pg.exec('ALTER TABLE notizen ADD COLUMN text text');
assert.equal(await wert('SELECT text FROM notizen'), null);
ok('H15', 'gelöschte Spalte wieder angelegt: die Werte bleiben weg');
await pg.exec('BEGIN; ALTER TABLE notizen DROP COLUMN text; ROLLBACK');
await pg.query('SELECT text FROM notizen');
ok('H16', 'vor dem COMMIT lässt sich DROP COLUMN zurückrollen');
await pg.exec(`UPDATE notizen SET text = 'abc';
  BEGIN; ALTER TABLE notizen ADD COLUMN n int; ROLLBACK`);
await assert.rejects(pg.query('SELECT n FROM notizen'));

// ------------------------------------------------------------------ 10.5
await pg.exec(`DELETE FROM ausleihe;
  INSERT INTO ausleihe VALUES (1, 1, '2026-11-01', '2026-10-01')`);
const [anlegen, pruefen] = listing('lst:k10-notvalid').split('-- Altfehler');
assert.match(anlegen, /rueckgabe IS NULL OR rueckgabe >= von/);
await assert.rejects(pg.query(anlegen.replace('NOT VALID', '')), /violated/);
await pg.exec(anlegen);
ok('H17', 'Altfehler: Regel scheitert sofort, mit NOT VALID gilt sie ab jetzt');
await assert.rejects(pg.query(`INSERT INTO ausleihe
  VALUES (2, 2, '2026-11-01', '2026-10-01')`), /c_rueck/);
await assert.rejects(pg.query(
  'UPDATE ausleihe SET exemplar_id = 3 WHERE ausleihe_id = 1'), /c_rueck/);
ok('H18', 'neue und geänderte Zeilen werden geprüft, auch fehlerhafte alte');
const validiere = pruefen.slice(pruefen.indexOf('\n') + 1).trim();
assert.match(validiere, /^ALTER TABLE ausleihe VALIDATE CONSTRAINT c_rueck;$/);
await assert.rejects(pg.query(validiere), /violated/);
assert.equal(await wert(`SELECT convalidated FROM pg_constraint
  WHERE conname = 'c_rueck'`), false);
await pg.exec(`UPDATE ausleihe SET rueckgabe = von
  WHERE rueckgabe < von`);
await pg.exec(validiere);
assert.equal(await wert(`SELECT convalidated FROM pg_constraint
  WHERE conname = 'c_rueck'`), true);
ok('H19', 'VALIDATE scheitert bis zur Bereinigung, danach ist die Regel gültig');

await pg.exec(`ALTER TABLE ausleihe
  ADD CONSTRAINT nn_ex NOT NULL exemplar_id NOT VALID`);
await assert.rejects(pg.query(
  "INSERT INTO ausleihe VALUES (3, NULL, '2026-11-02', NULL)"), /null/);
const gueltigNn = () => wert(`SELECT convalidated FROM pg_constraint
  WHERE conname = 'nn_ex'`);
assert.equal(await gueltigNn(), false);
await pg.exec('ALTER TABLE ausleihe VALIDATE CONSTRAINT nn_ex');
assert.equal(await gueltigNn(), true);
assert.equal(await wert(`SELECT attnotnull FROM pg_attribute
  WHERE attrelid = 'ausleihe'::regclass AND attname = 'exemplar_id'`), true);
ok('H20', 'NOT NULL als NOT VALID angelegt und nachgeprüft (ab Version 18)');

// H45: beim Fremdschlüssel bleibt eine alte fehlerhafte Zeile änderbar, solange der Schlüssel gleich bleibt
await pg.exec(`CREATE TABLE band (id int PRIMARY KEY);
  CREATE TABLE stueck (id int PRIMARY KEY, band_id int, notiz text);
  INSERT INTO band VALUES (1);
  INSERT INTO stueck VALUES (1, 99, 'alt');
  ALTER TABLE stueck ADD CONSTRAINT stueck_band FOREIGN KEY (band_id) REFERENCES band NOT VALID`);
await pg.exec("UPDATE stueck SET notiz = 'neu' WHERE id = 1");
assert.equal(await wert('SELECT notiz FROM stueck WHERE id = 1'), 'neu');
await assert.rejects(pg.query('UPDATE stueck SET band_id = 98 WHERE id = 1'), /stueck_band/);
await assert.rejects(pg.query("INSERT INTO stueck VALUES (2, 99, '')"), /stueck_band/);
await assert.rejects(pg.query('ALTER TABLE stueck VALIDATE CONSTRAINT stueck_band'), /stueck_band/);
await pg.exec('DROP TABLE stueck; DROP TABLE band');
ok('H45', 'Fremdschlüssel NOT VALID: alte Zeile in anderer Spalte änderbar, neuer oder geänderter Schlüssel nicht');

// H48: Portionen über offene Zeilen mit und ohne Teilindex
await pg.exec(`CREATE TABLE nach (id int PRIMARY KEY, alt text, neu text);
  INSERT INTO nach SELECT g, 'x', CASE WHEN g <= 9000 THEN 'x' END FROM generate_series(1, 10000) g;
  ANALYZE nach`);
const auswahl = `SELECT id FROM nach WHERE neu IS NULL AND alt IS NOT NULL ORDER BY id LIMIT 50`;
const planVon = async () => (await zeilen(`EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF) ${auswahl}`))
  .map((z) => z['QUERY PLAN']).join('\n');
const ohneIdx = await planVon();
assert.match(ohneIdx, /Rows Removed by Filter: 9000/);
await pg.exec('CREATE INDEX nach_offen ON nach (id) WHERE neu IS NULL AND alt IS NOT NULL; ANALYZE nach');
const mitIdx = await planVon();
assert.match(mitIdx, /nach_offen/);
assert.doesNotMatch(mitIdx, /Rows Removed by Filter/);
await pg.exec('DROP TABLE nach');
ok('H48', 'ohne passenden Index liest jede Portion die gefüllten Zeilen mit; ein Teilindex über die offenen nicht');

// ------------------------------------------------------------------ 10.6
const erzeuge = async () => {
  await pg.exec(`DROP TABLE IF EXISTS probe; SELECT setseed(0.42);
    CREATE TABLE probe AS SELECT g AS id,
      'M' || (1 + floor(random() * 200))::int AS mitglied,
      date '2026-01-01' + floor(random() * 365)::int AS von
    FROM generate_series(1, 1000) g`);
  return wert(`SELECT md5(string_agg(id || mitglied || von, ',' ORDER BY id))
    FROM probe`);
};
assert.equal(await erzeuge(), await erzeuge());
ok('H21', 'gleicher Startwert, gleiche Anweisung: gleiche Testdaten');

await pg.exec(`CREATE TABLE neu_mitglied (
  nr int PRIMARY KEY, name text NOT NULL, eintritt date NOT NULL,
  CHECK (eintritt >= date '1990-01-01'))`);
const lade = (csv, zusatz = '') => pg.query(
  `COPY neu_mitglied FROM '/dev/blob'
   WITH (FORMAT csv, HEADER match${zusatz})`, [], { blob: new Blob([csv]) });
const n = () => zahl('SELECT count(*) FROM neu_mitglied');
const kopf = 'nr,name,eintritt\n';
await assert.rejects(
  lade(kopf + '1,Ada Berg,2026-01-05\n2,Ben Roth,1890-01-01\n'), /check/);
assert.equal(await n(), 0);
ok('H22', 'eine Zeile verletzt CHECK: COPY lädt keine einzige Zeile');
await assert.rejects(lade('nr,eintritt,name\n1,2026-01-05,Ada Berg\n'),
  /column name mismatch/);
ok('H23', 'HEADER MATCH lehnt vertauschte Spalten ab');
const gemischt = kopf +
  '1,Ada Berg,2026-01-05\n2,Ben Roth,31.12.2025x\n3,Cem Kaya,2026-02-30\n';
await assert.rejects(lade(gemischt), /date/);
await lade(gemischt, ', ON_ERROR ignore');
assert.equal(await n(), 1);
ok('H24', 'ON_ERROR ignore überspringt zwei Zeilen mit ungültigem Datum');
await assert.rejects(lade(kopf + '4,Dora Lin,1890-01-01\n',
  ', ON_ERROR ignore'), /check/);
ok('H25', 'ON_ERROR ignore verschluckt keine verletzte CHECK-Regel');

// H46: ON_ERROR set_null (neu in PostgreSQL 19) ersetzt ungültige Werte durch NULL
await pg.exec('CREATE TABLE geburt (nr int PRIMARY KEY, tag date, pflicht date)');
const ladeGeburt = (csv, zusatz) => pg.query(
  `COPY geburt FROM '/dev/blob' WITH (FORMAT csv${zusatz})`, [], { blob: new Blob([csv]) });
await assert.rejects(ladeGeburt('1,2026-02-30,2026-01-01\n', ''), /date/);
await ladeGeburt('1,2026-02-30,2026-01-01\n', ', ON_ERROR set_null');
assert.equal(await zahl('SELECT count(*) FROM geburt WHERE nr = 1 AND tag IS NULL'), 1);
await pg.exec('ALTER TABLE geburt ALTER COLUMN pflicht SET NOT NULL');
await assert.rejects(ladeGeburt('2,2026-01-01,x\n', ', ON_ERROR set_null'), /null value|violates/);
await pg.exec('DROP TABLE geburt');
ok('H46', 'ON_ERROR set_null lädt die Zeile und verliert den Wert; NOT NULL lehnt das ab');

// H47: CSV unterscheidet NULL (leer ohne Anführungszeichen) und leere Zeichenkette ("")
await pg.exec('CREATE TABLE leer (nr int, t text)');
await pg.query(`COPY leer FROM '/dev/blob' WITH (FORMAT csv)`, [], { blob: new Blob(['1,\n2,""\n']) });
assert.deepEqual((await zeilen('SELECT t IS NULL AS n, t FROM leer ORDER BY nr'))
  .map((z) => [z.n, z.t]), [[true, null], [false, '']]);
const aus = await pg.query(`COPY (SELECT * FROM leer ORDER BY nr) TO '/dev/blob' WITH (FORMAT csv)`);
assert.equal(await aus.blob.text(), '1,\n2,""\n');
await pg.exec('DROP TABLE leer');
ok('H47', 'CSV: leeres Feld ist NULL, "" ist die leere Zeichenkette, beim Lesen wie beim Schreiben');

function einlesen(manifest) {
  const [major] = String(manifest.format).split('.').map(Number);
  if (major !== 2) throw new Error(`Format ${manifest.format} unbekannt`);
  return true;
}
assert.ok(einlesen({ format: '2.1' }));
assert.throws(() => einlesen({ format: '3.0' }), /unbekannt/);
const l2 = new DatabaseSync(':memory:');
l2.exec('PRAGMA user_version = 7');
assert.equal(l2.prepare('PRAGMA user_version').get().user_version, 7);
l2.close();
ok('H26', 'Formatversion: fremde Hauptversion abgelehnt; user_version in SQLite');

// ------------------------------------------------------------------ Prüfen
// Aufgabe 1: Ausgangstabelle wie im gemeinsamen Schema, dazu die Vorgabe CURRENT_DATE aus der
// Lösung zu Kapitel 5.
const ausgang = `CREATE TABLE mitglied (
  mitglied_id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL, anschrift text NOT NULL,
  eintritt date NOT NULL DEFAULT CURRENT_DATE CHECK (isfinite(eintritt)));
INSERT INTO mitglied (name, anschrift, eintritt)
  VALUES ('Ada Berg', 'Hauptstr. 3', '2020-03-01')`;
const paar = async (id) => Object.values((await zeilen(
  `SELECT eintritt::text, mitglied_seit::text FROM mitglied
   WHERE mitglied_id = ${id}`))[0]);
const neues = (spalten, werte) => pg.exec(`INSERT INTO mitglied
  (name, anschrift${spalten ? ', ' + spalten : ''}) VALUES ('X', 'Y'${werte ? ', ' + werte : ''})`);
const fehlercode = async (versuch) => {
  try { await versuch; } catch (f) { return f.code; }
  return 'angenommen';
};
const heute = await wert('SELECT current_date::text');

// H40: die frühere Fassung des Listings (bis 5.12.2026 gedruckt) mit <> und coalesce
const frueher = `CREATE FUNCTION gleiches_datum() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.mitglied_seit := coalesce(NEW.mitglied_seit, NEW.eintritt);
    NEW.eintritt      := coalesce(NEW.eintritt, NEW.mitglied_seit);
  ELSIF NEW.eintritt IS NOT DISTINCT FROM OLD.eintritt
    AND NEW.mitglied_seit IS DISTINCT FROM OLD.mitglied_seit THEN
    NEW.eintritt := NEW.mitglied_seit;
  ELSIF NEW.mitglied_seit IS NOT DISTINCT FROM OLD.mitglied_seit
    AND NEW.eintritt IS DISTINCT FROM OLD.eintritt THEN
    NEW.mitglied_seit := NEW.eintritt;
  END IF;
  IF NEW.mitglied_seit <> NEW.eintritt THEN
    RAISE EXCEPTION 'eintritt und mitglied_seit widersprechen sich';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER mitglied_seit_gleich BEFORE INSERT OR UPDATE ON mitglied
  FOR EACH ROW EXECUTE FUNCTION gleiches_datum();`;
await pg.exec('DROP TABLE mitglied');
await pg.exec(ausgang);
await pg.exec('ALTER TABLE mitglied ADD COLUMN mitglied_seit date');
await pg.exec(frueher);
await pg.exec("UPDATE mitglied SET mitglied_seit = eintritt");
await pg.exec(`UPDATE mitglied SET eintritt = '2017-01-01', mitglied_seit = NULL
  WHERE mitglied_id = 1`);
assert.deepEqual(await paar(1), ['2017-01-01', null]); // Widerspruch angenommen
assert.equal(await fehlercode(neues('mitglied_seit', "'2022-02-02'")), 'P0001');
console.log(`   frühere Fassung: eintritt 2017-01-01 neben mitglied_seit NULL angenommen; `
  + `nur mitglied_seit angegeben: abgewiesen (Vorgabe ${heute} gegen 2022-02-02)`);
ok('H40', 'frühere Fassung: <> lässt Widerspruch mit NULL durch, Vorgabe CURRENT_DATE weist das neue Programm ab');

await pg.exec('DROP TABLE mitglied; DROP FUNCTION gleiches_datum()');
await pg.exec(ausgang);
await pg.exec(`BEGIN;
  ALTER TABLE mitglied RENAME COLUMN eintritt TO mitglied_seit`);
await assert.rejects(pg.query('SELECT eintritt FROM mitglied'),
  /column "eintritt" does not exist/);
await pg.exec('ROLLBACK');
// Schritt 1: erweitern und synchron halten (Listing)
await pg.exec(listing('lst:k10-trigger'));
await neues('eintritt', "'2021-01-01'"); // altes Programm
await neues('mitglied_seit', "'2022-02-02'"); // neues Programm
await neues('', ''); // keine Angabe: Vorgabe aus dem Trigger
await neues('eintritt, mitglied_seit', "'2023-03-03', '2023-03-03'");
assert.deepEqual(await paar(2), ['2021-01-01', '2021-01-01']);
assert.deepEqual(await paar(3), ['2022-02-02', '2022-02-02']);
assert.deepEqual(await paar(4), [heute, heute]);
assert.deepEqual(await paar(5), ['2023-03-03', '2023-03-03']);
await assert.rejects(
  neues('eintritt, mitglied_seit', "'2021-01-01', '2022-01-01'"),
  (f) => f.code === '23514' && /widersprechen/.test(f.message));
ok('H27', 'RENAME bräche das alte Programm; mit Trigger füllen beide Programme, ohne Angabe gilt der Tag');

// H41: ausdrückliches NULL und NULL neben einem Datum, beim Einfügen und Ändern
const faelle = [
  ['eintritt NULL', neues('eintritt', 'NULL')],
  ['mitglied_seit NULL', neues('mitglied_seit', 'NULL')],
  ['beide NULL', neues('eintritt, mitglied_seit', 'NULL, NULL')],
  ['eintritt NULL, mitglied_seit Datum', neues('eintritt, mitglied_seit', "NULL, '2022-01-01'")],
  ['eintritt Datum, mitglied_seit NULL', neues('eintritt, mitglied_seit', "'2022-01-01', NULL")],
];
const codes = [];
for (const [, versuch] of faelle) codes.push(await fehlercode(versuch));
assert.deepEqual(codes, ['23502', '23502', '23502', '23514', '23514']);
const aendern = async (setz) => fehlercode(pg.exec(`UPDATE mitglied SET ${setz} WHERE mitglied_id = 5`));
assert.equal(await aendern("eintritt = '2017-01-01', mitglied_seit = NULL"), '23514');
assert.equal(await aendern("eintritt = NULL, mitglied_seit = '2017-01-01'"), '23514');
assert.equal(await aendern("eintritt = '2017-01-01', mitglied_seit = '2016-01-01'"), '23514');
assert.equal(await aendern('eintritt = DEFAULT'), '23514'); // Merkzeichen nie gespeichert
assert.equal(await aendern("eintritt = '2017-01-01', mitglied_seit = '2017-01-01'"), 'angenommen');
assert.deepEqual(await paar(5), ['2017-01-01', '2017-01-01']);
console.log(`   Einfügen: ${faelle.map(([n], i) => `${n} ${codes[i]}`).join('; ')}`);
ok('H41', 'ausdrückliches NULL 23502, NULL neben Datum und Widerspruch 23514, beim Einfügen und beim Ändern beider Spalten');

// Schritt 2: Bestand nachziehen; die alte Spalte führt
assert.deepEqual(await paar(1), ['2020-03-01', null]);
await pg.exec("UPDATE mitglied SET name = 'Ada Berg' WHERE mitglied_id = 1");
assert.deepEqual(await paar(1), ['2020-03-01', '2020-03-01']); // beim Ändern mitgefüllt
await pg.exec(`UPDATE mitglied SET mitglied_seit = eintritt
  WHERE mitglied_seit IS NULL`);
assert.equal(await zahl(`SELECT count(*) FROM mitglied
  WHERE mitglied_seit IS DISTINCT FROM eintritt`), 0);
await pg.exec("UPDATE mitglied SET eintritt = '2019-01-01' WHERE mitglied_id = 1");
assert.deepEqual(await paar(1), ['2019-01-01', '2019-01-01']);
await pg.exec(`UPDATE mitglied SET mitglied_seit = '2018-01-01'
  WHERE mitglied_id = 1`);
assert.deepEqual(await paar(1), ['2018-01-01', '2018-01-01']);
await assert.rejects(pg.query(`UPDATE mitglied SET eintritt = '2017-01-01',
  mitglied_seit = '2016-01-01' WHERE mitglied_id = 1`), /widersprechen/);
ok('H28', 'Änderungen wirken in beide Richtungen, Widersprüche werden abgewiesen');
// Schritt 4 und 5: neue Spalte absichern, Vorgabe übernehmen, alte entfernen
await pg.exec(`ALTER TABLE mitglied ADD CONSTRAINT seit_da
    CHECK (mitglied_seit IS NOT NULL) NOT VALID;
  ALTER TABLE mitglied VALIDATE CONSTRAINT seit_da;
  ALTER TABLE mitglied ALTER COLUMN mitglied_seit SET NOT NULL;
  ALTER TABLE mitglied DROP CONSTRAINT seit_da`);
// Die Prüfregel der alten Spalte (endliches Datum) verschwindet mit ihr; die neue braucht eine eigene.
await pg.exec(`ALTER TABLE mitglied ADD CONSTRAINT seit_endlich
    CHECK (isfinite(mitglied_seit)) NOT VALID;
  ALTER TABLE mitglied VALIDATE CONSTRAINT seit_endlich`);
await pg.exec(`BEGIN;
  DROP TRIGGER mitglied_seit_gleich ON mitglied;
  DROP FUNCTION gleiches_datum();
  ALTER TABLE mitglied ALTER COLUMN mitglied_seit SET DEFAULT CURRENT_DATE;
  ALTER TABLE mitglied DROP COLUMN eintritt;
  COMMIT`);
await neues('mitglied_seit', "'2026-12-04'");
await neues('', '');
await assert.rejects(pg.query('SELECT eintritt FROM mitglied'));
assert.equal(await zahl('SELECT count(mitglied_seit) FROM mitglied'), 7);
assert.equal(await wert(`SELECT mitglied_seit::text FROM mitglied ORDER BY mitglied_id DESC LIMIT 1`), heute);
assert.equal(await fehlercode(neues('mitglied_seit', "'infinity'")), '23514');
// Gegenprobe: ohne die übernommene Regel ginge der Wert durch
await pg.exec('BEGIN; ALTER TABLE mitglied DROP CONSTRAINT seit_endlich');
assert.equal(await fehlercode(neues('mitglied_seit', "'infinity'")), 'angenommen');
await pg.exec('ROLLBACK');
ok('H29', 'Abschluss: Regeln übernommen (NOT NULL, endliches Datum), Vorgabe gesetzt, Trigger und alte Spalte entfernt');

// Listing k10-timeout läuft als Skript (die Frist selbst prüft H31)
await pg.exec(listing('lst:k10-timeout'));
await pg.query('SELECT anrede_name FROM mitglied');
console.log('   Listing lst:k10-timeout ausgeführt');
await pg.close();

// ================================================================= Teil 2
const BIN = process.env.PG_BIN, DIR = process.env.PG10_DIR;
if (!BIN || !DIR || !(existsSync(`${BIN}/initdb`) || existsSync(`${BIN}/initdb.exe`))) {
  (await import('./umgebung.mjs')).ueberspringe(['H30', 'H31', 'H32', 'H33', 'H34', 'H35', 'H36', 'H37', 'H38', 'H39', 'H42', 'H43', 'H44'], 'Teil 2 braucht einen Server; PG_BIN und PG10_DIR nicht gesetzt');
  await new Promise((r) => setTimeout(r, 200));
  process.exit();
}
const PORT = process.env.PG10_PORT ?? '54310';
const daten = `${DIR}/daten`;
const exe = (p) => `${BIN}/${p}`;
const verbindung = ['-h', '127.0.0.1', '-p', PORT, '-U', 'postgres',
  '-d', 'postgres'];
if (existsSync(daten)) rmSync(daten, { recursive: true, force: true });
execFileSync(exe('initdb'), ['-D', daten, '-U', 'postgres', '-A', 'trust',
  '-E', 'UTF8', '--no-locale'], { stdio: 'ignore' });
execFileSync(exe('pg_ctl'), ['-D', daten, '-l', `${DIR}/server.log`, '-w',
  '-o', `-p ${PORT} -c listen_addresses=127.0.0.1`, 'start'],
{ stdio: 'ignore' });

const sitzungen = [];
function sitzung(name) {
  const p = spawn(exe('psql'), ['-X', '-q', '-At', ...verbindung],
    { env: { ...process.env, PGAPPNAME: name, PGCLIENTENCODING: 'UTF8' } });
  let aus = '', nr = 0;
  const warter = [];
  const lies = (d) => {
    aus += d.toString().replace(/\r/g, '');
    while (warter.length) {
      const i = aus.indexOf(warter[0].marke + '\n');
      if (i < 0) break;
      const w = warter.shift();
      w.fertig(aus.slice(0, i).trim());
      aus = aus.slice(i + w.marke.length + 1);
    }
  };
  // stderr in denselben Strom, damit Fehler zur Anweisung gehören
  p.stdout.on('data', lies);
  p.stderr.on('data', (d) => { aus += d.toString().replace(/\r/g, ''); });
  const s = {
    name,
    run(sql) {
      const marke = `##${name}${nr += 1}##`;
      const versprechen = new Promise((fertig) =>
        warter.push({ marke, fertig }));
      p.stdin.write(`${sql};\n\\warn\n\\echo ${marke}\n`);
      return versprechen;
    },
    ende() { p.stdin.end(); },
  };
  sitzungen.push(s);
  return s;
}
const schlaf = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  const a = sitzung('A'), b = sitzung('B'), c = sitzung('C'), m = sitzung('M');
  const version = await m.run('SHOW server_version');
  console.log(`Teil 2: PostgreSQL ${version} (Wegwerf-Cluster, zwei bis vier Sitzungen)`);
  const wartet = async (name) => {
    for (let i = 0; i < 200; i += 1) {
      const z = await m.run(`SELECT count(*) FROM pg_stat_activity
        WHERE application_name = '${name}' AND wait_event_type = 'Lock'`);
      if (z === '1') return true;
      await schlaf(25);
    }
    return false;
  };
  await m.run(`CREATE TABLE mitglied (id int PRIMARY KEY, name text);
    INSERT INTO mitglied VALUES (1, 'Ada Berg'), (2, 'Ben Roth')`);

  // Warteschlange
  await a.run('BEGIN; SELECT count(*) FROM mitglied');
  const ddl = b.run('ALTER TABLE mitglied ADD COLUMN email text');
  assert.ok(await wartet('B'));
  const lesen = c.run('SELECT count(*) FROM mitglied');
  assert.ok(await wartet('C'));
  const blocker = await m.run(`SELECT string_agg(w.application_name || ' wartet auf '
      || h.application_name, ', ' ORDER BY w.application_name)
    FROM pg_stat_activity w
    CROSS JOIN LATERAL unnest(pg_blocking_pids(w.pid)) AS x(pid)
    JOIN pg_stat_activity h ON h.pid = x.pid`);
  console.log(`   ${blocker}`);
  assert.equal(blocker, 'B wartet auf A, C wartet auf B');
  await a.run('COMMIT');
  await ddl;
  assert.equal(await lesen, '2');
  ok('H30', 'wartendes ALTER TABLE hält auch ein späteres SELECT auf');

  assert.equal(await b.run('SHOW lock_timeout'), '0');
  await a.run('BEGIN; SELECT count(*) FROM mitglied');
  await b.run("SET lock_timeout = '500ms'");
  const t0 = Date.now();
  const ddl2 = b.run('ALTER TABLE mitglied ADD COLUMN telefon text');
  assert.ok(await wartet('B'));
  const lesen2 = c.run('SELECT count(*) FROM mitglied');
  const fehler = await ddl2;
  console.log(`   ${fehler.split('\n')[0]}`);
  assert.match(fehler, /lock timeout/);
  assert.equal(await lesen2, '2');
  assert.ok(Date.now() - t0 < 5000);
  await a.run('COMMIT');
  await b.run('RESET lock_timeout');
  ok('H31', 'lock_timeout bricht das ALTER ab, das SELECT läuft weiter');

  // CREATE INDEX gegen CONCURRENTLY, mit offener Schreibtransaktion
  const probiere = async (sql) => {
    await c.run("SET lock_timeout = '500ms'");
    return c.run(sql);
  };
  // A baut den Index und haelt die Transaktion offen: SHARE ist gewaehrt
  await a.run('BEGIN; CREATE INDEX i_normal ON mitglied (name)');
  assert.equal(await c.run('SELECT count(*) FROM mitglied'), '2');
  assert.match(await probiere(
    "INSERT INTO mitglied VALUES (3, 'Cem Kaya')"), /lock timeout/);
  await a.run('COMMIT');
  // CONCURRENTLY wartet auf eine offene Schreibtransaktion, Einfuegen laeuft
  await a.run('BEGIN; UPDATE mitglied SET name = name WHERE id = 1');
  const idx2 = b.run('CREATE INDEX CONCURRENTLY i_neben ON mitglied (name)');
  assert.ok(await wartet('B'));
  const modus = await m.run(`SELECT string_agg(DISTINCT l.mode, ',')
    FROM pg_locks l JOIN pg_stat_activity s USING (pid)
    WHERE s.application_name = 'B' AND l.relation = 'mitglied'::regclass`);
  console.log(`   CONCURRENTLY hält: ${modus}`);
  assert.equal(modus, 'ShareUpdateExclusiveLock');
  assert.equal(await probiere("INSERT INTO mitglied VALUES (3, 'Cem Kaya')"), '');
  await a.run('COMMIT');
  assert.equal(await idx2, '');
  ok('H32', 'SHARE von CREATE INDEX hält Einfügen auf, CONCURRENTLY nicht');

  // ungültiger Index
  await m.run("INSERT INTO mitglied VALUES (4, 'Ada Berg')");
  const dup = await b.run(
    'CREATE UNIQUE INDEX CONCURRENTLY i_name ON mitglied (name)');
  assert.match(dup, /could not create unique index/);
  const gueltig = () => m.run(`SELECT indisvalid FROM pg_index
    WHERE indexrelid = 'i_name'::regclass`);
  assert.equal(await gueltig(), 'f');
  console.log(`   indisready: ${await m.run(`SELECT indisready FROM pg_index
    WHERE indexrelid = 'i_name'::regclass`)}`);
  ok('H33', 'gescheitertes CONCURRENTLY hinterlässt einen ungültigen Index');
  await m.run('DELETE FROM mitglied WHERE id = 4');
  const nochmal = await b.run(
    'CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS i_name ON mitglied (name)');
  console.log(`   ${nochmal.split('\n')[0]}`);
  assert.equal(await gueltig(), 'f');
  await b.run('DROP INDEX CONCURRENTLY i_name');
  await b.run('CREATE UNIQUE INDEX CONCURRENTLY i_name ON mitglied (name)');
  assert.equal(await gueltig(), 't');
  ok('H34', 'IF NOT EXISTS überspringt ihn; erst löschen und neu bauen hilft');

  // NOT VALID und VALIDATE neben einer offenen Schreibtransaktion
  await m.run(`CREATE TABLE werk (id int PRIMARY KEY);
    CREATE TABLE exemplar (id int PRIMARY KEY, werk_id int);
    INSERT INTO werk VALUES (1), (2); INSERT INTO exemplar VALUES (1, 1)`);
  const kurz = async (sql) => {
    await b.run("SET lock_timeout = '500ms'");
    const r = await b.run(sql);
    await b.run('RESET lock_timeout');
    return r;
  };
  const chk = `ALTER TABLE exemplar ADD CONSTRAINT c
    CHECK (werk_id IS NOT NULL) NOT VALID`;
  const fk2 = `ALTER TABLE exemplar ADD CONSTRAINT f
    FOREIGN KEY (werk_id) REFERENCES werk NOT VALID`;
  await a.run('BEGIN; SELECT * FROM exemplar; SELECT * FROM werk');
  assert.match(await kurz(chk), /lock timeout/);
  assert.equal(await kurz(fk2), '');
  await a.run('COMMIT');
  ok('H35', 'neben offenem Lesen: CHECK NOT VALID wartet, Fremdschlüssel nicht');
  await m.run('ALTER TABLE exemplar DROP CONSTRAINT f');
  await a.run('BEGIN; UPDATE werk SET id = id WHERE id = 2');
  assert.match(await kurz(fk2), /lock timeout/);
  await a.run('COMMIT');
  assert.equal(await kurz(chk), '');
  assert.equal(await kurz(fk2), '');
  ok('H36', 'Schreiben auf der Zieltabelle hält den neuen Fremdschlüssel auf');
  await a.run('BEGIN; INSERT INTO exemplar VALUES (2, 2)');
  assert.equal(await kurz('ALTER TABLE exemplar VALIDATE CONSTRAINT c'), '');
  assert.equal(await kurz('ALTER TABLE exemplar VALIDATE CONSTRAINT f'), '');
  await a.run('COMMIT');
  ok('H37', 'VALIDATE läuft, während eine andere Sitzung schreibt');

  // H42: scheitert CONCURRENTLY erst im zweiten Durchlauf, wirkt die Eindeutigkeit weiter
  const wartetAuf = async (wer, auf) => {
    for (let i = 0; i < 400; i += 1) {
      const z = await m.run(`SELECT count(*) FROM pg_stat_activity w
        CROSS JOIN LATERAL unnest(pg_blocking_pids(w.pid)) AS x(pid)
        JOIN pg_stat_activity h ON h.pid = x.pid
        WHERE w.application_name = '${wer}' AND h.application_name = '${auf}'`);
      if (z !== '0') return true;
      await schlaf(25);
    }
    return false;
  };
  await m.run(`CREATE TABLE einmal (name text); CREATE TABLE andere (n int);
    INSERT INTO einmal VALUES ('a')`);
  await a.run("BEGIN; INSERT INTO einmal VALUES ('z')");
  const bau = b.run('CREATE UNIQUE INDEX CONCURRENTLY einmal_name ON einmal (name)');
  assert.ok(await wartetAuf('B', 'A'));
  await c.run("BEGIN; INSERT INTO einmal VALUES ('a')");
  await a.run('COMMIT');
  assert.ok(await wartetAuf('B', 'C'));
  await c.run('COMMIT');
  const baufehler = await bau;
  console.log(`   ${baufehler.split('\n')[0]}`);
  assert.match(baufehler, /ERROR/);
  assert.equal(await m.run(`SELECT indisvalid::text || ' ' || indisready::text FROM pg_index
    WHERE indexrelid = 'einmal_name'::regclass`), 'false true');
  assert.equal(await m.run("INSERT INTO einmal VALUES ('b')"), '');
  assert.match(await m.run("INSERT INTO einmal VALUES ('b')"), /duplicate key/);
  ok('H42', 'ungültiger Index nach Fehler im zweiten Durchlauf lehnt neue Dubletten weiter ab');

  // H43: zwei Migrationsläufe zugleich, ohne und mit Sperre
  await m.run(`CREATE TABLE schema_version (nummer int PRIMARY KEY);
    CREATE TABLE ziel (id int)`);
  const offen7 = (s) => s.run('SELECT count(*) FROM schema_version WHERE nummer = 7');
  const schritt = 'ALTER TABLE ziel ADD COLUMN neu int; INSERT INTO schema_version VALUES (7)';
  await a.run('BEGIN'); await b.run('BEGIN');
  assert.equal(await offen7(a), '0');
  assert.equal(await offen7(b), '0');
  await a.run(schritt);
  const zweiter = b.run('ALTER TABLE ziel ADD COLUMN neu int');
  assert.ok(await wartetAuf('B', 'A'));
  await a.run('COMMIT');
  assert.match(await zweiter, /already exists/);
  await b.run('ROLLBACK');
  await m.run('ALTER TABLE ziel DROP COLUMN neu; DELETE FROM schema_version');
  await a.run('SELECT pg_advisory_lock(4711)');
  const gesperrt = b.run('SELECT pg_advisory_lock(4711)');
  assert.ok(await wartetAuf('B', 'A'));
  await a.run(`BEGIN; ${schritt}; COMMIT`);
  await a.run('SELECT pg_advisory_unlock(4711)');
  await gesperrt;
  assert.equal(await offen7(b), '1'); // B sieht den Vermerk und lässt das Skript aus
  await b.run('SELECT pg_advisory_unlock(4711)');
  ok('H43', 'ohne Sperre scheitert der zweite Lauf; mit pg_advisory_lock wartet er und findet den Vermerk');

  // H44: neu geschriebene Tabelle erscheint einer älteren Momentaufnahme leer
  await m.run('CREATE TABLE umbau (id int); INSERT INTO umbau VALUES (1), (2), (3)');
  await a.run('BEGIN ISOLATION LEVEL REPEATABLE READ; SELECT count(*) FROM andere');
  assert.equal(await b.run('ALTER TABLE umbau ALTER COLUMN id TYPE bigint'), '');
  assert.equal(await a.run('SELECT count(*) FROM umbau'), '0');
  await a.run('COMMIT');
  assert.equal(await a.run('SELECT count(*) FROM umbau'), '3');
  ok('H44', 'Neuschreiben ist nicht MVCC-sicher: die ältere Momentaufnahme sieht 0 statt 3 Zeilen');

  // ---------------------------------------------------------- Messungen
  const N = 1000000;
  const WH = Number(process.env.MESS_WH ?? 15), AUF = 3;
  const WH_UM = Number(process.env.MESS_WH_UMFUELLEN ?? 5);
  const MAXLAST = Number(process.env.MESS_MAXLAST ?? 100);
  const roh = [], lasten = [];
  const cpuLast = async (ms = 2000) => {
    const lies = () => os.cpus().reduce((s, k) => [s[0] + k.times.idle,
      s[1] + Object.values(k.times).reduce((x, y) => x + y, 0)], [0, 0]);
    const vor = lies();
    await schlaf(ms);
    const nach = lies();
    return 100 * (1 - (nach[0] - vor[0]) / (nach[1] - vor[1]));
  };
  const ruhe = async (reihe) => {
    const bis = Date.now() + 600000;
    let l = await cpuLast();
    while (l > MAXLAST && Date.now() < bis) { await schlaf(5000); l = await cpuLast(); }
    lasten.push([reihe, l]);
  };
  await m.run(`CREATE TABLE gross (id int, mitglied int, von date);
    INSERT INTO gross SELECT g, g % 5000, date '2020-01-01' + g % 2000
    FROM generate_series(1, ${N}) g`);
  await m.run('VACUUM ANALYZE gross');
  const quantil = (s, p) => {
    const h = (s.length - 1) * p;
    const u = Math.floor(h);
    return s[u] + (h - u) * ((s[u + 1] ?? s[u]) - s[u]);
  };
  const kennwerte = (l) => {
    const s = [...l].sort((x, y) => x - y);
    const q1 = quantil(s, 0.25), q3 = quantil(s, 0.75), weit = 1.5 * (q3 - q1);
    return { median: quantil(s, 0.5), q1, q3, min: s[0], max: s.at(-1), n: s.length,
      aus: s.filter((v) => v < q1 - weit || v > q3 + weit).length };
  };
  const median = (l) => kennwerte(l).median;
  const streu = (l) => {
    const k = kennwerte(l);
    return `Median ${k.median.toFixed(2)} ms (Q1 ${k.q1.toFixed(2)}, Q3 ${k.q3.toFixed(2)}, `
      + `min ${k.min.toFixed(2)}, max ${k.max.toFixed(2)}, n=${k.n}, Ausreißer ${k.aus})`;
  };
  const einstellungen = [['server_version', version]];
  for (const n of ['shared_buffers', 'work_mem', 'maintenance_work_mem', 'fsync',
    'synchronous_commit', 'full_page_writes', 'wal_level', 'max_wal_size', 'checkpoint_timeout',
    'autovacuum', 'jit']) einstellungen.push([n, await m.run(`SHOW ${n}`)]);
  console.log(`   Rechner: ${os.cpus()[0].model.trim()}, ${os.cpus().length} logische Kerne, ${
    Math.round(os.totalmem() / 2 ** 30)} GiB, ${os.type()} ${os.release()}`);
  console.log(`   ${einstellungen.map(([n, w]) => `${n}=${w}`).join('; ')}`);
  console.log(`   CPU-Last des Rechners vor den Messungen: ${(await cpuLast(3000)).toFixed(0)} %`);
  const dauer = async (sql) => Number(await m.run(`DO $$
    DECLARE t timestamptz := clock_timestamp();
    BEGIN
      ${sql};
      PERFORM set_config('mess.ms',
        (extract(epoch FROM clock_timestamp() - t) * 1000)::text, false);
    END $$; SELECT round(current_setting('mess.ms')::numeric, 2)`));
  async function miss(titel, sql, danach, davor) {
    await ruhe(titel);
    const l = [];
    for (let i = 0; i < AUF + WH; i += 1) {
      if (davor) await m.run(davor);
      const d = await dauer(sql);
      roh.push(['anweisung', titel, '', i < AUF ? 'aufwaermen' : 'gewertet', i + 1, d, 'ms']);
      if (i >= AUF) l.push(d);
      if (danach) await m.run(danach);
    }
    console.log(`   ${titel.padEnd(34)} ${streu(l)}`);
    return median(l);
  }
  console.log(`   Messung: ${N} Zeilen, je ${AUF} Aufwärmläufe und ${WH} gewertete Läufe`);
  const t = {};
  t.fest = await miss('ADD COLUMN, feste Vorgabe',
    'ALTER TABLE gross ADD COLUMN x int DEFAULT 1',
    'ALTER TABLE gross DROP COLUMN x');
  t.fluechtig = await miss('ADD COLUMN, flüchtige Vorgabe',
    'ALTER TABLE gross ADD COLUMN x timestamptz DEFAULT clock_timestamp()',
    'ALTER TABLE gross DROP COLUMN x; VACUUM FULL gross');
  const regel = 'ALTER TABLE gross ADD CONSTRAINT c CHECK (mitglied >= 0)';
  const weg = 'ALTER TABLE gross DROP CONSTRAINT c';
  t.voll = await miss('ADD CHECK, sofort geprüft', regel, weg);
  t.ohne = await miss('ADD CHECK, NOT VALID', `${regel} NOT VALID`, weg);
  t.pruefen = await miss('VALIDATE CONSTRAINT',
    'ALTER TABLE gross VALIDATE CONSTRAINT c', weg, `${regel} NOT VALID`);
  t.nnOhne = await miss('SET NOT NULL ohne CHECK',
    'ALTER TABLE gross ALTER COLUMN von SET NOT NULL',
    'ALTER TABLE gross ALTER COLUMN von DROP NOT NULL');
  await m.run('ALTER TABLE gross ADD CONSTRAINT v CHECK (von IS NOT NULL)');
  t.nnMit = await miss('SET NOT NULL mit gültigem CHECK',
    'ALTER TABLE gross ALTER COLUMN von SET NOT NULL',
    'ALTER TABLE gross ALTER COLUMN von DROP NOT NULL');
  await m.run('ALTER TABLE gross DROP CONSTRAINT v');
  const nn = 'ALTER TABLE gross ADD CONSTRAINT gross_von_nn NOT NULL von NOT VALID';
  const nnWeg = 'ALTER TABLE gross ALTER COLUMN von DROP NOT NULL';
  t.nnNv = await miss('NOT NULL NOT VALID', nn, nnWeg);
  t.nnVal = await miss('VALIDATE NOT NULL',
    'ALTER TABLE gross VALIDATE CONSTRAINT gross_von_nn', nnWeg, nn);
  assert.ok(t.nnNv < t.nnVal / 5);
  assert.ok(t.fest < t.fluechtig / 10);
  assert.ok(t.ohne < t.voll / 5);
  assert.ok(t.nnMit < t.nnOhne / 5);
  ok('H38', 'Dauer unter Sperre: nur Katalog gegen Durchlauf aller Zeilen');

  // Umfüllen: eine Anweisung gegen Portionen, WH_UM Durchgänge nach einem Aufwärmdurchgang.
  // Vor jedem Umfüllen wird die Tabelle neu geschrieben (VACUUM FULL), damit beide Wege gleich starten.
  await m.run('ALTER TABLE gross ADD COLUMN y int');
  await m.run('CREATE UNIQUE INDEX ON gross (id)');
  const frisch = async () => {
    await m.run('UPDATE gross SET y = NULL');
    await m.run('VACUUM FULL gross');
    await m.run('CHECKPOINT');
  };
  const PORTION = 10000;
  const ganze = [], summen = [], mediane = [], laengste = [];
  for (let runde = 0; runde <= WH_UM; runde += 1) {
    const phase = runde === 0 ? 'aufwaermen' : 'gewertet';
    await ruhe(`Umfüllen Durchgang ${runde}`);
    await frisch();
    const eine = await dauer('UPDATE gross SET y = mitglied');
    roh.push(['umfuellen', 'eine Anweisung', '', phase, runde + 1, eine, 'ms']);
    await frisch();
    const stuecke = [];
    for (let ab = 1; ab <= N; ab += PORTION) {
      const d = await dauer(`UPDATE gross SET y = mitglied
        WHERE id >= ${ab} AND id < ${ab + PORTION}`);
      stuecke.push(d);
      roh.push(['umfuellen', 'Portion', `${runde + 1}/${(ab - 1) / PORTION + 1}`, phase, runde + 1, d, 'ms']);
    }
    assert.equal(await m.run('SELECT count(*) FROM gross WHERE y IS NULL'), '0');
    assert.ok(Math.max(...stuecke) < eine);
    if (runde > 0) {
      ganze.push(eine);
      summen.push(stuecke.reduce((x, y) => x + y, 0));
      mediane.push(median(stuecke));
      laengste.push(Math.max(...stuecke));
    }
  }
  console.log(`   Umfüllen in einer Anweisung:        ${streu(ganze)}`);
  console.log(`   in 100 Portionen zu ${PORTION}, Summe: ${streu(summen)}`);
  console.log(`   je Durchgang Median der Portionen:   ${streu(mediane)}`);
  console.log(`   je Durchgang längste Portion:        ${streu(laengste)}`);
  ok('H39', 'Portionen halten Zeilensperren viel kürzer als eine Anweisung');
  console.log(`   CPU-Last vor den Messreihen: Median ${median(lasten.map((l) => l[1])).toFixed(0)} %, `
    + `höchstens ${Math.max(...lasten.map((l) => l[1])).toFixed(0)} % (${lasten.length} Reihen)`);
  if (process.env.MESSDATEN) {
    mkdirSync(process.env.MESSDATEN, { recursive: true });
    const csv = (z) => z.map((x) => x.map((w) => (/[;"\n]/.test(String(w))
      ? `"${String(w).replaceAll('"', '""')}"` : String(w))).join(';')).join('\n') + '\n';
    writeFileSync(path.join(process.env.MESSDATEN, 'kapitel-10-messung.csv'),
      csv([['reihe', 'variante', 'parameter', 'phase', 'lauf', 'wert', 'einheit'], ...roh]));
    writeFileSync(path.join(process.env.MESSDATEN, 'kapitel-10-umgebung.csv'),
      csv([['merkmal', 'wert'], ['cpu', os.cpus()[0].model.trim()],
        ['logische Kerne', os.cpus().length], ['Hauptspeicher GiB', Math.round(os.totalmem() / 2 ** 30)],
        ['Betriebssystem', `${os.type()} ${os.release()}`], ['node', process.version],
        ['datum', new Date().toISOString()], ...einstellungen,
        ...lasten.map(([r2, l]) => [`CPU-Last % vor: ${r2}`, l.toFixed(1)])]));
  }
} finally {
  for (const s of sitzungen) s.ende();
  await schlaf(300);
  execFileSync(exe('pg_ctl'), ['-D', daten, '-m', 'fast', '-w', 'stop'],
    { stdio: 'ignore' });
  console.log('Wegwerf-Cluster gestoppt');
}
