// Prüfprogramm zu Kapitel 7. Aufruf im Ordner manuskript:
//   node pruefprogramme/kapitel-07.mjs
// Teil 1: PostgreSQL (PGlite, Erweiterung btree_gist) und SQLite (node:sqlite); eine PostgreSQL-
// Sitzung, bei SQLite in E45 zwei Verbindungen auf einer vorübergehenden Datei.
// Teil 2: zwei Sitzungen an einem eigenen Wegwerf-Cluster mit den lokalen Server-Programmen
// (Umgebungsvariablen PGBIN, PG07_DIR und PG07_PORT). Der Cluster lauscht nur auf 127.0.0.1,
// Vorgabe Port 54307, und wird am Ende gestoppt. Ohne Server-Programme wird Teil 2 übersprungen
// und so gemeldet. Teil 2 geprüft mit PostgreSQL 19.0 und 16.16 (PGBIN auf den jeweiligen bin-Ordner).
// Teil 1 läuft in PGlite (PostgreSQL 19.0); an Servern vor Version 18 bricht er unverändert bei E5 ab.
// buecherei.sql hat zwei Teile: Teil 1 (Tabellen, einfache Regeln) dient als Grundlage, an der
// die Listings einzeln erprobt werden; Teil 2 enthält dieselben Listings (E56). Das ganze Schema
// prüfen E51 bis E53 und, mit zwei Sitzungen, E55.
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const { PGlite } = await (await import('./umgebung.mjs')).ladePGlite();
const { btree_gist } = await (await import('./umgebung.mjs')).ladeErweiterung('btree_gist');
const schema = fs.readFileSync(new URL('buecherei.sql', import.meta.url), 'utf8').replace(/\r/g, '');
const marke = '-- ==== Teil 2';
assert.ok(schema.includes(marke), 'buecherei.sql ohne Teil 2');
const grund = schema.slice(0, schema.indexOf(marke)); // Teil 1: Tabellen und einfache Regeln

// Listings werden aus dem Kapiteltext gelesen: geprüft wird genau das Gedruckte.
const kapitel = (await import('./umgebung.mjs')).kapitelText(7).replace(/\r/g, '');
const listing = (label) => {
  const m = kapitel.match(new RegExp(`label=\\{lst:k07-${label}\\}[^\\n]*\\n([\\s\\S]*?)\\\\end\\{lstlisting\\}`));
  assert.ok(m, `Listing ${label} fehlt`);
  return m[1].trim().replace(/;$/, '');
};
const ok = (nr, text) => console.log(`${nr} bestanden: ${text}`);
const neu = async (mitErweiterung = true) => {
  const db = await PGlite.create({ extensions: { btree_gist } });
  if (mitErweiterung) await db.exec('CREATE EXTENSION btree_gist');
  return db;
};
const zeilen = async (db, sql) => (await db.query(sql)).rows;
const wert = async (db, sql) => Object.values((await zeilen(db, sql))[0])[0];
const scheitert = async (db, sql, code) => {
  let f;
  try { await db.exec(sql); } catch (e) { f = e; }
  assert.ok(f, `sollte scheitern: ${sql}`);
  assert.equal(f.code, code, `${sql}\n${f.message}`);
  return f.message;
};
// Bücherei mit zwei Werken, drei Exemplaren, zwei Mitgliedern
const bestand = `
  INSERT INTO werk (titel) VALUES ('Der Garten'), ('Das Meer');
  INSERT INTO exemplar (werk_id, signatur) VALUES (1,'G-1'), (1,'G-2'), (2,'M-1');
  INSERT INTO mitglied (name, anschrift, eintritt) VALUES
    ('Ada Berg','Hauptstr. 3','2026-01-05'), ('Ben Roth','Am Markt 1','2026-02-01');`;
const buecherei = async () => { const db = await neu(); await db.exec(schema + bestand); return db; };
// nur Teil 1, um ein Listing für sich zu erproben
const grundBuecherei = async () => { const db = await neu(); await db.exec(grund + bestand); return db; };
const leihe = (ex, m, von = '2026-11-02', bis = '2026-11-30', rueck = 'NULL') =>
  `INSERT INTO ausleihe (exemplar_id, mitglied_id, von, faellig, rueckgabe)
   VALUES (${ex}, ${m}, '${von}', '${bis}', ${rueck})`;

const lite = (fk) => new DatabaseSync(':memory:', { enableForeignKeyConstraints: fk });

let db = await buecherei();
console.log((await wert(db, 'SELECT version()')).split(' ').slice(0, 2).join(' ')
  + ', SQLite ' + lite(true).prepare('SELECT sqlite_version() AS v').get().v);

// ---- 7.1 -------------------------------------------------------------------
await scheitert(db, `INSERT INTO ausleihe (exemplar_id, von, faellig)
  VALUES (1, '2026-11-02', '2026-11-30')`, '23502');
{ const s = lite(true); s.exec('CREATE TABLE t (a int NOT NULL)');
  assert.throws(() => s.exec('INSERT INTO t VALUES (NULL)'), /NOT NULL/); }
await db.exec('CREATE TABLE vorgabe (a int DEFAULT -1 CHECK (a > 0))');
await scheitert(db, 'INSERT INTO vorgabe DEFAULT VALUES', '23514');
ok('E1', 'Ausleihe ohne Mitglied scheitert an NOT NULL (23502), ebenso in SQLite; CHECK gilt auch für Vorgaben');

await scheitert(db, leihe(1, 1, '2026-11-30', '2026-11-02'), '23514');
await db.exec(`CREATE TABLE frist (von date, faellig date, CHECK (faellig >= von));
  INSERT INTO frist VALUES ('2026-11-02', NULL);`);
assert.equal(await wert(db, 'SELECT count(*)::int FROM frist'), 1);
assert.equal(await wert(db, `SELECT (NULL::date >= date '2026-11-02') IS NULL`), true);
{ const s = lite(true); s.exec('CREATE TABLE frist (von text, faellig text, CHECK (faellig >= von))');
  s.exec(`INSERT INTO frist VALUES ('2026-11-02', NULL)`);
  assert.throws(() => s.exec(`INSERT INTO frist VALUES ('2026-11-30', '2026-11-02')`), /CHECK/); }
ok('E2', 'CHECK weist FALSE ab und lässt ein Ergebnis NULL durch (PostgreSQL und SQLite)');

const unterabfrage = `CREATE TABLE u (m int CHECK ((SELECT count(*) FROM frist) < 5))`;
await scheitert(db, unterabfrage, '0A000');
assert.throws(() => lite(true).exec(
  'CREATE TABLE f (a int); CREATE TABLE u (m int CHECK ((SELECT count(*) FROM f) < 5))'), /subquer/);
ok('E3', 'eine Unterabfrage in CHECK wird schon beim Anlegen abgelehnt');

await scheitert(db, `INSERT INTO exemplar (werk_id, signatur) VALUES (2, 'G-1')`, '23505');
await db.exec(`INSERT INTO werk (titel, isbn) VALUES ('Heft 1', NULL), ('Heft 2', NULL);
  CREATE TABLE n (isbn text UNIQUE NULLS NOT DISTINCT); INSERT INTO n VALUES (NULL);`);
await scheitert(db, 'INSERT INTO n VALUES (NULL)', '23505');
{ const s = lite(true); s.exec('CREATE TABLE w (isbn text UNIQUE)');
  s.exec('INSERT INTO w VALUES (NULL); INSERT INTO w VALUES (NULL)');
  assert.equal(s.prepare('SELECT count(*) AS n FROM w').get().n, 2); }
ok('E4', 'UNIQUE lässt mehrere NULL zu; mit NULLS NOT DISTINCT nur eines');

await db.exec(`CREATE TABLE g (betrag numeric,
  CONSTRAINT betrag_positiv CHECK (betrag > 0) NOT ENFORCED); INSERT INTO g VALUES (-1);`);
assert.equal(await wert(db, 'SELECT count(*)::int FROM g'), 1);
const meldung = await scheitert(db, `INSERT INTO gebuehr (ausleihe_id, betrag, entstanden)
  VALUES (1, -2, '2026-11-02')`, '23514');
assert.match(meldung, /gebuehr_betrag_check/);
ok('E5', 'NOT ENFORCED prüft nicht; die Meldung eines CHECK nennt den Namen der Regel');

// ---- 7.2 -------------------------------------------------------------------
db = await buecherei();
await scheitert(db, leihe(99, 1), '23503');
await db.exec(`CREATE TABLE tipp (mitglied_id int REFERENCES mitglied);
  INSERT INTO tipp VALUES (NULL);`);
const liteFk = (an) => { const s = lite(an); s.exec(`CREATE TABLE m (id integer PRIMARY KEY);
  CREATE TABLE a (m int REFERENCES m)`); return s; };
liteFk(false).exec('INSERT INTO a VALUES (99)');
assert.throws(() => liteFk(true).exec('INSERT INTO a VALUES (99)'), /FOREIGN KEY/);
assert.equal(new DatabaseSync(':memory:').prepare('PRAGMA foreign_keys').get().foreign_keys, 1);
ok('E6', 'verwaiste Ausleihe scheitert (23503); SQLite prüft nur mit eingeschalteter Prüfung, node:sqlite schaltet sie ein');

await db.exec(leihe(1, 1, '2026-10-01', '2026-10-29', `'2026-10-20'`));
await scheitert(db, 'DELETE FROM mitglied WHERE mitglied_id = 1', '23503');
ok('E7', 'ohne Angabe blockiert auch eine längst zurückgegebene Ausleihe das Löschen');

const regel = `
  CREATE TABLE mitglied (mitglied_id int PRIMARY KEY, name text NOT NULL);
  ${listing('anonym')};
  INSERT INTO mitglied VALUES (1, 'Ada Berg'), (2, 'Ben Roth');
  INSERT INTO ausleihe VALUES (1, 1, '2026-10-20'), (2, 2, NULL);`;
db = await neu(); await db.exec(regel);
await db.exec('DELETE FROM mitglied WHERE mitglied_id = 1');
assert.equal(await wert(db, 'SELECT mitglied_id FROM ausleihe WHERE ausleihe_id = 1'), null);
assert.match(await scheitert(db, 'DELETE FROM mitglied WHERE mitglied_id = 2', '23514'),
  /offen_braucht_mitglied/);
{ const s = lite(true); s.exec(regel);
  s.exec('DELETE FROM mitglied WHERE mitglied_id = 1');
  assert.throws(() => s.exec('DELETE FROM mitglied WHERE mitglied_id = 2'), /offen_braucht/); }
// gewählter Weg am gemeinsamen Schema: erst bezahlte Gebühren, dann die Ausleihe, dann das Mitglied
db = await buecherei();
await db.exec(leihe(1, 1, '2026-01-05', '2026-02-02', `'2026-01-20'`));
await db.exec(leihe(2, 2));
await db.exec(`INSERT INTO gebuehr (ausleihe_id, betrag, entstanden, bezahlt)
  VALUES (1, 2, '2026-01-20', '2026-01-21')`);
