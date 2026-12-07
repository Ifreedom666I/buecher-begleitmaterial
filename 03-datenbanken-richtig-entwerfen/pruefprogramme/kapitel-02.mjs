// Prüfprogramm zu Kapitel 2. Aufruf im Ordner manuskript:
//   node pruefprogramme/kapitel-02.mjs
// Läuft mit PostgreSQL (PGlite) und mit SQLite (node:sqlite).
// Prüfungen P1 bis P24, nummeriert in der Reihenfolge ihres Auftretens im Kapitel;
// P25 bis P27 kamen bei der Korrektur vom 5.12.2026 hinzu.
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';

const { PGlite } = await (await import('./umgebung.mjs')).ladePGlite();
const pg = await PGlite.create();
// Datenbank für das gemeinsame Schema
const pgSchema = () => PGlite.create();
const lite = new DatabaseSync(':memory:');

const postgres = {
  exec: (s) => pg.exec(s),
  zeilen: async (s) => (await pg.query(s)).rows,
};
const sqlite = {
  exec: async (s) => lite.exec(s),
  zeilen: async (s) => lite.prepare(s).all().map((z) => ({ ...z })),
};
const alle = async (tat) => {
  for (const db of [postgres, sqlite]) await tat(db);
};
const ok = (nr, text) => console.log(`${nr} bestanden: ${text}`);

const pgv = (await pg.query('SELECT version() AS v')).rows[0].v;
const lv = lite.prepare('SELECT sqlite_version() AS v').get().v;
console.log(`${pgv.split(' ').slice(0, 2).join(' ')}, SQLite ${lv}`);

await alle((db) => db.exec(`CREATE TABLE ausleihliste
  (mitglied text, anschrift text, titel text, von date)`));
const anzahl = async (db) => Number(
  (await db.zeilen('SELECT count(*) AS n FROM ausleihliste'))[0].n);
await alle(async (db) => assert.equal(await anzahl(db), 0));
await alle((db) => db.exec(`INSERT INTO ausleihliste VALUES
  ('Ada Berg', 'Hauptstr. 3', 'Der Garten', '2026-10-01'),
  ('Ben Roth', 'Am Markt 1',  'Der Garten', '2026-11-01')`));
await alle(async (db) => {
  const z = await db.zeilen('SELECT * FROM ausleihliste');
  assert.equal(z.length, 2);
  assert.deepEqual(Object.keys(z[0]),
    ['mitglied', 'anschrift', 'titel', 'von']);
});
ok('P1', 'vier benannte Spalten, die Zeilenzahl wächst von 0 auf 2');

const falsch = "INSERT INTO ausleihliste VALUES ('x','x','x','2026-13-01')";
await assert.rejects(pg.exec(falsch), (fehler) => {
  console.log(`   PostgreSQL: ${fehler.message}`);
  return /out of range/.test(fehler.message);
});
lite.exec(falsch);
assert.equal(await anzahl(sqlite), 3);
lite.exec("DELETE FROM ausleihliste WHERE mitglied = 'x'");
ok('P2', 'den Monat 13 lehnt PostgreSQL ab, SQLite nimmt ihn an');

const typ = (await postgres.zeilen(`SELECT
  pg_typeof(min(titel))::text AS t, pg_typeof(min(von))::text AS v,
  max(von) - min(von) AS tage FROM ausleihliste`))[0];
assert.deepEqual([typ.t, typ.v, typ.tage], ['text', 'date', 31]);
const art = await sqlite.zeilen(
  'SELECT DISTINCT typeof(titel) AS t, typeof(von) AS v FROM ausleihliste');
assert.deepEqual(art, [{ t: 'text', v: 'text' }]);
ok('P3', 'PostgreSQL rechnet 31 Tage; SQLite speichert das Datum als Text');

const namen = async (zusatz = '') => (await postgres.zeilen(
  `SELECT mitglied FROM ausleihliste ${zusatz}`)).map((z) => z.mitglied);