const weg = (m) => `DELETE FROM mitglied WHERE mitglied_id = ${m}`;
await scheitert(db, weg(1), '23503');
await scheitert(db, 'DELETE FROM ausleihe WHERE ausleihe_id = 1', '23503');
await db.exec('DELETE FROM gebuehr WHERE ausleihe_id = 1 AND bezahlt IS NOT NULL');
await db.exec('DELETE FROM ausleihe WHERE ausleihe_id = 1');
await db.exec(weg(1));
await scheitert(db, weg(2), '23503'); // offene Ausleihe hält das Mitglied
ok('E8', 'verworfen: SET NULL plus CHECK macht anonym; gewählt: Gebühr, Ausleihe, Mitglied nacheinander');

db = await neu();
await db.exec(`CREATE TABLE p (id int PRIMARY KEY);
  CREATE TABLE k (p int REFERENCES p ON DELETE CASCADE);
  INSERT INTO p VALUES (1); INSERT INTO k VALUES (1), (1); DELETE FROM p;`);
assert.equal(await wert(db, 'SELECT count(*)::int FROM k'), 0);
for (const [aktion, code] of [['NO ACTION DEFERRABLE INITIALLY DEFERRED', null], ['RESTRICT', '23001']]) {
  await db.exec(`DROP TABLE k; DELETE FROM p; CREATE TABLE k (p int REFERENCES p ON DELETE ${aktion});
    INSERT INTO p VALUES (1); INSERT INTO k VALUES (1);`);
  const tausch = 'BEGIN; DELETE FROM p WHERE id = 1; INSERT INTO p VALUES (1); COMMIT';
  if (code === null) await db.exec(tausch);
  else { await scheitert(db, tausch, code); await db.exec('ROLLBACK'); }
}
ok('E9', 'CASCADE löscht mit; aufgeschobenes NO ACTION prüft am Ende, RESTRICT sofort (23001)');

// ---- 7.3 -------------------------------------------------------------------
db = await grundBuecherei();
await db.exec('DROP INDEX eine_offene_ausleihe');
await db.exec(listing('teil'));
await db.exec(leihe(1, 1));
assert.match(await scheitert(db, leihe(1, 2), '23505'), /eine_offene_ausleihe/);
await db.exec(`UPDATE ausleihe SET rueckgabe = '2026-11-10' WHERE exemplar_id = 1`);
await db.exec(leihe(1, 2, '2026-11-10', '2026-12-08'));
await scheitert(db, 'ALTER TABLE ausleihe ADD UNIQUE (exemplar_id) WHERE rueckgabe IS NULL', '42601');
{ const s = lite(true); s.exec(`CREATE TABLE a (ex int, rueckgabe text);
  CREATE UNIQUE INDEX eine ON a (ex) WHERE rueckgabe IS NULL;
  INSERT INTO a VALUES (1, '2026-10-01'), (1, NULL)`);
  assert.throws(() => s.exec('INSERT INTO a VALUES (1, NULL)'), /UNIQUE/); }
ok('E10', 'partieller eindeutiger Index: höchstens eine offene Ausleihe je Exemplar');

const excl = listing('excl');
assert.match(excl, /^CREATE EXTENSION IF NOT EXISTS btree_gist;/);
const ausschluss = excl.replace('CREATE EXTENSION IF NOT EXISTS btree_gist;', '');
await scheitert(await neu(false), ausschluss, '42704');
db = await neu(); await db.exec(ausschluss);
const bel = (ex, r) => `INSERT INTO belegung VALUES (${ex}, '${r}')`;
await db.exec(bel(1, '[2026-11-01,2026-11-10)'));
await db.exec(bel(1, '[2026-11-10,2026-11-20)'));
await db.exec(bel(2, '[2026-11-05,2026-11-15)'));
assert.match(await scheitert(db, bel(1, '[2026-11-05,2026-11-07)'), '23P01'), /keine_ueberschneidung/);
await db.exec(bel(1, '[2026-12-01,)'));
await scheitert(db, bel(1, '[2027-03-01,2027-03-08)'), '23P01');
ok('E11', 'Ausschlussregel: ohne btree_gist nicht anlegbar; Überschneidung 23P01, Anschluss erlaubt');

// ---- 7.4 -------------------------------------------------------------------
db = await buecherei();
await db.exec('BEGIN'); await db.exec(leihe(1, 1));
await scheitert(db, leihe(99, 1), '23503');
await scheitert(db, 'SELECT 1', '25P02');
await db.exec('COMMIT');
assert.equal(await wert(db, 'SELECT count(*)::int FROM ausleihe'), 0);
ok('E12', 'nach einem Fehler ist die Transaktion abgebrochen; auch COMMIT rollt zurück');

await db.exec('BEGIN'); await db.exec(leihe(1, 1));
await db.exec('SAVEPOINT zweite');
await scheitert(db, leihe(99, 1), '23503');
await db.exec('ROLLBACK TO SAVEPOINT zweite'); await db.exec(leihe(2, 1)); await db.exec('COMMIT');
assert.equal(await wert(db, 'SELECT count(*)::int FROM ausleihe'), 2);
{ const s = lite(true); s.exec('CREATE TABLE t (a int UNIQUE)');
  s.exec('BEGIN; INSERT INTO t VALUES (1)');
  assert.throws(() => s.exec('INSERT INTO t VALUES (1)'), /UNIQUE/);
  s.exec('INSERT INTO t VALUES (2); COMMIT');
  assert.equal(s.prepare('SELECT count(*) AS n FROM t').get().n, 2); }
ok('E13', 'Sicherungspunkt rettet die Transaktion; SQLite verwirft nur die fehlerhafte Anweisung');

// ---- 7.5 -------------------------------------------------------------------
// weitere Exemplare (4 bis 8) für die Mengenregel R2
const mehr = `INSERT INTO exemplar (werk_id, signatur) VALUES
  (1,'G-3'), (1,'G-4'), (2,'M-2'), (2,'M-3'), (2,'M-4')`;
// gedruckt: Listing lst:k07-trigger, ändert die Mitgliedszeile; zwei Abwandlungen zum Vergleich
const gedruckt = listing('trigger');
const zeilenAenderung = /UPDATE mitglied SET sperrversion = sperrversion \+ 1\s+WHERE mitglied_id = NEW\.mitglied_id;/;
assert.match(gedruckt, zeilenAenderung);
const trigger = gedruckt.replace(zeilenAenderung, ''); // ohne Sperre
const nurSperre = gedruckt.replace(zeilenAenderung,
  'PERFORM 1 FROM mitglied WHERE mitglied_id = NEW.mitglied_id FOR NO KEY UPDATE;');
assert.notEqual(trigger, gedruckt); assert.notEqual(nurSperre, gedruckt);
db = await grundBuecherei(); await db.exec(mehr); await db.exec(gedruckt);
for (const ex of [1, 2, 3, 4, 5]) await db.exec(leihe(ex, 1));
await scheitert(db, leihe(6, 1), '23514');
await db.exec(leihe(7, 1, '2026-09-01', '2026-09-29', `'2026-09-20'`));
// die Identitätsspalte selbst lässt sich nicht auf ihren eigenen Wert setzen
await scheitert(db, 'UPDATE mitglied SET mitglied_id = mitglied_id WHERE mitglied_id = 1', '428C9');
ok('E14', 'der Trigger lehnt die sechste offene Ausleihe ab, eine zurückgegebene nimmt er an; '
  + 'mitglied_id = mitglied_id scheitert an der Identitätsspalte (428C9)');

db = await grundBuecherei(); await db.exec(mehr);
for (const ex of [1, 2, 3, 4, 5, 6]) await db.exec(leihe(ex, 1));
await db.exec(trigger); // nachträglich: sechs offene bleiben unbemerkt
assert.equal(await wert(db, 'SELECT count(*)::int FROM ausleihe WHERE rueckgabe IS NULL'), 6);
await db.exec('ALTER TABLE ausleihe DISABLE TRIGGER ausleihe_grenze');
await db.exec(leihe(7, 1));
assert.equal(await wert(db, 'SELECT count(*)::int FROM ausleihe WHERE rueckgabe IS NULL'), 7);
const offene = 'SELECT count(*)::int FROM ausleihe WHERE mitglied_id = 1 AND rueckgabe IS NULL';
const nurEinfuegen = gedruckt.replace('BEFORE INSERT OR UPDATE OF mitglied_id, rueckgabe ON', 'BEFORE INSERT ON');
assert.notEqual(nurEinfuegen, gedruckt);
for (const aenderung of [
  'UPDATE ausleihe SET rueckgabe = NULL WHERE exemplar_id = 7',
  'UPDATE ausleihe SET mitglied_id = 1 WHERE exemplar_id = 7',
]) {
  for (const [fassung, abgewiesen] of [[nurEinfuegen, false], [gedruckt, true]]) {
    db = await grundBuecherei(); await db.exec(mehr); await db.exec(fassung);
    for (const ex of [1, 2, 3, 4, 5]) await db.exec(leihe(ex, 1));
    await db.exec(aenderung.includes('mitglied_id = 1')
      ? leihe(7, 2) : leihe(7, 1, '2026-11-02', '2026-11-30', `'2026-11-03'`));
    if (abgewiesen) await scheitert(db, aenderung, '23514');
    else await db.exec(aenderung);
    assert.equal(await wert(db, offene), abgewiesen ? 5 : 6);
    // die eigene Zeile zählt nicht mit: bei fünf offenen bleibt sie änderbar
    if (abgewiesen) await db.exec('UPDATE ausleihe SET mitglied_id = 1 WHERE exemplar_id = 1');
  }
}
ok('E15', 'Trigger: kein Altbestand, abschaltbar; nur für INSERT umgeht UPDATE R2, die gedruckte Fassung nicht');

{ const s = lite(true); s.exec(`CREATE TABLE a (m int);
  CREATE TRIGGER g BEFORE INSERT ON a
  WHEN (SELECT count(*) FROM a WHERE m = NEW.m) >= 5
  BEGIN SELECT RAISE(ABORT, 'zu viele'); END;
  INSERT INTO a VALUES (1), (1), (1), (1), (1)`);
  assert.throws(() => s.exec('INSERT INTO a VALUES (1)'), /zu viele/); }
ok('E16', 'dieselbe Mengenregel als Trigger in SQLite');

// ---- 7.6 -------------------------------------------------------------------
db = await neu();
await db.exec(ausschluss);
await db.exec(bel(1, '[2026-11-01,2026-11-10)'));
await db.exec(bel(1, '[2026-11-05,2026-11-05)'));
await db.exec(bel(1, '[2026-11-05,2026-11-05)'));
assert.equal(await wert(db, 'SELECT count(*)::int FROM belegung WHERE isempty(zeitraum)'), 2);
assert.equal(await wert(db, `SELECT daterange('2026-11-05','2026-11-05') && daterange(NULL,NULL)`), false);
const ohne = listing('overlaps');
await scheitert(await neu(false), ohne, '42704');
await db.exec(ohne);
const v = (ex, von, r) => `INSERT INTO verleih (exemplar_id, von, rueckgabe)
  VALUES (${ex}, '${von}', ${r ? `'${r}'` : 'NULL'})`;
await db.exec(v(1, '2026-11-01', '2026-11-10'));
await db.exec(v(1, '2026-11-10', null));
await scheitert(db, v(1, '2026-12-01', '2026-12-08'), '23P01');
await scheitert(db, v(1, '2026-11-09', '2026-11-12'), '23P01');
await db.exec(v(1, '2026-09-01', '2026-09-08')); // früher: erlaubt
const leer = await scheitert(db, v(1, '2026-10-05', '2026-10-05'), '23514');
console.log(`   leerer Zeitraum: ${leer}`);
assert.equal(await wert(db, `SELECT am.amname FROM pg_class c JOIN pg_am am ON am.oid = c.relam
  WHERE c.relname = 'verleih_ohne_ueberschneidung'`), 'gist');
ok('E17', 'leere Zeiträume: EXCLUDE nimmt sie an, WITHOUT OVERLAPS nicht; Index ist GiST');

await db.exec(`
  CREATE TABLE mitgliedschaft (mitglied_id int, gueltig daterange,
    PRIMARY KEY (mitglied_id, gueltig WITHOUT OVERLAPS));
  INSERT INTO mitgliedschaft VALUES
    (1, '[2025-01-01,2026-01-01)'), (1, '[2026-01-01,2027-01-01)');
  CREATE TABLE nutzung (mitglied_id int, zeitraum daterange,
    FOREIGN KEY (mitglied_id, PERIOD zeitraum)
      REFERENCES mitgliedschaft (mitglied_id, PERIOD gueltig));
  INSERT INTO nutzung VALUES (1, '[2025-12-20,2026-01-10)');`);
await scheitert(db, `INSERT INTO nutzung VALUES (1, '[2026-12-20,2027-01-10)')`, '23503');
await scheitert(db, `CREATE TABLE x (mitglied_id int, zeitraum daterange,
  FOREIGN KEY (mitglied_id, PERIOD zeitraum)
  REFERENCES mitgliedschaft (mitglied_id, PERIOD gueltig) ON DELETE CASCADE)`, '0A000');
// echte Lücke zwischen zwei Mitgliedschaften
await db.exec(`INSERT INTO mitgliedschaft VALUES
  (2, '[2025-01-01,2025-06-01)'), (2, '[2025-07-01,2026-01-01)')`);
await scheitert(db, `INSERT INTO nutzung VALUES (2, '[2025-05-20,2025-07-10)')`, '23503');
await db.exec(`INSERT INTO nutzung VALUES (2, '[2025-07-01,2025-07-10)')`);
ok('E18', 'PERIOD-Fremdschlüssel: anschließende Zeilen decken ab; Lücke und Überstand 23503; kein CASCADE');

// ---- 7.7, eine Sitzung ------------------------------------------------------
db = await buecherei(); await db.exec(leihe(1, 1));
await db.exec('ALTER TABLE ausleihe ADD COLUMN version int NOT NULL DEFAULT 1');
const aendern = (frist) => db.query(listing('version').split(';')[0], [frist, 1, 1]);
assert.equal((await aendern('2026-12-14')).affectedRows, 1);
assert.equal((await aendern('2026-12-07')).affectedRows, 0);
ok('E19', 'Versionsspalte: die zweite Änderung mit altem Stand trifft 0 Zeilen');

db = await buecherei();
const [anlegen, , einfuegen] = listing('anfrage').split(';').map((x) => x.trim());
await db.exec(anlegen);
assert.match(einfuegen, /^INSERT INTO anfrage/);
const id = '00000000-0000-4000-8000-000000000007';
const verleihen = async (ex, m) => db.transaction(async (t) => {
  const inhalt = `exemplar=${ex};mitglied=${m}`;
  const neuA = await t.query(einfuegen, [id, inhalt]);
  if (neuA.affectedRows === 0) {
    const alt = (await t.query('SELECT inhalt, ausleihe_id FROM anfrage WHERE anfrage_id = $1', [id])).rows[0];
    if (alt.inhalt !== inhalt) throw new Error('Kennung mit anderem Inhalt');
    return alt.ausleihe_id;
  }
  const a = (await t.query(`INSERT INTO ausleihe (exemplar_id, mitglied_id, von, faellig)
    VALUES ($1, $2, '2026-11-02', '2026-11-30') RETURNING ausleihe_id`, [ex, m])).rows[0].ausleihe_id;
  await t.query('UPDATE anfrage SET ausleihe_id = $1 WHERE anfrage_id = $2', [a, id]);
  return a;
});
await assert.rejects(verleihen(99, 1), (f) => f.code === '23503');
assert.equal(await wert(db, 'SELECT count(*)::int FROM anfrage'), 0);
const erste = await verleihen(1, 1);
assert.equal(await verleihen(1, 1), erste);
assert.equal(await wert(db, 'SELECT count(*)::int FROM ausleihe'), 1);
await assert.rejects(verleihen(2, 1), /anderem Inhalt/);
ok('E20', 'doppelte Anfrage: eine Ausleihe, gleiche Antwort; nach Fehlschlag bleibt keine Kennung');

const sel = await zeilen(db, `INSERT INTO anfrage (anfrage_id, inhalt) VALUES ('${id}', 'egal')
  ON CONFLICT (anfrage_id) DO SELECT RETURNING ausleihe_id`);
assert.equal(sel[0].ausleihe_id, erste);
ok('E21', 'PostgreSQL 19: ON CONFLICT DO SELECT liefert die vorhandene Zeile zurück');

// ---- Prüfen: fünf ungültige Einfügungen ------------------------------------
db = await buecherei(); await db.exec(leihe(1, 1));
const fuenf = [
  [`INSERT INTO mitglied (name, eintritt) VALUES ('Cem Kaya', '2026-11-02')`, '23502'],
  [leihe(2, 2, '2026-11-02', '2026-11-01'), '23514'],
  [`INSERT INTO exemplar (werk_id, signatur) VALUES (2, 'G-1')`, '23505'],
  [leihe(2, 77), '23503'],
  [leihe(1, 2), '23505'],
];
for (const [sql, code] of fuenf) await scheitert(db, sql, code);
assert.equal(await wert(db, 'SELECT count(*)::int FROM ausleihe'), 1);
ok('E22', 'alle fünf ungültigen Einfügungen scheitern mit 23502, 23514, 23505, 23503, 23505');

// ---- Ergänzungen: R3, R4, mehrspaltige Regeln --------------------------------
db = await buecherei();
await db.exec('ALTER TABLE ausleihe ADD CONSTRAINT frist CHECK (faellig = von + 28)');
await db.exec(leihe(1, 1, '2026-11-02', '2026-11-30'));
await scheitert(db, `UPDATE ausleihe SET faellig = '2026-12-14' WHERE ausleihe_id = 1`, '23514');
ok('E39', 'CHECK (faellig = von + 28) gilt auch beim Ändern und verbietet jede Verlängerung');

const praesenz = listing('praesenz');
db = await grundBuecherei(); await db.exec(praesenz);
// der alte Verweis über exemplar_id allein ist ersetzt, ausleihe hat weiter zwei Fremdschlüssel
assert.equal(await wert(db, `SELECT count(*)::int FROM pg_constraint
  WHERE contype = 'f' AND conrelid = 'ausleihe'::regclass`), 2);
await db.exec('UPDATE exemplar SET praesenz = true WHERE exemplar_id = 3');
await scheitert(db, leihe(3, 1), '23503');
await scheitert(db, `INSERT INTO ausleihe (exemplar_id, mitglied_id, von, faellig, praesenz)
  VALUES (3, 1, '2026-11-02', '2026-11-30', true)`, '23514');
await db.exec(leihe(1, 1, '2026-10-01', '2026-10-29', `'2026-10-20'`));
await scheitert(db, 'UPDATE exemplar SET praesenz = true WHERE exemplar_id = 1', '23503');
{ const s = lite(true); s.exec(`
    CREATE TABLE e (id integer PRIMARY KEY, praesenz int NOT NULL, UNIQUE (id, praesenz));
    CREATE TABLE a (ex int NOT NULL, praesenz int NOT NULL DEFAULT 0 CHECK (praesenz = 0),
      FOREIGN KEY (ex, praesenz) REFERENCES e (id, praesenz));
    INSERT INTO e VALUES (1, 0), (3, 1);
    INSERT INTO a (ex) VALUES (1)`);
  assert.throws(() => s.exec('INSERT INTO a (ex) VALUES (3)'), /FOREIGN KEY/);
  assert.throws(() => s.exec('INSERT INTO a VALUES (3, 1)'), /CHECK/);
  assert.throws(() => s.exec('UPDATE e SET praesenz = 1 WHERE id = 1'), /FOREIGN KEY/); }
ok('E40', 'Verweis über zwei Spalten: Präsenzexemplar nicht ausleihbar; mit Ausleihen nicht mehr umstellbar');

db = await neu();
await db.exec(`CREATE TABLE p (a int, b int, PRIMARY KEY (a, b));
  CREATE TABLE einfach (a int, b int, FOREIGN KEY (a, b) REFERENCES p);
  CREATE TABLE voll (a int, b int, FOREIGN KEY (a, b) REFERENCES p MATCH FULL);
  INSERT INTO einfach VALUES (99, NULL);`);
await scheitert(db, 'INSERT INTO voll VALUES (99, NULL)', '23503');
{ const s = lite(true); s.exec(`CREATE TABLE p (a int, b int, PRIMARY KEY (a, b));
    CREATE TABLE voll (a int, b int, FOREIGN KEY (a, b) REFERENCES p MATCH FULL);
    INSERT INTO voll VALUES (99, NULL)`);
  assert.equal(s.prepare('SELECT count(*) AS n FROM voll').get().n, 1); }
ok('E41', 'MATCH SIMPLE lässt (99, NULL) zu, MATCH FULL nicht; SQLite setzt MATCH FULL nicht durch');

db = await buecherei();
await db.exec('INSERT INTO vormerkung (werk_id, mitglied_id) VALUES (1, 1), (1, 2), (2, 1)');
await scheitert(db, 'INSERT INTO vormerkung (werk_id, mitglied_id) VALUES (1, 1)', '23505');
ok('E42', 'UNIQUE (werk_id, mitglied_id) verbietet nur dieselbe Kombination');

// ---- R3 als Trigger, Prüfaufgaben 2 und 3 -----------------------------------
const fristListing = listing('frist');
db = await grundBuecherei();
await db.exec(fristListing);
await scheitert(db, leihe(1, 1, '2026-11-02', '2026-12-14'), '23514');
await db.exec(leihe(1, 1, '2026-11-02', '2026-11-30'));
await db.exec(`UPDATE ausleihe SET faellig = '2026-12-14' WHERE exemplar_id = 1`);
ok('E46', 'R3 als Trigger beim Einfügen: falsche Frist abgewiesen, spätere Verlängerung erlaubt');

db = await buecherei();
await db.exec('ALTER TABLE vormerkung ADD COLUMN erledigt date');
await db.exec('CREATE UNIQUE INDEX eine_offene_vormerkung ON vormerkung (werk_id, mitglied_id) WHERE erledigt IS NULL');
const vm = 'INSERT INTO vormerkung (werk_id, mitglied_id) VALUES (1, 1)';
await db.exec(vm);
await db.exec(`UPDATE vormerkung SET erledigt = '2026-11-10'`);
assert.match(await scheitert(db, vm, '23505'), /vormerkung_werk_id_mitglied_id_key/);
await db.exec('ALTER TABLE vormerkung DROP CONSTRAINT vormerkung_werk_id_mitglied_id_key');
await db.exec(vm);
assert.match(await scheitert(db, vm, '23505'), /eine_offene_vormerkung/);
ok('E47', 'Aufgabe 2: alte UNIQUE-Regel muss entfallen; dann höchstens eine offene Vormerkung');