assert.deepEqual(await namen(), ['Ada Berg', 'Ben Roth']);
await pg.exec(`UPDATE ausleihliste SET anschrift = anschrift
  WHERE mitglied = 'Ada Berg'`);
assert.deepEqual(await namen(), ['Ben Roth', 'Ada Berg']);
assert.deepEqual(await namen('ORDER BY von'), ['Ada Berg', 'Ben Roth']);
ok('P4', 'PostgreSQL ohne ORDER BY: neue Reihenfolge ohne neuen Wert');

await alle(async (db) => {
  const z = await db.zeilen(`SELECT titel, count(*) AS ausleihen
    FROM ausleihliste GROUP BY titel`);
  assert.equal(z.length, 1);
  assert.equal(z[0].titel, 'Der Garten');
  assert.equal(Number(z[0].ausleihen), 2);
});
await alle(async (db) => {
  const z = await db.zeilen(
    'SELECT mitglied, titel FROM ausleihliste ORDER BY von');
  assert.deepEqual(z.map((r) => r.mitglied), ['Ada Berg', 'Ben Roth']);
  const wer = await db.zeilen(`SELECT mitglied FROM ausleihliste
    WHERE titel = 'Der Garten' ORDER BY mitglied`);
  assert.equal(wer.length, 2);
});
ok('P5', 'beide Abfragen: zwei Ausleihen, "Der Garten" zählt 2');

await alle(async (db) => {
  await db.exec(`INSERT INTO ausleihliste VALUES
    ('Ben Roth', 'Am Markt 1', 'Der Garten', '2026-11-01')`);
  const z = await db.zeilen(`SELECT count(*) AS n FROM ausleihliste
    GROUP BY mitglied, anschrift, titel, von HAVING count(*) > 1`);
  assert.equal(z.length, 1);
  assert.equal(Number(z[0].n), 2);
});
ok('P6', 'zwei vollständig gleiche Zeilen werden angenommen');

// Abschnitt 2.2: Anomalien
await alle(async (db) => {
  await db.exec(`INSERT INTO ausleihliste VALUES
    ('Ada Berg', 'Hauptstraße 3', 'Nordlicht', '2026-11-20')`);
  const z = await db.zeilen(`SELECT count(DISTINCT anschrift) AS n
    FROM ausleihliste WHERE mitglied = 'Ada Berg'`);
  assert.equal(Number(z[0].n), 2);
});
ok('P7', 'eine Anschrift in zwei Schreibweisen gilt als zwei Anschriften');

const neu = async (db) => db.exec(`
  DROP TABLE ausleihliste;
  CREATE TABLE ausleihliste
    (mitglied text, anschrift text, titel text, von date);
  INSERT INTO ausleihliste VALUES
    ('Ada Berg', 'Hauptstr. 3', 'Der Garten', '2026-10-01'),
    ('Ada Berg', 'Hauptstr. 3', 'Das Meer',   '2026-10-08'),
    ('Ben Roth', 'Am Markt 1',  'Der Garten', '2026-11-01');`);
const eine = async (db, sql) =>
  Number(Object.values((await db.zeilen(sql))[0])[0]);

await alle(async (db) => {
  await neu(db);
  await db.exec(`UPDATE ausleihliste SET anschrift = 'Neue Gasse 5'
    WHERE titel = 'Das Meer'`);
  assert.equal(await eine(db, `SELECT count(DISTINCT anschrift)
    FROM ausleihliste WHERE mitglied = 'Ada Berg'`), 2);
});
ok('P8', 'nur eine Zeile geändert: Ada Berg hat zwei Anschriften');