db = await buecherei(); await db.exec(leihe(1, 1));
assert.equal(await wert(db, `SELECT count(*)::int FROM pg_constraint
  WHERE conrelid = 'gebuehr'::regclass AND pg_get_constraintdef(oid) = 'CHECK ((bezahlt >= entstanden))'`), 1);
const geb = (b) => `INSERT INTO gebuehr (ausleihe_id, betrag, entstanden, bezahlt)
  VALUES (1, 2, '2026-12-01', ${b})`;
await db.exec(geb('NULL'));
await scheitert(db, geb(`'2026-11-30'`), '23514');
ok('E48', 'Aufgabe 3: das Schema enthält CHECK (bezahlt >= entstanden); unbezahlt (NULL) besteht, '
  + 'Zahlung vor Entstehung wird abgewiesen');

// ---- Referenzschema: Teil 2 sind die Listings (E56) ---------------------------
{
  const glatt = (s) => s.replace(/--[^\n]*/g, '').replace(/\s+/g, ' ').replace(/\s*;\s*$/, '').trim();
  const teil2 = schema.slice(schema.indexOf(marke)).replace(/^[^\n]*\n/, '');
  const listings = ['praesenz', 'trigger', 'frist', 'belegt'].map((n) => glatt(listing(n)));
  assert.equal(glatt(teil2), listings.join('; '));
  ok('E56', 'Teil 2 von buecherei.sql besteht wörtlich aus den Listings praesenz, trigger, frist, belegt');
}

// ---- Referenzschema: je ein Verstoß gegen jede Regel (E51, Anlage) ----------
// Bestand wie oben, dazu die Exemplare 4 bis 8 und ein Präsenzexemplar (Nr. 9)
const probe = [];
{
  const vorrat = `${bestand} ${mehr};
    INSERT INTO exemplar (werk_id, signatur, praesenz) VALUES (2, 'M-P', true);
    INSERT INTO person (name) VALUES ('Mira Holt');
    INSERT INTO werk_person (werk_id, person_id, rolle) VALUES (1, 1, 'Autor');`;
  const fuenfOffen = [1, 2, 3, 4, 5].map((e) => leihe(e, 1)).join(';');
  const versuch = async (regel, text, sql, erwartet, vorher = '') => {
    const d = await neu(false); // ohne btree_gist: das Schema braucht die Erweiterung nicht
    await d.exec(schema + vorrat);
    if (vorher) await d.exec(vorher);
    let code = 'angenommen';
    try { await d.exec(sql); } catch (f) { code = f.code; }
    await d.close();
    probe.push([regel, text, code]);
    assert.equal(code, erwartet, `${regel} ${text}`);
  };
  const leiheF = (ex, m, von, faellig, rueck = 'NULL') => leihe(ex, m, von, faellig, rueck);
  await versuch('R1', 'zweite offene Ausleihe desselben Exemplars', leihe(1, 2), '23505', leihe(1, 1));
  await versuch('R2', 'sechste offene Ausleihe eines Mitglieds', leihe(6, 1), '23514', fuenfOffen);
  await versuch('R2', 'sechs offene Ausleihen in einer Anweisung', `INSERT INTO ausleihe
    (exemplar_id, mitglied_id, von, faellig) SELECT e, 1, DATE '2026-11-02', DATE '2026-11-30'
    FROM generate_series(1, 6) AS e`, '23514');
  await versuch('R2', 'erledigte Ausleihe als sechste wieder öffnen',
    'UPDATE ausleihe SET rueckgabe = NULL WHERE exemplar_id = 6', '23514',
    fuenfOffen + ';' + leiheF(6, 1, '2026-10-01', '2026-10-29', `'2026-10-05'`));
  await versuch('R2', 'offene Ausleihe einem Mitglied mit fünf zuschreiben',
    'UPDATE ausleihe SET mitglied_id = 1 WHERE exemplar_id = 6', '23514', fuenfOffen + ';' + leihe(6, 2));
  await versuch('R3', 'Fälligkeit bei Beginn nicht 28 Tage danach', leiheF(1, 1, '2026-11-02', '2026-12-14'), '23514');
  await versuch('R4', 'Ausleihe eines Präsenzexemplars', leihe(9, 1), '23503');
  await versuch('R4', 'dieselbe mit praesenz = true', `INSERT INTO ausleihe
    (exemplar_id, mitglied_id, von, faellig, praesenz) VALUES (9, 1, '2026-11-02', '2026-11-30', true)`, '23514');
  await versuch('R4', 'verliehenes Exemplar zum Präsenzexemplar erklären',
    'UPDATE exemplar SET praesenz = true WHERE exemplar_id = 1', '23503', leihe(1, 1));
  await versuch('R5', 'Vormerkung für ein Exemplar', `INSERT INTO vormerkung (exemplar_id, mitglied_id)
    VALUES (1, 1)`, '42703');
  await versuch('S1', 'Ausleihe ohne Mitglied', `INSERT INTO ausleihe (exemplar_id, von, faellig)
    VALUES (1, '2026-11-02', '2026-11-30')`, '23502');
  await versuch('S1', 'Ausleihe für ein Mitglied, das es nicht gibt', leihe(1, 99), '23503');
  await versuch('S2', 'Fälligkeit nachträglich vor den Beginn gelegt',
    `UPDATE ausleihe SET faellig = '2026-11-01'`, '23514', leihe(1, 1));
  await versuch('S2', 'Rückgabe vor dem Beginn', `UPDATE ausleihe SET rueckgabe = '2026-11-01'`, '23514', leihe(1, 1));
  await versuch('S3', 'zweites Exemplar mit derselben Signatur', `INSERT INTO exemplar (werk_id, signatur)
    VALUES (2, 'G-1')`, '23505');
  await versuch('S4', 'Mitglied löschen, auf das eine Ausleihe verweist',
    'DELETE FROM mitglied WHERE mitglied_id = 1', '23503', leihe(1, 1));
  await versuch('S5', 'überlappende erledigte Ausleihe nachtragen',
    leiheF(1, 2, '2026-10-05', '2026-11-02', `'2026-10-12'`), '23P01',
    leiheF(1, 1, '2026-10-01', '2026-10-29', `'2026-10-20'`));
  await versuch('S5', 'Ausleihe am selben Tag in eine offene hinein',
    leiheF(1, 2, '2026-11-05', '2026-12-03', `'2026-11-05'`), '23P01', leihe(1, 1));
  await versuch('S5', 'Rückgabe nachträglich in die nächste Ausleihe verlegt',
    `UPDATE ausleihe SET rueckgabe = '2026-10-25' WHERE ausleihe_id = 1`, '23P01',
    leiheF(1, 1, '2026-10-01', '2026-10-29', `'2026-10-10'`) + ';'
    + leiheF(1, 2, '2026-10-20', '2026-11-17', `'2026-10-30'`));
  await versuch('Typ', 'Mitglied mit einem Namen nur aus Leerzeichen', `INSERT INTO mitglied
    (name, anschrift, eintritt) VALUES ('  ', 'Weg 1', '2026-01-01')`, '23514');
  await versuch('Typ', 'Eintrittsdatum infinity', `INSERT INTO mitglied (name, anschrift, eintritt)
    VALUES ('Cem Kaya', 'Weg 1', 'infinity')`, '23514');
  await versuch('Typ', 'Fälligkeit nachträglich auf infinity verlängert',
    `UPDATE ausleihe SET faellig = 'infinity'`, '23514', leihe(1, 1));
  await versuch('Typ', 'Vormerkung mit dem Zeitpunkt -infinity', `INSERT INTO vormerkung
    (werk_id, mitglied_id, erfasst) VALUES (1, 1, '-infinity')`, '23514');
  await versuch('Typ', 'Gebühr von 0,00 Euro', `INSERT INTO gebuehr (ausleihe_id, betrag, entstanden)
    VALUES (1, 0, '2026-12-01')`, '23514', leihe(1, 1));
  await versuch('Typ', 'Gebühr NaN', `INSERT INTO gebuehr (ausleihe_id, betrag, entstanden)
    VALUES (1, 'NaN', '2026-12-01')`, '23514', leihe(1, 1));
  await versuch('Typ', 'Zahlung vor der Entstehung der Gebühr', `INSERT INTO gebuehr
    (ausleihe_id, betrag, entstanden, bezahlt) VALUES (1, 2, '2026-12-01', '2026-11-30')`, '23514', leihe(1, 1));
  await versuch('Typ', 'ISBN mit Bindestrichen', `INSERT INTO werk (titel, isbn)
    VALUES ('Heft', '978-3-16-148410-0')`, '23514');
  await versuch('Schl.', 'zweite Vormerkung desselben Mitglieds für dasselbe Werk',
    'INSERT INTO vormerkung (werk_id, mitglied_id) VALUES (1, 1)', '23505',
    'INSERT INTO vormerkung (werk_id, mitglied_id) VALUES (1, 1)');
  await versuch('Schl.', 'dieselbe Mitwirkung zweimal', `INSERT INTO werk_person VALUES (1, 1, 'Autor')`, '23505');
  await versuch('Schl.', 'dieselbe Person in zwei Rollen am selben Werk',
    `INSERT INTO werk_person VALUES (1, 1, 'Illustration')`, 'angenommen');
  await versuch('R1', 'nach der Rückgabe am selben Tag neu verleihen (gewollt)',
    leiheF(1, 2, '2026-11-10', '2026-12-08'), 'angenommen',
    leiheF(1, 1, '2026-11-02', '2026-11-30', `'2026-11-10'`));
  await versuch('R2', 'erledigte Ausleihe bei fünf offenen nachtragen (gewollt)',
    leiheF(6, 1, '2026-01-01', '2026-01-29', `'2026-01-20'`), 'angenommen', fuenfOffen);
  await versuch('R3', 'Verlängerung nach Beginn (gewollt)', `UPDATE ausleihe SET faellig = '2026-12-14'`,
    'angenommen', leihe(1, 1));
  for (const [r, t, c] of probe) console.log(`   ${r.padEnd(5)} ${t.padEnd(58)} ${c}`);
  ok('E51', `Referenzschema ohne Erweiterung angelegt; ${probe.length} Versuche, jede Regel R1 bis R5 und S1 bis S5 `
    + 'abgewiesen, die gewollten Fälle angenommen');
}

// ---- S5 im Schema: belegt, leerer Zeitraum, Reihenfolge der Codes (E52) ------
{
  db = await neu(false); await db.exec(schema + bestand);
  await db.exec(leihe(1, 1, '2026-11-05', '2026-12-03', `'2026-11-05'`));
  assert.equal(await wert(db, 'SELECT belegt::text FROM ausleihe'), '[2026-11-05,2026-11-06)');
  await scheitert(db, leihe(1, 2, '2026-11-05', '2026-12-03', `'2026-11-05'`), '23P01');
  await db.exec(leihe(1, 2, '2026-11-06', '2026-12-04', `'2026-11-10'`)); // Anschluss
  await db.exec(leihe(1, 1, '2026-11-10', '2026-12-08'));                 // Anschluss, offen
  assert.equal(await wert(db, `SELECT belegt::text FROM ausleihe WHERE rueckgabe IS NULL`), '[2026-11-10,)');
  assert.match(await scheitert(db, leihe(1, 2), '23505'), /eine_offene_ausleihe/);
  // Teilindex nach der Ausschlussregel angelegt: dann meldet diese zuerst
  await db.exec(`DROP INDEX eine_offene_ausleihe;
    CREATE UNIQUE INDEX eine_offene_ausleihe ON ausleihe (exemplar_id) WHERE rueckgabe IS NULL`);
  assert.match(await scheitert(db, leihe(1, 2), '23P01'), /ausleihe_ohne_ueberschneidung/);
  assert.equal(await wert(db, `SELECT count(*)::int FROM pg_extension WHERE extname = 'btree_gist'`), 0);
  // Rückgabe vor dem Beginn: mit <= scheitert die Bedingung (23514), mit = schon die Berechnung (22000)
  const rueckVorBeginn = leihe(2, 1, '2026-11-02', '2026-11-30', `'2026-11-01'`);
  await scheitert(db, rueckVorBeginn, '23514');
  const mitGleich = listing('belegt').replace('rueckgabe <= von', 'rueckgabe = von');
  assert.notEqual(mitGleich, listing('belegt'));
  const d2 = await grundBuecherei(); await d2.exec(mitGleich);
  await scheitert(d2, rueckVorBeginn, '22000');
  await d2.close();
  ok('E52', 'Ausleihe am selben Tag belegt [von, von+1); zweite am selben Tag 23P01, Anschluss erlaubt; Rückgabe vor Beginn 23514 (mit = statt <= 22000); '
    + 'zweite offene: Teilindex zuerst 23505, sonst 23P01; ohne btree_gist');
}

// ---- Wertebereichsgrenzen der Ausschlussregel (E57) ----------------------------
{
  const gross = 2147483647;
  const exGross = `INSERT INTO exemplar (exemplar_id, werk_id, signatur) OVERRIDING SYSTEM VALUE
    VALUES (${gross}, 1, 'G-X')`;
  db = await neu(false); await db.exec(schema + bestand + exGross);
  assert.match(listing('belegt'), /int8range\(exemplar_id, exemplar_id, '\[\]'\)/);
  await db.exec(leihe(gross, 1, '2026-11-05', '2026-12-03', `'2026-11-05'`));
  await scheitert(db, leihe(gross, 2, '2026-11-05', '2026-12-03'), '23P01');
  await db.exec(leihe(gross, 2, '2026-11-06', '2026-12-04'));
  assert.equal(await wert(db, `SELECT count(*)::int FROM ausleihe WHERE exemplar_id = ${gross}`), 2);
  // dieselbe Regel mit int4range: die größte Nummer lässt sich nicht ausleihen
  const d4 = await grundBuecherei();
  await d4.exec(exGross + ';\n' + listing('belegt').replace('int8range(', 'int4range('));
  const meldung = await scheitert(d4, leihe(gross, 1, '2026-11-05', '2026-12-03'), '22003');
  assert.match(meldung, /integer out of range/);
  await d4.close();
  // belegt am letzten darstellbaren Tag: Fehler 22008 statt eines falschen Werts
  // (nur Teil 1 und das Listing, denn R3 verlangte eine Frist hinter dem letzten Tag)
  const letzter = '5874897-12-31';
  const d5 = await grundBuecherei(); await d5.exec(listing('belegt'));
  await d5.exec(leihe(1, 1, '5874897-12-30', letzter, `'5874897-12-30'`));
  await scheitert(d5, leihe(2, 1, letzter, letzter, `'${letzter}'`), '22008');
  await d5.close();
  await db.close();
  ok('E57', 'Bereichsgrenzen: größte int-Nummer mit int8range ausleihbar und geschützt, mit int4range 22003; '
    + 'belegt am letzten darstellbaren Tag 22008');
}

// ---- Präsenz umstellen mit ON UPDATE CASCADE (E53) ---------------------------
{
  const kaskade = praesenz
    .replace('CHECK (NOT praesenz)', 'CHECK (NOT praesenz OR rueckgabe IS NOT NULL)')
    .replace('REFERENCES exemplar (exemplar_id, praesenz)', 'REFERENCES exemplar (exemplar_id, praesenz) ON UPDATE CASCADE');
  assert.equal((kaskade.match(/CASCADE|rueckgabe IS NOT NULL/g) || []).length, 2);
  db = await grundBuecherei(); await db.exec(kaskade);
  await db.exec(leihe(1, 1, '2026-10-01', '2026-10-29', `'2026-10-10'`));
  await db.exec('UPDATE exemplar SET praesenz = true WHERE exemplar_id = 1');
  assert.equal(await wert(db, 'SELECT praesenz FROM ausleihe WHERE exemplar_id = 1'), true);
  await scheitert(db, leihe(1, 1), '23503');
  await db.exec(`INSERT INTO ausleihe (exemplar_id, mitglied_id, von, faellig, rueckgabe, praesenz)
    VALUES (1, 2, '2026-10-12', '2026-11-09', '2026-10-14', true)`); // der Preis
  await db.exec(leihe(2, 1));
  await scheitert(db, 'UPDATE exemplar SET praesenz = true WHERE exemplar_id = 2', '23514');
  ok('E53', 'ON UPDATE CASCADE: Exemplar mit erledigter Ausleihe wird Präsenzexemplar, mit offener nicht (23514); '
    + 'eine erledigte Präsenzausleihe lässt sich nachtragen');
}

// ---- R3 nur ab einem Stichtag (E54) ------------------------------------------
{
  const abStichtag = fristListing.replace('IF NEW.faellig <> NEW.von + 28 THEN',
    `IF NEW.von >= DATE '2027-01-01' AND NEW.faellig <> NEW.von + 28 THEN`);
  assert.notEqual(abStichtag, fristListing);
  db = await grundBuecherei(); await db.exec(abStichtag);
  await db.exec(leihe(1, 1, '2025-03-01', '2025-03-22', `'2025-03-20'`)); // alte Karteikarte, 21 Tage
  await scheitert(db, leihe(2, 1, '2027-01-04', '2027-01-25'), '23514');
  await db.exec(leihe(2, 1, '2027-01-04', '2027-02-01'));
  ok('E54', 'R3 ab Stichtag: Import mit alter Frist angenommen, neue Ausleihe mit 21 Tagen abgewiesen');
}

// ---- SQLite mit zwei Verbindungen auf einer Datei ---------------------------
{
  const datei = path.join(os.tmpdir(), `buch-k07-${process.pid}.db`);
  const a = new DatabaseSync(datei); const b = new DatabaseSync(datei);
  const belegt = (f) => f.errcode === 5; // SQLITE_BUSY
  const anzahl = () => b.prepare('SELECT count(*) AS n FROM t').get().n;
  try {
    a.exec('CREATE TABLE t (n int)');
    a.exec('BEGIN IMMEDIATE'); a.exec('INSERT INTO t VALUES (1)');
    assert.throws(() => b.exec('BEGIN IMMEDIATE'), belegt);
    b.exec('BEGIN');
    assert.equal(anzahl(), 0);
    assert.throws(() => b.exec('INSERT INTO t VALUES (2)'), belegt);
    b.exec('ROLLBACK'); a.exec('COMMIT');
    assert.equal(anzahl(), 1);
    // mit Wartezeit: eine lesende Transaktion, die schreiben will, wird sofort abgewiesen
    b.exec('PRAGMA busy_timeout = 2000');
    b.exec('BEGIN'); assert.equal(anzahl(), 1);
    a.exec('BEGIN IMMEDIATE'); a.exec('INSERT INTO t VALUES (3)');
    let start = Date.now();
    assert.throws(() => b.exec('INSERT INTO t VALUES (4)'), belegt);
    assert.ok(Date.now() - start < 1000, 'ohne Warten abgewiesen');
    assert.equal(anzahl(), 1);
    b.exec('ROLLBACK');
    // zum Vergleich: BEGIN IMMEDIATE wartet die Zeit ab
    b.exec('PRAGMA busy_timeout = 400');
    start = Date.now();
    assert.throws(() => b.exec('BEGIN IMMEDIATE'), belegt);
    assert.ok(Date.now() - start >= 300, 'mit Warten');
    a.exec('ROLLBACK');
  } finally {
    a.close(); b.close(); fs.rmSync(datei, { force: true });
  }
  ok('E45', 'SQLite: zweiter Schreiber erhält SQLITE_BUSY, Lesen bleibt möglich; Aufstieg wartet nicht');
}

// ---- Wege am Trigger vorbei (E60) ----------------------------------------------
{
  const offene = 'SELECT count(*)::int FROM ausleihe WHERE mitglied_id = 1 AND rueckgabe IS NULL';
  const d = await grundBuecherei(); await d.exec(mehr); await d.exec(gedruckt);
  for (const ex of [1, 2, 3, 4, 5]) await d.exec(leihe(ex, 1));
  await scheitert(d, leihe(6, 1), '23514');
  // Einstellung für die Replikation: weder der Trigger noch die Fremdschlüsselprüfung läuft
  await d.exec("SET session_replication_role = 'replica'");
  await d.exec(leihe(6, 1));
  await d.exec(leihe(99, 99)); // weder Exemplar 99 noch Mitglied 99 gibt es
  await d.exec("RESET session_replication_role");
  assert.equal(await wert(d, offene), 6);
  assert.equal(await wert(d, 'SELECT count(*)::int FROM ausleihe WHERE exemplar_id = 99'), 1);
  await d.close();
  // DISABLE TRIGGER USER lässt die Fremdschlüssel in Kraft
  const u = await grundBuecherei(); await u.exec(mehr); await u.exec(gedruckt);
  for (const ex of [1, 2, 3, 4, 5]) await u.exec(leihe(ex, 1));
  await u.exec('ALTER TABLE ausleihe DISABLE TRIGGER USER');
  await u.exec(leihe(6, 1));
  await scheitert(u, leihe(99, 1), '23503');
  await u.close();
  ok('E60', 'session_replication_role = replica umgeht Trigger und Fremdschlüssel; '
    + 'DISABLE TRIGGER USER umgeht nur den eigenen Trigger');
}

// ---- Rechte, mit denen der Trigger läuft (E61) --------------------------------
{
  const d = await grundBuecherei(); await d.exec(gedruckt);
  await d.exec(`CREATE ROLE theke;
    GRANT SELECT, INSERT ON ausleihe TO theke;
    GRANT SELECT ON mitglied, exemplar TO theke;
    SET ROLE theke`);
  await scheitert(d, leihe(1, 1), '42501');
  await d.exec('RESET ROLE; GRANT UPDATE (sperrversion) ON mitglied TO theke; SET ROLE theke');
  await d.exec(leihe(1, 1));
  assert.equal(await wert(d, 'SELECT count(*)::int FROM ausleihe'), 1);
  await d.close();
  ok('E61', 'der Trigger läuft mit den Rechten des Aufrufers: ohne UPDATE-Recht auf mitglied.sperrversion 42501');
}