await alle(async (db) => {
  await neu(db);
  // eine zweite Person gleichen Namens
  await db.exec(`INSERT INTO ausleihliste VALUES
    ('Ada Berg', 'Weidenweg 7', 'Nordlicht', '2026-11-03')`);
  await db.exec(`UPDATE ausleihliste SET anschrift = 'Neue Gasse 5'
    WHERE mitglied = 'Ada Berg'`);
  assert.equal(await eine(db, `SELECT count(*) FROM ausleihliste
    WHERE anschrift = 'Neue Gasse 5'`), 3);
  assert.equal(await eine(db, `SELECT count(*) FROM ausleihliste
    WHERE anschrift = 'Weidenweg 7'`), 0);
});
ok('P9', 'Ändern über den Namen trifft auch die Namensgleiche');

await alle(async (db) => {
  await neu(db);
  await db.exec(`INSERT INTO ausleihliste (mitglied, anschrift)
    VALUES ('Cem Kaya', 'Ring 2')`);
  assert.equal(await eine(db,
    'SELECT count(*) FROM ausleihliste'), 4);
  assert.equal(await eine(db,
    'SELECT count(titel) FROM ausleihliste'), 3);
});
ok('P10', 'Mitglied ohne Ausleihe: Zeile mit NULL, count(*) zählt sie mit');

await alle(async (db) => {
  await neu(db);
  await db.exec(`DELETE FROM ausleihliste WHERE mitglied = 'Ben Roth'`);
  assert.equal(await eine(db, `SELECT count(*) FROM ausleihliste
    WHERE anschrift = 'Am Markt 1'`), 0);
});
ok('P11', 'letzte Ausleihe gelöscht: die Anschrift ist mit verschwunden');

// Zeilenzahlen und Anschriften wie in der Abbildung "Aufteilung"
await alle(async (db) => {
  await neu(db);
  assert.deepEqual(await db.zeilen(`SELECT DISTINCT mitglied, anschrift
    FROM ausleihliste ORDER BY mitglied`), [
    { mitglied: 'Ada Berg', anschrift: 'Hauptstr. 3' },
    { mitglied: 'Ben Roth', anschrift: 'Am Markt 1' }]);
  assert.equal(await eine(db, 'SELECT count(*) FROM ausleihliste'), 3);
});

await alle(async (db) => {
  await neu(db);
  await db.exec(`
    CREATE TABLE mitglied (name text PRIMARY KEY, anschrift text);
    CREATE TABLE ausleihe (mitglied text, titel text, von date);
    INSERT INTO mitglied
      SELECT DISTINCT mitglied, anschrift FROM ausleihliste;
    INSERT INTO ausleihe SELECT mitglied, titel, von FROM ausleihliste;
    UPDATE mitglied SET anschrift = 'Neue Gasse 5' WHERE name = 'Ada Berg';
    DELETE FROM ausleihe WHERE mitglied = 'Ben Roth';
    INSERT INTO mitglied VALUES ('Cem Kaya', 'Ring 2');`);
  assert.equal(await eine(db, 'SELECT count(*) FROM mitglied'), 3);
  assert.equal(await eine(db, 'SELECT count(*) FROM ausleihe'), 2);
  assert.equal(await eine(db, `SELECT count(*) FROM mitglied
    WHERE anschrift IN ('Neue Gasse 5', 'Am Markt 1', 'Ring 2')`), 3);
  await db.exec('DROP TABLE ausleihe; DROP TABLE mitglied');
});
ok('P12', 'zwei Tabellen: ändern, löschen und anlegen ohne Verlust');

const anlegenZwei = async (db) => db.exec(`
  CREATE TABLE mitglied (name text PRIMARY KEY, anschrift text);
  CREATE TABLE ausleihe (mitglied text, titel text, von date);
  INSERT INTO mitglied
    SELECT DISTINCT mitglied, anschrift FROM ausleihliste;
  INSERT INTO ausleihe SELECT mitglied, titel, von FROM ausleihliste;`);
const wegZwei = (db) => db.exec('DROP TABLE ausleihe; DROP TABLE mitglied');
const verbund = `SELECT a.mitglied, m.anschrift, a.titel, a.von
  FROM ausleihe a JOIN mitglied m ON m.name = a.mitglied`;