// ---- Ergänzungen aus den SQL-Dateien (E63 bis E65) ----------------------------
const datei = (n) => fs.readFileSync(new URL(n, import.meta.url), 'utf8').replace(/\r/g, '');
const idempotenz = datei('ergaenzung-idempotenz.sql');
const historie = datei('ergaenzung-statushistorie.sql');
const zeitpunkte = datei('ergaenzung-zeitpunkte.sql');
const kennung = '6f1d1c2e-0000-4000-8000-000000000001';
const einmalLeihen = (m, ex, k = kennung) => `SELECT ausleihen_einmal(${m}, '${k}', ${ex}, DATE '2026-11-02')`;
{
  const d = await buecherei(); await d.exec(idempotenz);
  const erst = await wert(d, einmalLeihen(1, 1));
  assert.deepEqual(await wert(d, einmalLeihen(1, 1)), erst); // verlorene Antwort: dieselbe Antwort
  await scheitert(d, einmalLeihen(1, 2), '23505');            // gleiche Kennung, anderer Auftrag
  assert.equal(await wert(d, 'SELECT count(*)::int FROM ausleihe'), 1);
  // gleiche Kennung bei einem anderen Mitglied ist ein eigener Vorgang; er scheitert an R1
  await scheitert(d, einmalLeihen(2, 1), '23505');
  assert.equal(await wert(d, 'SELECT count(*)::int FROM anfrage'), 1); // nichts bleibt vom Gescheiterten
  assert.ok((await wert(d, einmalLeihen(2, 2))).ausleihe_id);          // dieselbe Kennung darf erneut
  assert.equal(await wert(d, 'SELECT count(*)::int FROM ausleihe'), 2);
  await d.close();
}
ok('E63', 'Idempotenz: Wiederholung liefert die erste Antwort, anderer Inhalt wird abgewiesen, '
  + 'ein gescheiterter Vorgang hinterlässt keine Kennung, Mitglieder sind getrennt');
{
  const d = await neu(); await d.exec(historie);
  await d.exec(`INSERT INTO stueck VALUES (1);
    INSERT INTO stueck_status VALUES (1, 'ausleihbar', daterange('2026-01-01', NULL));
    INSERT INTO leihgabe (stueck_id, von, rueckgabe) VALUES (1, '2026-03-01', '2026-03-20')`);
  // Statuswechsel nach der Rückgabe: Zeitraum teilen, die alte Ausleihe bleibt gültig
  await d.exec(`BEGIN;
    UPDATE stueck_status SET gueltig = daterange('2026-01-01', '2026-06-01') WHERE stueck_id = 1;
    INSERT INTO stueck_status VALUES (1, 'praesenz', daterange('2026-06-01', NULL));
    COMMIT`);
  await scheitert(d, "INSERT INTO leihgabe (stueck_id, von) VALUES (1, '2026-07-01')", '23514');
  await scheitert(d, "UPDATE stueck_status SET status = 'praesenz' WHERE status = 'ausleihbar'", '23514');
  await scheitert(d, "DELETE FROM stueck_status WHERE status = 'ausleihbar'", '23514');
  await scheitert(d, "INSERT INTO stueck_status VALUES (1, 'ausleihbar', daterange('2026-05-01', '2026-07-01'))", '23P01');
  assert.equal(await wert(d, 'SELECT count(*)::int FROM leihgabe'), 1);
  await d.close();
}
ok('E64', 'Statusverlauf: alte Ausleihen bleiben, Wechsel nach Rückgabe möglich, neue Ausleihe im '
  + 'Präsenzzeitraum und nachträgliche Verletzung abgewiesen, Zeiträume überschneiden sich nicht');
{
  const d = await neu(); await d.exec(zeitpunkte);
  const z = (von, bis = null) => `INSERT INTO ausleihe_zeit (exemplar_id, von, rueckgabe)
    VALUES (1, '${von}', ${bis ? `'${bis}'` : 'NULL'})`;
  await d.exec(z('2026-11-02 09:00+01', '2026-11-02 11:00+01'));
  await d.exec(z('2026-11-02 11:00+01', '2026-11-02 12:00+01')); // unmittelbar anschließend
  await scheitert(d, z('2026-11-02 11:30+01', '2026-11-02 13:00+01'), '23P01');
  await scheitert(d, z('2026-11-03 09:00+01', '2026-11-03 09:00+01'), '23514');
  await scheitert(d, z('infinity'), '23514');
  await d.exec(z('2026-11-04 09:00+01'));                        // offen
  await scheitert(d, z('2026-12-01 09:00+01', '2026-12-01 10:00+01'), '23P01');
  // Ende der Sommerzeit am 25.10.2026: 02:30 gibt es zweimal, als Zeitpunkte eine Stunde Abstand
  await d.exec(z('2026-10-25 02:30+02', '2026-10-25 02:30+01'));
  assert.equal(await wert(d, `SELECT extract(epoch FROM timestamptz '2026-10-25 02:30+01'
    - timestamptz '2026-10-25 02:30+02')::int`), 3600);
  assert.equal(await wert(d, `SELECT isempty(tsrange('2026-10-25 02:30', '2026-10-25 02:30'))`), true);
  await d.close();
}
ok('E65', 'tstzrange: Anschluss erlaubt, Überschneidung, leerer und unendlicher Zeitraum abgewiesen, '
  + 'offene Ausleihe belegt; die doppelte Stunde der Zeitumstellung bleibt unterscheidbar');

await db.close();

// ============================================================================
// Teil 2: zwei Sitzungen am Server
// ============================================================================
const bin = process.env.PGBIN || 'C:\\Program Files\\PostgreSQL\\19\\bin';
const exe = (n) => path.join(bin, process.platform === 'win32' ? `${n}.exe` : n);
if (!fs.existsSync(exe('initdb'))) {
  (await import('./umgebung.mjs')).ueberspringe(['E23', 'E24', 'E25', 'E26', 'E27', 'E28', 'E29', 'E30', 'E31', 'E32', 'E33', 'E34', 'E35', 'E36', 'E37', 'E38', 'E43', 'E44', 'E49', 'E50', 'E55', 'E58', 'E59', 'E62', 'E66', 'E67'], 'Teil 2 braucht einen Server; keine Server-Programme gefunden (PGBIN)');
  await new Promise((r) => setTimeout(r, 200));
  process.exit();
}
const dir = process.env.PG07_DIR || path.join(os.tmpdir(), 'buch-pg07');
const daten = path.join(dir, 'daten');
const port = process.env.PG07_PORT || '54307';
const kennwort = randomBytes(18).toString('hex'); // nur für diesen Wegwerf-Cluster
fs.mkdirSync(dir, { recursive: true });
fs.rmSync(daten, { recursive: true, force: true });
const kw = path.join(dir, 'kennwort');
fs.writeFileSync(kw, kennwort);
const umgebung = { ...process.env, PGPASSWORD: kennwort, PGCLIENTENCODING: 'UTF8' };
const lauf = (programm, args, still = false) => {
  const r = spawnSync(exe(programm), args,
    { env: umgebung, stdio: still ? 'ignore' : 'pipe', encoding: 'utf8' });
  assert.equal(r.status, 0, `${programm}: ${r.stderr}`);
  return r.stdout;
};
lauf('initdb', ['-D', daten, '-U', 'pruef', '-E', 'UTF8', '--locale=C',
  '--auth=scram-sha-256', `--pwfile=${kw}`]);
fs.rmSync(kw);
const verbindung = ['-h', '127.0.0.1', '-p', port, '-U', 'pruef', '-d', 'postgres', '-X', '-q', '-A', '-t'];

class Sitzung {
  constructor() {
    this.p = spawn(exe('psql'), [...verbindung, '-v', 'VERBOSITY=verbose'], { env: umgebung });
    this.puffer = ''; this.nr = 0;
    for (const strom of [this.p.stdout, this.p.stderr]) {
      strom.setEncoding('utf8');
      strom.on('data', (d) => { this.puffer += d; });
    }
  }
  // schickt eine Anweisung; wartet nicht auf das Ergebnis
  sende(sql) {
    const marke = `--ende${++this.nr}--`;
    this.puffer = '';
    // die Marke geht über stderr-unabhängiges stdout, Fehler kommen vorher auf stderr
    this.p.stdin.write(`${sql};\n\\echo ${marke}\n`);
    return async (frist = 10000) => {
      const start = Date.now();
      while (!this.puffer.includes(marke)) {
        if (Date.now() - start > frist) throw new Error(`keine Antwort: ${sql}`);
        await pause(20);
      }
      await pause(60);
      const text = this.puffer.replace(marke, '').trim();
      const f = text.match(/ERROR:\s+([0-9A-Z]{5}):/);
      return { code: f ? f[1] : null, text };
    };
  }
  async tu(sql) { const r = await this.sende(sql)(); assert.equal(r.code, null, `${sql}\n${r.text}`); return r.text; }
  async fehler(sql) { return (await this.sende(sql)()).code; }
  ende() { this.p.stdin.end(); }
}
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  lauf('pg_ctl', ['-D', daten, '-l', path.join(dir, 'server.log'), '-w',
    '-o', `-p ${port} -c listen_addresses=127.0.0.1 -c lc_messages=C`, 'start'], true);
  const a = new Sitzung(); const b = new Sitzung(); const w = new Sitzung();
  console.log(`Teil 2: Server ${await w.tu('SHOW server_version')}, zwei Sitzungen`);
  const wartetAufSperre = async () => {
    for (let i = 0; i < 100; i++) {
      const n = await w.tu(`SELECT count(*) FROM pg_stat_activity
        WHERE wait_event_type = 'Lock' AND datname = current_database()`);
      if (Number(n) > 0) return true;
      await pause(50);
    }
    return false;
  };
  const beide = async (sql) => { await a.tu(sql); await b.tu(sql); };
  // ganzes Schema; mit nurGrund nur Teil 1, mit mitIndex = false zusätzlich ohne Teilindex
  const frisch = async (mitIndex = true, nurGrund = !mitIndex) => {
    await w.tu('DROP SCHEMA public CASCADE; CREATE SCHEMA public; CREATE EXTENSION btree_gist');
    await w.tu((nurGrund ? grund : schema).replace(/--.*$/gm, '').trim().replace(/;\s*$/, ''));
    await w.tu(bestand.trim().replace(/;$/, ''));
    if (!mitIndex) await w.tu('DROP INDEX eine_offene_ausleihe');
  };
  const frei = 'SELECT count(*) FROM ausleihe WHERE exemplar_id = 1 AND rueckgabe IS NULL';
  const offen = async () => Number(await w.tu('SELECT count(*) FROM ausleihe WHERE rueckgabe IS NULL'));

  // E23: erst prüfen, dann schreiben
  await frisch(false);
  await beide('BEGIN');
  assert.equal(await a.tu(frei), '0'); assert.equal(await b.tu(frei), '0');
  await a.tu(leihe(1, 1)); await b.tu(leihe(1, 2));
  await beide('COMMIT');
  assert.equal(await offen(), 2);
  ok('E23', 'ohne Regel: beide Sitzungen sehen "frei", beide tragen ein, 2 offene Ausleihen');

  // E24: partieller eindeutiger Index
  await frisch();
  await beide('BEGIN');
  assert.equal(await a.tu(frei), '0'); assert.equal(await b.tu(frei), '0');
  await a.tu(leihe(1, 1));
  let antwort = b.sende(leihe(1, 2));
  assert.ok(await wartetAufSperre());
  await a.tu('COMMIT');
  assert.equal((await antwort()).code, '23505');
  await b.tu('ROLLBACK');
  assert.equal(await offen(), 1);
  ok('E24', 'mit Index: die zweite Einfügung wartet und scheitert nach dem COMMIT mit 23505');

  // E25: Zeile des Exemplars sperren
  await frisch(false);
  await beide('BEGIN');
  const sperre = 'SELECT signatur FROM exemplar WHERE exemplar_id = 1 FOR UPDATE';
  await a.tu(sperre);
  antwort = b.sende(sperre);
  assert.ok(await wartetAufSperre());
  assert.equal(await a.tu(frei), '0');
  await a.tu(leihe(1, 1)); await a.tu('COMMIT');
  assert.equal((await antwort()).code, null);
  assert.equal(await b.tu(frei), '1');
  await b.tu('COMMIT');
  ok('E25', 'FOR UPDATE: die zweite Sitzung wartet und sieht danach die neue Ausleihe');

  // E58: eine Sitzung sperrt und prüft, die andere trägt ohne Sperre und ohne Prüfung ein
  await frisch(false);
  await beide('BEGIN');
  await a.tu(sperre);
  assert.equal(await a.tu(frei), '0');
  antwort = b.sende(leihe(1, 2));
  assert.ok(await wartetAufSperre()); // die Fremdschlüsselprüfung sperrt die Exemplarzeile
  await a.tu(leihe(1, 1)); await a.tu('COMMIT');
  assert.equal((await antwort()).code, null);
  await b.tu('COMMIT');
  assert.equal(await offen(), 2);
  ok('E58', 'FOR UPDATE hält auch die Einfügung ohne Sperre auf (Fremdschlüssel), '
    + 'sie gelingt danach: 2 offene Ausleihen');

  // E26: Fremdschlüssel unter Gleichzeitigkeit
  await frisch();
  await beide('BEGIN');
  await a.tu(leihe(1, 2));
  antwort = b.sende('DELETE FROM mitglied WHERE mitglied_id = 2');
  assert.ok(await wartetAufSperre());
  await a.tu('COMMIT');
  assert.equal((await antwort()).code, '23503');
  await b.tu('ROLLBACK');
  ok('E26', 'Löschen des Mitglieds wartet auf die neue Ausleihe und scheitert dann (23503)');

  // E27: Ausschlussregel unter Gleichzeitigkeit
  await frisch();
  await w.tu(ausschluss);
  await beide('BEGIN');
  await a.tu(bel(1, '[2026-11-01,2026-11-10)'));
  antwort = b.sende(bel(1, '[2026-11-05,2026-11-15)'));
  assert.ok(await wartetAufSperre());
  await a.tu('COMMIT');
  assert.equal((await antwort()).code, '23P01');
  await b.tu('ROLLBACK');
  ok('E27', 'Ausschlussregel: zweite Sitzung wartet, dann 23P01');

  // E28: verlorene Änderung und Momentaufnahme
  const vorbereiten = async () => {
    await frisch();
    await w.tu(leihe(1, 1));
    await w.tu('ALTER TABLE ausleihe ADD COLUMN anzahl int NOT NULL DEFAULT 0, ADD COLUMN version int NOT NULL DEFAULT 1');
  };
  const lies = 'SELECT anzahl FROM ausleihe WHERE ausleihe_id = 1';
  await vorbereiten();
  await beide('BEGIN');
  assert.equal(await a.tu(lies), '0'); assert.equal(await b.tu(lies), '0');
  await a.tu('UPDATE ausleihe SET anzahl = 1 WHERE ausleihe_id = 1');
  antwort = b.sende('UPDATE ausleihe SET anzahl = 1 WHERE ausleihe_id = 1');
  assert.ok(await wartetAufSperre());
  await a.tu('COMMIT'); assert.equal((await antwort()).code, null); await b.tu('COMMIT');
  assert.equal(await w.tu(lies), '1');
  ok('E28', 'READ COMMITTED: zweimal verlängert, gezählt wird 1 (verlorene Änderung)');

  // E29: Momentaufnahme je Anweisung oder je Transaktion
  await vorbereiten();
  await a.tu('BEGIN'); await b.tu('BEGIN');
  assert.equal(await a.tu(lies), '0');
  await b.tu('UPDATE ausleihe SET anzahl = 5 WHERE ausleihe_id = 1'); await b.tu('COMMIT');
  assert.equal(await a.tu(lies), '5'); await a.tu('COMMIT');
  await a.tu('BEGIN ISOLATION LEVEL REPEATABLE READ');
  assert.equal(await a.tu(lies), '5');
  await b.tu('UPDATE ausleihe SET anzahl = 7 WHERE ausleihe_id = 1');
  assert.equal(await a.tu(lies), '5');
  assert.equal(await a.fehler('UPDATE ausleihe SET anzahl = 6 WHERE ausleihe_id = 1'), '40001');
  await a.tu('ROLLBACK');
  ok('E29', 'READ COMMITTED sieht den neuen Stand, REPEATABLE READ nicht; Ändern scheitert mit 40001');

  // E30: Versionsspalte
  await vorbereiten();
  await beide('BEGIN');
  const mitVersion = `WITH t AS (UPDATE ausleihe SET anzahl = anzahl + 1, version = version + 1
    WHERE ausleihe_id = 1 AND version = 1 RETURNING 1) SELECT count(*) FROM t`;
  assert.equal(await a.tu(mitVersion), '1');
  antwort = b.sende(mitVersion);
  assert.ok(await wartetAufSperre());
  await a.tu('COMMIT');
  assert.equal((await antwort()).text, '0');
  await b.tu('COMMIT');
  ok('E30', 'Versionsspalte: die wartende Änderung prüft die Bedingung neu und trifft 0 Zeilen');

  // E31 bis E34: Mengenregel im Trigger
  const zwei = async (funktion, stufe, wartet = funktion !== trigger) => {
    await frisch(true, true);
    await w.tu(mehr);
    await w.tu(funktion.trim().replace(/;$/, ''));
    for (const ex of [1, 2, 3, 4]) await w.tu(leihe(ex, 1)); // vier offene, Grenze 5
    await a.tu(`BEGIN ISOLATION LEVEL ${stufe}`); await b.tu(`BEGIN ISOLATION LEVEL ${stufe}`);
    // beide haben ihre Momentaufnahme, bevor eine schreibt
    await a.tu('SELECT 1 FROM werk LIMIT 1'); await b.tu('SELECT 1 FROM werk LIMIT 1');
    await a.tu(leihe(5, 1));
    const zweite = b.sende(leihe(6, 1));
    // mit Sperre muss B warten; ohne Sperre läuft B durch, solange A noch offen ist
    const gewartet = wartet ? await wartetAufSperre() : false;
    let r = wartet ? null : await zweite();
    await a.tu('COMMIT');
    r ??= await zweite();
    const ende = r.code ? null : (await b.sende('COMMIT')()).code;
    if (r.code) await b.tu('ROLLBACK');
    return { code: r.code || ende, gewartet, offen: await offen() };
  };
  let r = await zwei(trigger, 'READ COMMITTED');
  assert.deepEqual([r.code, r.offen], [null, 6]);
  ok('E31', 'Trigger ohne Sperre: beide Sitzungen bestehen die Prüfung, 6 statt höchstens 5');
  r = await zwei(gedruckt, 'READ COMMITTED');
  assert.deepEqual([r.code, r.gewartet, r.offen], ['23514', true, 5]);
  r = await zwei(nurSperre, 'READ COMMITTED');
  assert.deepEqual([r.code, r.gewartet, r.offen], ['23514', true, 5]);
  ok('E32', 'READ COMMITTED: mit Änderung wie mit bloßer Sperre der Mitgliedszeile wartet die zweite und wird abgelehnt (23514)');
  r = await zwei(nurSperre, 'REPEATABLE READ');
  assert.deepEqual([r.code, r.gewartet, r.offen], [null, true, 6]);
  ok('E33', 'bloße Sperre (FOR NO KEY UPDATE) unter REPEATABLE READ: wartet, zählt den alten Stand, 6 offene');
  r = await zwei(gedruckt, 'REPEATABLE READ');
  assert.deepEqual([r.code, r.gewartet, r.offen], ['40001', true, 5]);
  ok('E49', 'gedruckter Trigger ändert die Mitgliedszeile: unter REPEATABLE READ bricht die zweite mit 40001 ab');
  r = await zwei(gedruckt, 'SERIALIZABLE');
  assert.deepEqual([r.code, r.gewartet, r.offen], ['40001', true, 5]);
  ok('E50', 'gedruckter Trigger unter SERIALIZABLE: die zweite wartet und bricht mit 40001 ab, 5 offene');
  r = await zwei(trigger, 'SERIALIZABLE');
  assert.deepEqual([r.code, r.offen], ['40001', 5]);
  ok('E34', 'SERIALIZABLE ohne Sperre: eine Sitzung bricht mit 40001 ab, 5 offene');

  // E35: Wiederholen
  const r2 = await b.fehler(leihe(6, 1));
  assert.equal(r2, '23514'); assert.equal(await offen(), 5);
  ok('E35', 'die wiederholte Transaktion sieht den neuen Stand und wird fachlich abgelehnt (23514)');

  // E36: Verklemmung
  await frisch();
  await beide('BEGIN');
  const sp = (n) => `UPDATE exemplar SET signatur = signatur WHERE exemplar_id = ${n}`;
  await a.tu(sp(1)); await b.tu(sp(2));
  const wa = a.sende(sp(2));
  assert.ok(await wartetAufSperre());
  const wb = b.sende(sp(1));
  const [ra, rb] = await Promise.all([wa(), wb()]);
  assert.deepEqual([ra.code, rb.code].filter(Boolean), ['40P01']);
  await beide('ROLLBACK');
  ok('E36', 'gekreuzte Reihenfolge: genau eine Sitzung bricht mit 40P01 ab');

  // E37: gleiche Reihenfolge
  await beide('BEGIN');
  await a.tu(sp(1));
  const gleich = b.sende(sp(1));
  assert.ok(await wartetAufSperre());
  await a.tu(sp(2)); await a.tu('COMMIT');
  assert.equal((await gleich()).code, null);
  await b.tu(sp(2)); await b.tu('COMMIT');
  ok('E37', 'gleiche Reihenfolge: die zweite Sitzung wartet nur, kein Abbruch');

  // E38: dieselbe Anfrage gleichzeitig
  await w.tu('CREATE TABLE anfrage (anfrage_id uuid PRIMARY KEY, inhalt text NOT NULL, ausleihe_id int)');
  const anfrage = `WITH t AS (INSERT INTO anfrage (anfrage_id, inhalt) VALUES ('${id}', 'x')
    ON CONFLICT (anfrage_id) DO NOTHING RETURNING 1) SELECT count(*) FROM t`;
  await beide('BEGIN');
  assert.equal(await a.tu(anfrage), '1');
  const doppelt = b.sende(anfrage);
  assert.ok(await wartetAufSperre());
  await a.tu('UPDATE anfrage SET ausleihe_id = 7');
  await a.tu('COMMIT');
  assert.equal((await doppelt()).text, '0');
  assert.equal(await b.tu('SELECT ausleihe_id FROM anfrage'), '7');
  await b.tu('COMMIT');
  ok('E38', 'gleichzeitig doppelte Anfrage: die zweite wartet und fügt nichts ein und liest die gespeicherte Nummer');

  // E59: dieselbe Anfrage gleichzeitig unter höheren Stufen
  for (const stufe of ['REPEATABLE READ', 'SERIALIZABLE']) {
    await w.tu('DELETE FROM anfrage');
    await a.tu(`BEGIN ISOLATION LEVEL ${stufe}`); await b.tu(`BEGIN ISOLATION LEVEL ${stufe}`);
    await b.tu('SELECT count(*) FROM anfrage'); // Momentaufnahme vor der fremden Einfügung
    assert.equal(await a.tu(anfrage), '1');
    const zweite = b.sende(anfrage);
    assert.ok(await wartetAufSperre());
    await a.tu('COMMIT');
    assert.equal((await zweite()).code, '40001', stufe);
    await b.tu('ROLLBACK');
    assert.equal(await w.tu('SELECT count(*) FROM anfrage'), '1');
  }
  ok('E59', 'ON CONFLICT DO NOTHING unter REPEATABLE READ und SERIALIZABLE: die zweite bricht mit 40001 ab');

  // E43: Wartegrenze
  await frisch();
  const zeile = 'SELECT signatur FROM exemplar WHERE exemplar_id = 1 FOR UPDATE';
  await a.tu('BEGIN'); await a.tu(zeile);
  await b.tu("SET lock_timeout = '200ms'"); await b.tu('BEGIN');
  assert.equal(await b.fehler(zeile), '55P03');
  assert.equal(await b.fehler('SELECT 1'), '25P02');
  await b.tu('ROLLBACK'); await b.tu('RESET lock_timeout'); await b.tu('BEGIN');
  assert.equal(await b.fehler(`${zeile} NOWAIT`), '55P03');
  await b.tu('ROLLBACK'); await a.tu('COMMIT');
  ok('E43', 'lock_timeout und NOWAIT melden 55P03; danach ist die Transaktion abgebrochen');

  // E44: ganze Transaktion begrenzt oft wiederholen
  const wiederholen = new Function(`return (${listing('wiederholen')})`)();
  const muss = async (sql) => {
    const antw = await b.sende(sql)();
    if (antw.code) {
      await b.tu('ROLLBACK');
      throw Object.assign(new Error(antw.text), { code: antw.code });
    }
    return antw.text;
  };
  await vorbereiten();
  let versuche = 0;
  await wiederholen(async () => {
    versuche++;
    await muss('BEGIN ISOLATION LEVEL REPEATABLE READ');
    const n = Number(await muss(lies));
    if (versuche === 1) await a.tu('UPDATE ausleihe SET anzahl = anzahl + 1 WHERE ausleihe_id = 1');
    await muss(`UPDATE ausleihe SET anzahl = ${n + 1} WHERE ausleihe_id = 1`);
    await muss('COMMIT');
  });
  assert.equal(versuche, 2);
  assert.equal(await w.tu(lies), '2');
  for (const [code, erwartet] of [['40001', 3], ['40P01', 3], ['23505', 1]]) {
    let n = 0;
    await assert.rejects(wiederholen(async () => { n++; throw Object.assign(new Error(code), { code }); }),
      (f) => f.code === code);
    assert.equal(n, erwartet, code);
  }
  ok('E44', 'Wiederholschleife: zweiter Versuch zählt auf 2; Abbruch nach 3; 23505 wird nicht wiederholt');

  // E55: Wettläufe am ganzen Referenzschema, je Isolationsstufe
  {
    const vorrat = `${mehr}; INSERT INTO exemplar (werk_id, signatur, praesenz) VALUES (2, 'M-P', true)`;
    const zahl = async (sql) => Number(await w.tu(sql));
    // A schreibt und hält die Transaktion offen, B schreibt das Gegenstück, dann COMMIT A
    const wettlauf = async (stufe, sqlA, sqlB, vorher = []) => {
      await frisch();
      await w.tu(vorrat);
      for (const s of vorher) await w.tu(s);
      await a.tu(`BEGIN ISOLATION LEVEL ${stufe}`); await b.tu(`BEGIN ISOLATION LEVEL ${stufe}`);
      await a.tu('SELECT 1 FROM werk LIMIT 1'); await b.tu('SELECT 1 FROM werk LIMIT 1');
      await a.tu(sqlA);
      const zweite = b.sende(sqlB);
      const gewartet = await wartetAufSperre();
      await a.tu('COMMIT');
      const erg = await zweite();
      let ende = null;
      if (erg.code) await b.tu('ROLLBACK'); else ende = (await b.sende('COMMIT')()).code;
      assert.ok(gewartet, `${sqlB}: B hat nicht gewartet`);
      return erg.code || ende || 'angenommen';
    };
    const praesenzAusleihen = `SELECT count(*) FROM ausleihe JOIN exemplar USING (exemplar_id) WHERE exemplar.praesenz`;
    const tabelle = [];
    for (const stufe of ['READ COMMITTED', 'REPEATABLE READ', 'SERIALIZABLE']) {
      const zeile = [stufe];
      zeile.push(await wettlauf(stufe, leihe(1, 1), leihe(1, 2)));
      assert.equal(await zahl('SELECT count(*) FROM ausleihe WHERE exemplar_id = 1 AND rueckgabe IS NULL'), 1);
      zeile.push(await wettlauf(stufe, leihe(5, 1), leihe(6, 1), [1, 2, 3, 4].map((e) => leihe(e, 1))));
      assert.equal(await zahl('SELECT count(*) FROM ausleihe WHERE mitglied_id = 1 AND rueckgabe IS NULL'), 5);
      zeile.push(await wettlauf(stufe, 'UPDATE exemplar SET praesenz = true WHERE exemplar_id = 1', leihe(1, 1)));
      assert.equal(await zahl(praesenzAusleihen), 0);
      zeile.push(await wettlauf(stufe, leihe(1, 1), 'UPDATE exemplar SET praesenz = true WHERE exemplar_id = 1'));
      assert.equal(await zahl(praesenzAusleihen), 0);
      zeile.push(await wettlauf(stufe, leihe(1, 1, '2026-10-01', '2026-10-29', `'2026-10-20'`),
        leihe(1, 2, '2026-10-05', '2026-11-02', `'2026-10-12'`)));
      assert.equal(await zahl('SELECT count(*) FROM ausleihe'), 1);
      zeile.push(await wettlauf(stufe, leihe(1, 1), 'DELETE FROM mitglied WHERE mitglied_id = 1'));
      assert.equal(await zahl('SELECT count(*) FROM mitglied WHERE mitglied_id = 1'), 1);
      tabelle.push(zeile);
    }
    console.log('   Stufe            R1     R2     R4     R4b    S5     S4');
    for (const z of tabelle) console.log(`   ${z[0].padEnd(16)} ${z.slice(1).map((c) => c.padEnd(6)).join(' ')}`);
    // erwartet je Zelle; unter SERIALIZABLE darf R1 statt 23505 auch 40001 melden, weil der
    // Trigger für R2 vorher in ausleihe gelesen hat (beide Codes: abgewiesen, nichts verletzt)
    const soll = [
      ['23505', '23514', '23503', '23503', '23P01', '23503'],
      ['23505', '40001', '40001', '23503', '23P01', '40001'],
      ['23505|40001', '40001', '40001', '23503', '23P01', '40001'],
    ];
    tabelle.forEach((z, i) => z.slice(1).forEach((c, j) =>
      assert.ok(soll[i][j].split('|').includes(c), `${z[0]} Spalte ${j + 1}: ${c}`)));
    ok('E55', 'Referenzschema mit zwei Sitzungen: in jedem Wettlauf wartet die zweite und wird abgewiesen; '
      + 'kein Endzustand verletzt R1, R2, R4, S4 oder S5');
  }

  // E62: was beim Mehrversionenverfahren wartet und was nicht
  await frisch();
  const liesSig = 'SELECT signatur FROM exemplar WHERE exemplar_id = 1';
  await a.tu('BEGIN');
  await a.tu("UPDATE exemplar SET signatur = 'G-9' WHERE exemplar_id = 1");
  assert.equal(await b.tu(liesSig), 'G-1');                 // gewöhnliches Lesen wartet nicht
  let wartend = b.sende(`${liesSig} FOR UPDATE`);
  assert.ok(await wartetAufSperre());                    // sperrendes Lesen wartet
  await a.tu('COMMIT');
  assert.equal((await wartend()).text, 'G-9');
  await a.tu('BEGIN');
  await a.tu('ALTER TABLE exemplar ADD COLUMN notiz text');
  wartend = b.sende(liesSig);
  assert.ok(await wartetAufSperre());                    // Schemaänderung sperrt auch Lesende aus
  await a.tu('ROLLBACK');
  assert.equal((await wartend()).text, 'G-9');
  ok('E62', 'gewöhnliches SELECT wartet nicht auf eine Änderung; SELECT FOR UPDATE und, bei ALTER TABLE, auch SELECT warten');

  // E66: dieselbe Kennung gleichzeitig als ganzer Vorgang
  await frisch();
  await w.tu(idempotenz.replace(/--.*$/gm, '').trim().replace(/;\s*$/, ''));
  await a.tu('BEGIN');
  const ersteAntwort = await a.tu(einmalLeihen(1, 1));
  wartend = b.sende(einmalLeihen(1, 1));
  assert.ok(await wartetAufSperre());
  await a.tu('COMMIT');
  assert.equal((await wartend()).text, ersteAntwort);
  assert.equal(await w.tu('SELECT count(*) FROM ausleihe'), '1');
  ok('E66', 'zwei gleichzeitige Aufrufe mit derselben Kennung: ein Vorgang, dieselbe Antwort');

  // E67: Statuswechsel und neue Ausleihe gleichzeitig
  await w.tu('DROP SCHEMA public CASCADE; CREATE SCHEMA public');
  await w.tu(historie.replace(/--.*$/gm, '').trim().replace(/;\s*$/, ''));
  await w.tu(`INSERT INTO stueck VALUES (1);
    INSERT INTO stueck_status VALUES (1, 'ausleihbar', daterange('2026-01-01', NULL))`);
  await beide('BEGIN');
  await a.tu("INSERT INTO leihgabe (stueck_id, von) VALUES (1, '2026-11-10')");
  await a.tu('SET CONSTRAINTS ALL IMMEDIATE');
  await b.tu("UPDATE stueck_status SET status = 'praesenz' WHERE stueck_id = 1");
  wartend = b.sende('COMMIT');
  assert.ok(await wartetAufSperre());
  await a.tu('COMMIT');
  assert.equal((await wartend()).code, '23514');
  assert.equal(await w.tu('SELECT status FROM stueck_status'), 'ausleihbar');
  ok('E67', 'der gleichzeitige Statuswechsel wartet auf die Ausleihe und wird dann abgewiesen');

  a.ende(); b.ende(); w.ende();
} finally {
  spawnSync(exe('pg_ctl'), ['-D', daten, '-m', 'fast', '-w', 'stop'], { env: umgebung, stdio: 'ignore' });
  console.log('Wegwerf-Cluster gestoppt.');
}