const original = 'SELECT mitglied, anschrift, titel, von FROM ausleihliste';
// Zeilen eines Ergebnisses als sortierte Liste: gleiche Mehrmengen ergeben gleiche Listen
const mehrmenge = async (db, sql) => (await db.zeilen(sql))
  .map((z) => JSON.stringify(Object.values(z).map(String))).sort();

await alle(async (db) => {
  await neu(db);
  await anlegenZwei(db);
  assert.equal((await db.zeilen(verbund)).length, 3);
  assert.equal((await db.zeilen(`${verbund} EXCEPT ${original}`)).length, 0);
  assert.equal((await db.zeilen(`${original} EXCEPT ${verbund}`)).length, 0);
  // jede Zeile so oft wie vorher: Zeilen samt Anzahl vergleichen
  assert.deepEqual(await mehrmenge(db, verbund), await mehrmenge(db, original));
  await wegZwei(db);
});
ok('P13', 'der Verbund der zwei Tabellen ergibt genau die drei Zeilen, jede einmal');

// P27: Gegenbeispiel, eine nicht verlustfreie Zerlegung über den Titel erfindet Zeilen
await alle(async (db) => {
  await neu(db);
  await db.exec(`
    CREATE TABLE wer AS SELECT mitglied, titel FROM ausleihliste;
    CREATE TABLE wann AS SELECT titel, von FROM ausleihliste;`);
  const zurueck = `SELECT wer.mitglied, wann.titel, wann.von
    FROM wer JOIN wann ON wann.titel = wer.titel`;
  const vorher = 'SELECT mitglied, titel, von FROM ausleihliste';
  assert.equal((await db.zeilen(vorher)).length, 3);
  assert.equal((await db.zeilen(zurueck)).length, 5);
  // keine alte Zeile fehlt, aber zwei sind erfunden
  assert.equal((await db.zeilen(`${vorher} EXCEPT ${zurueck}`)).length, 0);
  assert.equal((await db.zeilen(`${zurueck} EXCEPT ${vorher}`)).length, 2);
  assert.equal(await eine(db, `SELECT count(*) FROM (${zurueck}) z
    WHERE mitglied = 'Ada Berg' AND von = '2026-11-01'`), 1);
  await db.exec('DROP TABLE wer; DROP TABLE wann');
});
ok('P27', 'Zerlegung über den Titel: fünf statt drei Zeilen, zwei erfunden');

// P25: EXCEPT übersieht Dubletten; der Vergleich mit Anzahl nicht
await alle(async (db) => {
  await db.exec(`CREATE TABLE erg1 (w text); CREATE TABLE erg2 (w text);
    INSERT INTO erg1 VALUES ('A'), ('A'), ('B');
    INSERT INTO erg2 VALUES ('A'), ('B'), ('B');`);
  const e1 = 'SELECT w FROM erg1'; const e2 = 'SELECT w FROM erg2';
  assert.equal((await db.zeilen(`${e1} EXCEPT ${e2}`)).length, 0);
  assert.equal((await db.zeilen(`${e2} EXCEPT ${e1}`)).length, 0);
  assert.equal(await eine(db, 'SELECT count(*) FROM erg1'), 3);
  assert.equal(await eine(db, 'SELECT count(*) FROM erg2'), 3);
  assert.notDeepEqual(await mehrmenge(db, e1), await mehrmenge(db, e2));
  await db.exec('DROP TABLE erg1; DROP TABLE erg2');
});
assert.equal((await postgres.zeilen(`SELECT * FROM (VALUES ('A'), ('A'), ('B')) a(w)
  EXCEPT ALL SELECT * FROM (VALUES ('A'), ('B'), ('B')) b(w)`)).length, 1);
ok('P25', 'A, A, B und A, B, B: EXCEPT findet nichts, der Vergleich mit Anzahl den Unterschied');

await alle(async (db) => {
  await neu(db);
  await anlegenZwei(db);
  await assert.rejects(async () => db.exec(
    "INSERT INTO mitglied VALUES ('Ada Berg', 'Weidenweg 7')"),
  /duplicate|UNIQUE/);
  await wegZwei(db);
});
ok('P14', 'Name als Schlüssel: ein zweites Mitglied Ada Berg wird abgewiesen');

// Abschnitt 2.3: spätere Änderungen
await alle(async (db) => {
  await neu(db);
  await db.exec(`UPDATE ausleihliste SET anschrift = 'Hauptstraße 3'
    WHERE titel = 'Das Meer'`);
  await db.exec(
    'CREATE TABLE mitglied (name text PRIMARY KEY, anschrift text)');
  await assert.rejects(db.exec(`INSERT INTO mitglied
    SELECT DISTINCT mitglied, anschrift FROM ausleihliste`),
    /duplicate|UNIQUE/);
  const doppelt = await db.zeilen(`SELECT mitglied FROM ausleihliste
    GROUP BY mitglied HAVING count(DISTINCT anschrift) > 1`);
  assert.deepEqual(doppelt, [{ mitglied: 'Ada Berg' }]);
  await db.exec('DROP TABLE mitglied');
});
ok('P15', 'widersprüchliche Daten verhindern die Aufteilung');

await alle(async (db) => {
  await neu(db);
  await db.exec(`INSERT INTO ausleihliste VALUES
    ('A. Berg', 'Neue Gasse 5', 'Nordlicht', '2026-11-20')`);
  assert.deepEqual(await db.zeilen(`SELECT mitglied FROM ausleihliste
    GROUP BY mitglied HAVING count(DISTINCT anschrift) > 1`), []);
  assert.equal(await eine(db,
    'SELECT count(DISTINCT mitglied) FROM ausleihliste'), 3);
});
ok('P16', 'abweichende Namensschreibweise bleibt der Suche verborgen');

await alle(async (db) => {
  await neu(db);
  await db.exec(
    'ALTER TABLE ausleihliste RENAME COLUMN anschrift TO wohnung');
  await assert.rejects(async () =>
    db.zeilen('SELECT anschrift FROM ausleihliste'), /anschrift/);
});
// SQLite passt eigene Indizes, Trigger und Sichten an (Abbildung "Umbau")
const umbau = new DatabaseSync(':memory:');
umbau.exec(`CREATE TABLE l (mitglied text, anschrift text);
  CREATE INDEX i_anschrift ON l (anschrift);
  CREATE VIEW s_anschrift AS SELECT anschrift FROM l;
  CREATE TABLE protokoll (wert text);
  CREATE TRIGGER t_anschrift AFTER INSERT ON l
    BEGIN INSERT INTO protokoll VALUES (NEW.anschrift); END;
  ALTER TABLE l RENAME COLUMN anschrift TO wohnung;
  INSERT INTO l VALUES ('Ada Berg', 'Hauptstr. 3');`);
for (const name of ['i_anschrift', 's_anschrift', 't_anschrift']) {
  assert.match(umbau.prepare(
    'SELECT sql FROM sqlite_schema WHERE name = ?').get(name).sql,
  /wohnung/);
}
assert.equal(umbau.prepare('SELECT * FROM s_anschrift').all().length, 1);
assert.equal(umbau.prepare('SELECT wert FROM protokoll').get().wert,
  'Hauptstr. 3');
umbau.close();
ok('P17', 'alter Name scheitert; SQLite passt Index, Sicht, Trigger an');

await alle(async (db) => {
  await neu(db);
  await db.exec('ALTER TABLE ausleihliste RENAME TO liste_neu');
  await db.exec('ALTER TABLE liste_neu RENAME COLUMN titel TO werktitel');
  await db.exec(`CREATE VIEW ausleihliste AS
    SELECT mitglied, anschrift, werktitel AS titel, von FROM liste_neu`);
  const z = await db.zeilen(`SELECT titel, count(*) AS n FROM ausleihliste
    GROUP BY titel ORDER BY titel`);
  assert.deepEqual(z.map((r) => [r.titel, Number(r.n)]),
    [['Das Meer', 1], ['Der Garten', 2]]);
  await db.exec('DROP VIEW ausleihliste; DROP TABLE liste_neu');
  await db.exec('CREATE TABLE ausleihliste (x int)');
});
ok('P18', 'eine Sicht mit altem Namen bedient die alte Abfrage weiter');

await alle((db) => neu(db));
const datei = async () => (await postgres.zeilen(
  "SELECT pg_relation_filenode('ausleihliste') AS f"))[0].f;
const vor = await datei();
await pg.exec('ALTER TABLE ausleihliste ALTER COLUMN von TYPE timestamp');
assert.notEqual(await datei(), vor);
ok('P19', 'PostgreSQL schreibt die Tabelle beim Typwechsel neu');

await neu(postgres);
const stand = await datei();
await pg.exec("ALTER TABLE ausleihliste ADD COLUMN haus text DEFAULT 'Mitte'");
await pg.exec('ALTER TABLE ausleihliste ADD COLUMN code varchar(20)');
await pg.exec('ALTER TABLE ausleihliste ALTER COLUMN code TYPE text');
assert.equal(await datei(), stand);
// Gegenfall: ein je Zeile berechneter Vorgabewert erzwingt das Neuschreiben
// an einer Kopie, damit die folgenden Prüfungen die Datei der Liste weiter vergleichen können
await pg.exec('CREATE TABLE kopie AS SELECT * FROM ausleihliste');
const dateiKopie = async () => (await postgres.zeilen(
  "SELECT pg_relation_filenode('kopie') AS f"))[0].f;
const standKopie = await dateiKopie();
await pg.exec('ALTER TABLE kopie ADD COLUMN erfasst timestamptz DEFAULT clock_timestamp()');
assert.notEqual(await dateiKopie(), standKopie);
await pg.exec('DROP TABLE kopie');
ok('P20', 'fester Vorgabewert und varchar(20) zu text ohne, clock_timestamp() mit Neuschreiben');

await assert.rejects(pg.exec(`ALTER TABLE ausleihliste
  ADD CONSTRAINT ab_november CHECK (von >= '2026-11-01')`),
/violated by some row/);
// Sperrstufe innerhalb der Transaktion: ADD ... CHECK und NOT VALID sperren alles,
// VALIDATE nur gegen andere Schemaänderungen
const sperre = async (sql) => {
  await pg.exec(`BEGIN; ${sql}`);
  const m = (await postgres.zeilen(`SELECT mode FROM pg_locks
    WHERE relation = 'ausleihliste'::regclass AND granted ORDER BY mode`)).map((z) => z.mode);
  await pg.exec('ROLLBACK');
  return m;
};
assert.ok((await sperre(`ALTER TABLE ausleihliste
  ADD CONSTRAINT probe CHECK (von IS NOT NULL)`)).includes('AccessExclusiveLock'));
assert.ok((await sperre(`ALTER TABLE ausleihliste
  ADD CONSTRAINT probe CHECK (von IS NOT NULL) NOT VALID`)).includes('AccessExclusiveLock'));
await pg.exec(`ALTER TABLE ausleihliste
  ADD CONSTRAINT probe CHECK (von IS NOT NULL) NOT VALID`);
const validieren = await sperre('ALTER TABLE ausleihliste VALIDATE CONSTRAINT probe');
assert.ok(validieren.includes('ShareUpdateExclusiveLock'));
assert.ok(!validieren.includes('AccessExclusiveLock'));
await pg.exec('ALTER TABLE ausleihliste DROP CONSTRAINT probe');
console.log('   Sperre: ADD CHECK und NOT VALID AccessExclusiveLock, '
  + `VALIDATE ${validieren.join(', ')}`);
await pg.exec(`ALTER TABLE ausleihliste
  ADD CONSTRAINT ab_november CHECK (von >= '2026-11-01') NOT VALID`);
await assert.rejects(pg.exec(`INSERT INTO ausleihliste (mitglied, von)
  VALUES ('Cem Kaya', '2026-10-02')`), /ab_november/);
await assert.rejects(
  pg.exec('ALTER TABLE ausleihliste VALIDATE CONSTRAINT ab_november'),
  /violated by some row/);
assert.equal(await datei(), stand);
await neu(sqlite);
assert.throws(() => lite.exec(`ALTER TABLE ausleihliste
  ADD COLUMN tage int DEFAULT 0 CHECK (tage > 0)`), /CHECK constraint/);
ok('P21', 'neue CHECK-Regel: vorhandene Zeilen geprüft, Tabelle dabei ganz gesperrt');

// Abschnitt 2.4: Fremdschlüssel im gemeinsamen Schema (nur PostgreSQL)
const { readFile } = await import('node:fs/promises');
const ziel = await pgSchema();
await ziel.exec(await readFile(
  new URL('./buecherei.sql', import.meta.url), 'utf8'));
const tabellen = (await ziel.query(`SELECT count(*)::int AS n
  FROM pg_tables WHERE schemaname = 'public'`)).rows[0].n;
assert.equal(tabellen, 8);
// je Paar von Tabellen ein Pfeil der Abbildung (R4 fügt einen zweiten Fremdschlüssel
// von ausleihe auf exemplar hinzu, siehe Kapitel 7)
const verweise = (await ziel.query(`SELECT DISTINCT
  conrelid::regclass::text || ' > ' || confrelid::regclass::text AS v
  FROM pg_constraint WHERE contype = 'f'`)).rows.map((r) => r.v).sort();
assert.deepEqual(verweise, [
  'ausleihe > exemplar', 'ausleihe > mitglied', 'exemplar > werk',
  'gebuehr > ausleihe', 'vormerkung > mitglied', 'vormerkung > werk',
  'werk_person > person', 'werk_person > werk']);
await ziel.close();
ok('P22', 'acht Tabellen, acht Verweise zwischen Tabellen wie in der Abbildung');

// Abschnitt 2.4: die zwei Zeilen der Liste im Zielschema
const schema = await readFile(
  new URL('./buecherei.sql', import.meta.url), 'utf8');
const frisch = async () => {
  const d = await pgSchema();
  await d.exec(schema);
  await d.exec(`INSERT INTO werk (titel) VALUES ('Der Garten');
    INSERT INTO exemplar (werk_id, signatur) VALUES (1, 'G-1'), (1, 'G-2')`);
  return d;
};
const mitglieder = `INSERT INTO mitglied (name, anschrift, eintritt) VALUES
  ('Ada Berg', 'Hauptstr. 3', '2026-01-10'),
  ('Ben Roth', 'Am Markt 1',  '2026-02-20')`;
const leihe = (ex, mg, von, zurueck = 'NULL') => `INSERT INTO ausleihe
  (exemplar_id, mitglied_id, von, faellig, rueckgabe) VALUES
  (${ex}, ${mg}, DATE '${von}', DATE '${von}' + 28, ${zurueck})`;
// Was die Liste nicht enthält, weist das Schema ab
let d = await frisch();
await assert.rejects(d.exec(`INSERT INTO mitglied (name, anschrift)
  VALUES ('Ada Berg', 'Hauptstr. 3')`), /eintritt/);
await d.close(); // neu beginnen: der Fehlversuch hat eine Nummer verbraucht
d = await frisch();
await d.exec(mitglieder);
await assert.rejects(d.exec(`INSERT INTO ausleihe
  (exemplar_id, mitglied_id, von) VALUES (1, 1, '2026-10-01')`), /faellig/);
// Deutung 1: zwei Exemplare, beide Ausleihen offen
await d.exec(leihe(1, 1, '2026-10-01'));
await d.exec(leihe(2, 2, '2026-11-01'));
assert.equal((await d.query(
  'SELECT count(*)::int AS n FROM ausleihe')).rows[0].n, 2);
await d.close();
// Deutung 2: ein Exemplar, Rückgabe dazwischen (erfundenes Datum)
d = await frisch();
await d.exec(mitglieder);
await d.exec(leihe(1, 1, '2026-10-01', "DATE '2026-10-28'"));
await d.exec(leihe(1, 2, '2026-11-01'));
await d.close();
// ein Exemplar ohne Rückgabe: abgewiesen
d = await frisch();
await d.exec(mitglieder);
await d.exec(leihe(1, 1, '2026-10-01'));
await assert.rejects(d.exec(leihe(1, 2, '2026-11-01')),
  /eine_offene_ausleihe/);
await d.close();
ok('P23', 'beide Deutungen passen ins Zielschema, die Lücke wird abgewiesen');

// P26: ein nachgetragenes Rückgabedatum, das zwei Ausleihen desselben Exemplars
// überlappen lässt, weist das gemeinsame Schema ab (Ausschlussregel S5)
d = await frisch();
await d.exec(mitglieder);
await d.exec(leihe(1, 2, '2026-11-01'));
await assert.rejects(d.exec(leihe(1, 1, '2026-10-01', "DATE '2026-11-15'")),
  /exclusion constraint/);
await d.exec(leihe(1, 1, '2026-10-01', "DATE '2026-11-01'"));
assert.equal((await d.query('SELECT count(*)::int AS n FROM ausleihe')).rows[0].n, 2);
await d.close();
ok('P26', 'Rückgabe 15.11. trotz Ausleihe ab 1.11. abgewiesen, Rückgabe am 1.11. angenommen');

// Lösung der Aufgabe zur Volkshochschule
await alle(async (db) => {
  await db.exec(`
    CREATE TABLE teilnehmer (teilnehmer_id int PRIMARY KEY,
      name text NOT NULL, telefon text);
    CREATE TABLE kurs (kurs_id int PRIMARY KEY,
      bezeichnung text NOT NULL, raum text, dozent text);
    CREATE TABLE anmeldung (teilnehmer_id int NOT NULL REFERENCES teilnehmer,
      kurs_id int NOT NULL REFERENCES kurs, PRIMARY KEY (teilnehmer_id, kurs_id));
    INSERT INTO teilnehmer VALUES (1, 'Dana Falk', '0100 1');
    INSERT INTO kurs VALUES (1, 'Töpfern', 'R 2', 'E. Grün');
    INSERT INTO kurs VALUES (2, 'Italienisch', 'R 5', 'H. Ilg');
    INSERT INTO anmeldung VALUES (1, 1);
    INSERT INTO teilnehmer VALUES (2, 'Emil Haas', '0100 2');
    INSERT INTO anmeldung VALUES (2, 1);`);
  // NOT NULL an jeder Schlüsselspalte, auch in SQLite (Kapitel 1)
  await assert.rejects(async () => db.exec('INSERT INTO anmeldung VALUES (NULL, NULL)'),
    /not-null|NOT NULL/);
  // Ändern: eine Zeile in kurs gilt für alle Anmeldungen des Kurses
  await db.exec("UPDATE kurs SET raum = 'R 7' WHERE kurs_id = 1");
  assert.deepEqual(await db.zeilen(`SELECT DISTINCT k.raum FROM anmeldung a
    JOIN kurs k ON k.kurs_id = a.kurs_id WHERE a.kurs_id = 1`), [{ raum: 'R 7' }]);
  assert.equal(await eine(db, 'SELECT count(*) FROM anmeldung'), 2);
  // Einfügen: Kurs 2 ohne Anmeldung; Löschen: Raum und Dozent bleiben
  await db.exec('DELETE FROM anmeldung');
  assert.equal(await eine(db, 'SELECT count(*) FROM kurs'), 2);
  assert.equal(await eine(db, 'SELECT count(*) FROM teilnehmer'), 2);
  await db.exec(
    'DROP TABLE anmeldung; DROP TABLE kurs; DROP TABLE teilnehmer');
});
ok('P24', 'Volkshochschule: drei Tabellen ohne die drei Anomalien');

await pg.close();
lite.close();
