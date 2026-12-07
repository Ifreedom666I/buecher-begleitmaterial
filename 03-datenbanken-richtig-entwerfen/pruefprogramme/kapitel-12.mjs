// Prüfprogramm zu Kapitel 12. Aufruf im Ordner manuskript:
//   node pruefprogramme/kapitel-12.mjs
// PostgreSQL 19 (PGlite), SQLite (node:sqlite). Prüfung M3 braucht zwei Sitzungen und läuft
// mit einem eigenen Wegwerf-Cluster eines lokal installierten PostgreSQL (geprüft mit 19.0 nativ),
// nur 127.0.0.1. Dort läuft auch M16 (UNLOGGED-Tabelle nach hartem Abbruch).
//   PGBIN   Ordner mit initdb, pg_ctl, psql     PGDATEN   neuer Ordner für den Cluster
//   PG_PORT Port des Wegwerf-Clusters (Vorgabe 54312)
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const { PGlite } = await (await import('./umgebung.mjs')).ladePGlite();
const { pg_trgm } = await (await import('./umgebung.mjs')).ladeErweiterung('pg_trgm');
const pg = await PGlite.create({ extensions: { pg_trgm } });

const ausgabe = [];
const sag = (t) => { console.log(t); ausgabe.push(t); };
const ok = (nr, text) => sag(`${nr} bestanden: ${text}`);
const zeilen = async (sql, p) => (await pg.query(sql, p)).rows;
const spalte = async (sql, p) => (await zeilen(sql, p)).map((z) => Object.values(z)[0]);

const pgv = (await spalte('SELECT version()'))[0].split(' ').slice(0, 2).join(' ');
const speicher = new DatabaseSync(':memory:');
const lv = speicher.prepare('SELECT sqlite_version() AS v').get().v;
sag(`${pgv} (PGlite), SQLite ${lv}, Node ${process.version}`);

const ordner = mkdtempSync(join(tmpdir(), 'k12-'));

// Die gedruckten Listings werden wörtlich aus dem Kapitel gelesen und auf dem gemeinsamen
// Schema (buecherei.sql) ausgeführt.
const kapitel = (await import('./umgebung.mjs')).kapitelText(12).replace(/\r\n/g, '\n');
const listing = (label) => {
  const m = [...kapitel.matchAll(/\\begin\{lstlisting\}\[([^\n]*)\]\n([\s\S]*?)\\end\{lstlisting\}/g)]
    .find((t) => t[1].includes(`label={${label}}`));
  assert.ok(m, `Listing ${label} fehlt`);
  return m[2];
};
const buch = await PGlite.create();
await buch.exec(readFileSync(new URL('buecherei.sql', import.meta.url), 'utf8'));
const titelVon = (ergebnis) => ergebnis.rows.map((z) => z.titel);

// ---- 12.1 Server oder eingebettet ------------------------------------------------------------
const schema = `
  CREATE TABLE mitglied (mitglied_id integer PRIMARY KEY, name text);
  CREATE TABLE ausleihe (ausleihe_id integer PRIMARY KEY,
    mitglied_id integer NOT NULL REFERENCES mitglied);`;
const waise = 'INSERT INTO ausleihe VALUES (1, 99)';
const datei = join(ordner, 'fk.db');
const aus = new DatabaseSync(datei, { enableForeignKeyConstraints: false });
aus.exec(schema);
assert.equal(aus.prepare('PRAGMA foreign_keys').get().foreign_keys, 0);
aus.exec(waise);                                   // wird angenommen
assert.equal(aus.prepare('PRAGMA foreign_key_check').all().length, 1);
aus.exec('PRAGMA foreign_keys = ON');            // Altbestand bleibt ungeprüft
assert.equal(aus.prepare('SELECT count(*) AS n FROM ausleihe').get().n, 1);
assert.equal(aus.prepare('PRAGMA foreign_key_check').all().length, 1);
aus.exec('DELETE FROM ausleihe');
aus.exec('PRAGMA foreign_keys = OFF; BEGIN; PRAGMA foreign_keys = ON');   // in der Transaktion ohne Wirkung
assert.equal(aus.prepare('PRAGMA foreign_keys').get().foreign_keys, 0);
aus.exec('COMMIT; PRAGMA foreign_keys = ON');
assert.throws(() => aus.exec(waise), /FOREIGN KEY/);
aus.close();
const neu = new DatabaseSync(datei, { enableForeignKeyConstraints: false });
assert.equal(neu.prepare('PRAGMA foreign_keys').get().foreign_keys, 0);
neu.close();
const nodeVorgabe = new DatabaseSync(datei);
assert.equal(nodeVorgabe.prepare('PRAGMA foreign_keys').get().foreign_keys, 1);
nodeVorgabe.close();
await pg.exec(schema);
await assert.rejects(pg.exec(waise), /foreign key/);
ok('M1', 'SQLite ohne Einschalten: Waise angenommen und bleibt; je Verbindung, nicht in offener Transaktion; node:sqlite schaltet selbst ein');

const w = join(ordner, 'wal.db');
const a = new DatabaseSync(w);
const b = new DatabaseSync(w);
a.exec('PRAGMA journal_mode = WAL');
a.exec('CREATE TABLE regal (id integer PRIMARY KEY, stand text)');
a.exec("INSERT INTO regal VALUES (1, 'alt'), (2, 'alt')");
a.exec('BEGIN IMMEDIATE');
a.exec("UPDATE regal SET stand = 'neu' WHERE id = 1");
assert.equal(b.prepare('SELECT stand FROM regal WHERE id = 1').get().stand, 'alt');
assert.throws(() => b.exec("UPDATE regal SET stand = 'neu' WHERE id = 2"), /locked/);
a.exec('COMMIT');
b.exec("UPDATE regal SET stand = 'neu' WHERE id = 2");
a.close(); b.close();
ok('M2', 'SQLite (WAL): lesen neben dem Schreiber; zweiter Schreiber erhält "database is locked"');

const bin = process.env.PGBIN ?? 'C:/Program Files/PostgreSQL/19/bin';
if (!existsSync(bin)) {
  (await import('./umgebung.mjs')).ueberspringe(['M3', 'M16'], 'kein lokales PostgreSQL (PGBIN)');
} else {
  const daten = process.env.PGDATEN ?? join(ordner, 'cluster');
  const port = process.env.PG_PORT ?? '54312';
  const lauf = (prog, args) => execFileSync(join(bin, prog), args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  if (!existsSync(join(daten, 'PG_VERSION'))) lauf('initdb', ['-D', daten, '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--locale=C']);
  execFileSync(join(bin, 'pg_ctl'), ['-D', daten, '-o', `-p ${port} -h 127.0.0.1`, '-l', join(daten, 'server.log'), '-w', 'start'], { stdio: 'ignore' });
  try {
    const ziel = ['-X', '-q', '-t', '-A', '-h', '127.0.0.1', '-p', port, '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1'];
    const psql = (sql) => lauf('psql', [...ziel, '-c', sql]).trim();
    sag(`   zweiter Server: PostgreSQL ${psql('SHOW server_version')}`);
    psql("DROP TABLE IF EXISTS regal; CREATE TABLE regal (id int PRIMARY KEY, stand text); INSERT INTO regal VALUES (1,'alt'),(2,'alt')");
    const s1 = spawn(join(bin, 'psql'), ziel, { stdio: ['pipe', 'pipe', 'inherit'] });
    const bereit = new Promise((res) => s1.stdout.on('data', (d) => { if (String(d).includes('gesperrt')) res(); }));
    s1.stdin.write("BEGIN;\nUPDATE regal SET stand = 'neu' WHERE id = 1;\nSELECT 'gesperrt';\n");
    await bereit;
    psql("UPDATE regal SET stand = 'neu' WHERE id = 2");            // andere Zeile: geht
    assert.equal(psql('SELECT stand FROM regal WHERE id = 1'), 'alt'); // lesen: alter Stand
    assert.throws(() => psql("SET lock_timeout = '500ms'; UPDATE regal SET stand = 'x' WHERE id = 1"), /lock timeout/);
    const ende = new Promise((res) => s1.on('close', res));
    s1.stdin.end('COMMIT;\n');
    await ende;
    assert.equal(psql('SELECT stand FROM regal WHERE id = 1'), 'neu');
    ok('M3', 'PostgreSQL: zwei Schreiber an zwei Zeilen zugleich; dieselbe Zeile wartet; Lesen geht weiter');

    psql('DROP TABLE IF EXISTS sitzung; CREATE UNLOGGED TABLE sitzung (sitzung_id int PRIMARY KEY); INSERT INTO sitzung VALUES (1)');
    const pgctl = (...args) => execFileSync(join(bin, 'pg_ctl'), ['-D', daten, '-w', ...args], { stdio: 'ignore' });
    const neustart = (art) => {
      pgctl('-m', art, 'stop');
      pgctl('-o', `-p ${port} -h 127.0.0.1`, '-l', join(daten, 'server.log'), 'start');
    };
    neustart('fast');
    assert.equal(psql('SELECT count(*) FROM sitzung'), '1');          // geordneter Neustart: bleibt
    neustart('immediate');
    assert.equal(psql('SELECT count(*) FROM sitzung'), '0');          // harter Abbruch: geleert
    ok('M16', 'UNLOGGED: nach geordnetem Neustart noch da, nach hartem Abbruch (immediate) leer');
  } finally {
    execFileSync(join(bin, 'pg_ctl'), ['-D', daten, '-m', 'fast', '-w', 'stop'], { stdio: 'ignore' });
  }
}

assert.throws(() => speicher.exec('GRANT SELECT ON sqlite_schema TO theke'), /syntax error/);
assert.throws(() => speicher.exec('REVOKE SELECT ON sqlite_schema FROM theke'), /syntax error/);
await pg.exec('CREATE ROLE theke; SET ROLE theke');
await assert.rejects(pg.query('SELECT * FROM mitglied'), /permission denied/);
await pg.exec('RESET ROLE; GRANT SELECT ON mitglied TO theke; SET ROLE theke');
await pg.query('SELECT * FROM mitglied');
await pg.exec('RESET ROLE');
ok('M4', 'PostgreSQL vergibt Rechte an Rollen; SQLite kennt GRANT und REVOKE nicht');

// ---- 12.2 Dokumente und Schlüssel-Wert ---------------------------------------------------------
await buch.exec(`INSERT INTO werk (titel) VALUES ('Winterreise')`);   // Altbestand vor dem Listing
const [vorher, regelTeil] = listing('lst:k12jsonb').split(/(?=UPDATE werk SET merkmale = ')/);
const e1 = await buch.exec(vorher);
assert.deepEqual(titelVon(e1.at(-1)).sort(), ['Das Meer', 'Der Garten']);
ok('M5', 'Listing jsonb: Tippfehler "sprahce" wird angenommen; die Abfrage übergeht den Datensatz ohne Meldung');

const regel = regelTeil.slice(regelTeil.indexOf('ALTER TABLE werk ADD CONSTRAINT'));
await assert.rejects(buch.exec(regel), /violated/);
await buch.exec(regelTeil);
await assert.rejects(buch.exec(`INSERT INTO werk (titel, merkmale) VALUES ('x', '{}')`), /mit_sprache/);
await assert.rejects(buch.exec(`INSERT INTO werk (titel) VALUES ('x')`), /null value/);   // keine Vorgabe mehr
await buch.exec(`BEGIN; INSERT INTO werk (titel, merkmale) VALUES ('y', '{"sprache": 5}'); ROLLBACK`);
ok('M6', 'Listing jsonb: CHECK erst nach Korrektur und Altbestand; lehnt Fehlendes ab, prüft den Wert nicht');

// M20: Der Operator ? allein trifft auch eine JSON-Zeichenkette und eine Liste.
const nurFrage = (await pg.query(`SELECT '"sprache"'::jsonb ? 'sprache' AS text_, '["sprache"]'::jsonb ? 'sprache' AS liste`)).rows[0];
assert.deepEqual(nurFrage, { text_: true, liste: true });
for (const wert of ['"sprache"', '["sprache"]']) {
  await assert.rejects(buch.query('INSERT INTO werk (titel, merkmale) VALUES ($1, $2::jsonb)', ['x', wert]), /mit_sprache/);
}
ok('M20', '? allein trifft Zeichenkette und Liste; die Regel mit jsonb_typeof weist beide ab');

// M21: || verschmilzt nur die oberste Ebene.
const zusammen = (await spalte(`SELECT ('{"masse": {"breite": 12, "hoehe": 19}, "sprache": "de"}'::jsonb
  || '{"masse": {"breite": 13}}'::jsonb)::text`))[0];
assert.deepEqual(JSON.parse(zusammen), { masse: { breite: 13 }, sprache: 'de' });
ok('M21', '|| ersetzt das gleichnamige Feld samt Inhalt (hoehe ist weg), andere Felder bleiben');

await pg.exec(`
  CREATE TABLE vorgang (dok jsonb);
  INSERT INTO vorgang VALUES
   ('{"titel": "Der Garten", "mitglied": {"nr": 1, "anschrift": "Hauptstr. 3"}}'),
   ('{"titel": "Das Meer",   "mitglied": {"nr": 1, "anschrift": "Hauptstr. 3"}}');
  UPDATE vorgang SET dok = jsonb_set(dok, '{mitglied,anschrift}', '"Neue Gasse 5"')
   WHERE dok->>'titel' = 'Das Meer';`);
assert.equal(Number((await spalte(`SELECT count(DISTINCT dok->'mitglied'->>'anschrift') FROM vorgang
  WHERE dok->'mitglied'->>'nr' = '1'`))[0]), 2);
ok('M7', 'eingebettete Anschrift: nach einer Teiländerung hat ein Mitglied zwei Anschriften');

// Schlüssel-Wert nachgestellt: eine Map, der Wert ist für den Speicher eine bloße Zeichenkette.
const kv = new Map([['sitzung:17', '{"mitglied":1}'], ['sitzung:18', '{"mitglied":2}']]);
assert.equal(kv.get('sitzung:17'), '{"mitglied":1}');
const treffer = [...kv].filter(([, v]) => JSON.parse(v).mitglied === 2).map(([k]) => k);
assert.deepEqual(treffer, ['sitzung:18']);
ok('M8', 'nachgestellt: über den Schlüssel ein Zugriff, über den Inhalt muss das Programm alles lesen');

// ---- 12.3 Volltext und Ähnlichkeit -------------------------------------------------------------
await pg.exec(`
  CREATE EXTENSION pg_trgm;
  CREATE TABLE titel (nr int PRIMARY KEY, titel text);
  INSERT INTO titel VALUES (1, 'Der Garten'), (2, 'Die Gärten am Meer'),
    (3, 'Gärtnern für Anfänger'), (4, 'Das Meer');`);
const like = await spalte("SELECT nr FROM titel WHERE titel LIKE '%Garten%' ORDER BY nr");
assert.deepEqual(like, [1]);
const voll = (wort) => spalte(`SELECT nr FROM titel
  WHERE to_tsvector('german', titel) @@ plainto_tsquery('german', $1) ORDER BY nr`, [wort]);
assert.deepEqual(await voll('Garten'), [1, 2]);
assert.deepEqual(await voll('Meere'), [2, 4]);
const lex = (await spalte(`SELECT to_tsvector('german', 'Die Gärten am Meer')::text`))[0];
sag(`   to_tsvector('german', 'Die Gärten am Meer') = ${lex}`);
await buch.exec(`INSERT INTO werk (titel, merkmale) VALUES
  ('Die Gärten am Meer', '{"sprache": "de"}'), ('Gärtnern für Anfänger', '{"sprache": "de"}')`);
const e2 = await buch.exec(listing('lst:k12suche'));
assert.deepEqual(titelVon(e2[0]).sort(), ['Der Garten', 'Die Gärten am Meer']);
ok('M9', 'LIKE findet nur "Der Garten"; deutsche Volltextsuche auch "Gärten", nicht "Gärtnern"');

const fts = new DatabaseSync(':memory:');
fts.exec(`CREATE VIRTUAL TABLE katalog USING fts5(titel);
  INSERT INTO katalog(rowid, titel) VALUES (1, 'Der Garten'), (2, 'Die Gärten am Meer'),
    (3, 'Gärtnern für Anfänger'), (4, 'Das Meer');`);
const suche = (q) => fts.prepare('SELECT rowid AS nr FROM katalog WHERE katalog MATCH ? ORDER BY rowid')
  .all(q).map((z) => z.nr);
assert.deepEqual(suche('Garten'), [1, 2]);   // ä wird zu a: kein Stemming, nur Diakritika
assert.deepEqual(suche('Meere'), []);
assert.deepEqual(suche('Meer'), [2, 4]);
ok('M10', 'FTS5 (unicode61): "Garten" trifft "Gärten" durch Entfernen der Punkte; "Meere" trifft nichts');

assert.deepEqual(await voll('Gaten'), []);
const nah = await zeilen(`SELECT titel, round(word_similarity('Gaten', titel)::numeric, 2) AS s
  FROM titel ORDER BY s DESC, nr LIMIT 2`);
sag(`   Tippfehler "Gaten": ${nah.map((z) => `${z.titel} ${z.s}`).join('; ')}`);
assert.equal(nah[0].titel, 'Der Garten');
ok('M11', 'Tippfehler: Volltext findet nichts, Trigramm-Ähnlichkeit stellt "Der Garten" voran');

// Von Hand gewählte Vektoren (kein Sprachmodell, kein pgvector): nur die Rechnung.
await pg.exec(`
  CREATE TABLE punkt (titel text, x float8, y float8);
  INSERT INTO punkt VALUES ('Der Garten', 0.9, 0.2), ('Beete anlegen', 0.8, 0.4),
    ('Das Meer', 0.1, 0.9);`);
const rang = await zeilen(`SELECT titel,
    round((1 - (x*0.9 + y*0.3) / (sqrt(x*x + y*y) * sqrt(0.9*0.9 + 0.3*0.3)))::numeric, 3) AS d
  FROM punkt ORDER BY d`);
sag(`   Kosinusabstand zur Anfrage (0.9; 0.3): ${rang.map((z) => `${z.titel} ${z.d}`).join('; ')}`);
assert.equal(rang[2].titel, 'Das Meer');
assert.ok(Number(rang[1].d) < 0.05 && Number(rang[2].d) > 0.5);
ok('M12', 'Ähnlichkeit als Rechnung: nächste Nachbarn nach Kosinusabstand');

// M22: Der Ausdrucksindex dient nur Abfragen mit demselben Ausdruck.
await buch.exec('SET enable_seqscan = off');
const plan = async (bedingung) => (await buch.query(`EXPLAIN SELECT titel FROM werk WHERE ${bedingung}`)).rows
  .map((z) => z['QUERY PLAN']).join('\n');
const mit = await plan("to_tsvector('german', titel) @@ plainto_tsquery('german', 'Garten')");
const ohne = await plan("to_tsvector(titel) @@ plainto_tsquery('german', 'Garten')");
const anders = await plan("to_tsvector('simple', titel) @@ plainto_tsquery('german', 'Garten')");
assert.match(mit, /werk_titel_voll/);
assert.doesNotMatch(ohne, /werk_titel_voll/);
assert.doesNotMatch(anders, /werk_titel_voll/);
await buch.exec('RESET enable_seqscan');
ok('M22', "Listing Suche: der GIN-Index wird nur bei to_tsvector('german', titel) benutzt (enable_seqscan = off)");

// M23: Partitionierung: Eindeutigkeit nur zusammen mit der Teilungsspalte; Abtrennen eines Zeitraums.
const teil = 'CREATE TABLE verlauf (nr int, von date NOT NULL';
await assert.rejects(pg.exec(`${teil}, PRIMARY KEY (nr)) PARTITION BY RANGE (von)`),
  /unique constraint.*partitioned table|partitioning columns/i);
await pg.exec(`${teil}, PRIMARY KEY (nr, von)) PARTITION BY RANGE (von);
  CREATE TABLE verlauf_2025 PARTITION OF verlauf FOR VALUES FROM ('2025-01-01') TO ('2026-01-01');
  CREATE TABLE verlauf_2026 PARTITION OF verlauf FOR VALUES FROM ('2026-01-01') TO ('2027-01-01');
  INSERT INTO verlauf VALUES (1, '2025-05-01'), (2, '2026-05-01'), (1, '2026-06-01')`);   // nr 1 zweimal
await pg.exec('ALTER TABLE verlauf DETACH PARTITION verlauf_2025');
assert.deepEqual(await spalte('SELECT nr FROM verlauf ORDER BY nr'), [1, 2]);
assert.deepEqual(await spalte('SELECT nr FROM verlauf_2025'), [1]);
ok('M23', 'Partitionierung: PRIMARY KEY (nr) abgewiesen; mit (nr, von) ist nr nicht mehr allein eindeutig; ein Jahr lässt sich abtrennen');

// M18: Rollback-Journal: ein Leser hält COMMIT auf, ein schreibender Abschluss sperrt Leser aus.
const r = join(ordner, 'rollback.db');
const s1r = new DatabaseSync(r);
const s2r = new DatabaseSync(r);
assert.equal(s1r.prepare('PRAGMA journal_mode = DELETE').get().journal_mode, 'delete');
s1r.exec("CREATE TABLE regal (id integer PRIMARY KEY, stand text); INSERT INTO regal VALUES (1, 'alt')");
s2r.exec('BEGIN');
assert.equal(s2r.prepare('SELECT stand FROM regal').get().stand, 'alt');       // Leser hält seine Sperre
s1r.exec("BEGIN IMMEDIATE; UPDATE regal SET stand = 'neu'");
assert.throws(() => s1r.exec('COMMIT'), /locked/);
s2r.exec('COMMIT');
s1r.exec('COMMIT');
s1r.exec("BEGIN EXCLUSIVE; UPDATE regal SET stand = 'neuer'");
assert.throws(() => s2r.prepare('SELECT stand FROM regal').get(), /locked/);
s1r.exec('COMMIT');
s1r.close(); s2r.close();
ok('M18', 'SQLite mit Rollback-Journal: COMMIT scheitert neben einem Leser; während exklusiver Sperre liest niemand');

// M19: WAL: Wer erst liest und dann schreibt, scheitert nach fremdem COMMIT trotz Wartezeit.
const h = join(ordner, 'hoch.db');
const t1 = new DatabaseSync(h, { timeout: 2000 });
const t2 = new DatabaseSync(h, { timeout: 2000 });
t1.exec('PRAGMA journal_mode = WAL');
t1.exec('CREATE TABLE zaehler (n integer); INSERT INTO zaehler VALUES (0)');
assert.equal(t1.prepare('PRAGMA busy_timeout').get().timeout, 2000);
t1.exec('BEGIN');
t1.prepare('SELECT n FROM zaehler').get();
t2.exec('UPDATE zaehler SET n = n + 1');
const beginn = Date.now();
assert.throws(() => t1.exec('UPDATE zaehler SET n = n + 1'), /locked/);
const gewartet = Date.now() - beginn;
assert.ok(gewartet < 1000, `gewartet ${gewartet} ms`);
t1.exec('ROLLBACK');
t1.exec('BEGIN IMMEDIATE');
t1.prepare('SELECT n FROM zaehler').get();
t1.exec('UPDATE zaehler SET n = n + 1; COMMIT');
assert.equal(t2.prepare('SELECT n FROM zaehler').get().n, 2);
t1.close(); t2.close();
ok('M19', 'WAL: Lesetransaktion kann nach fremdem COMMIT nicht schreiben, ohne die Wartezeit von 2 s auszuschöpfen; mit BEGIN IMMEDIATE gelingt es');

// ---- 12.5 Wiedervorlage ----------------------------------------------------------------------
const [tabelle, abfrage] = listing('lst:k12wahl').split(/(?=SELECT entscheidung_id)/);
await pg.exec(tabelle);
const eintrag = 'INSERT INTO entscheidung (wahl, grund, schwellen, getroffen, wiedervorlage) VALUES';
await pg.exec(`${eintrag} ('PostgreSQL 19', 'mehrere Theken, Rechte je Rolle',
  'Versionsende in weniger als einem Jahr', '2026-12-04', '2027-12-01')`);
assert.deepEqual((await pg.query(abfrage)).rows, []);        // heute noch nicht fällig
const faellig = (tag) => spalte(`SELECT entscheidung_id FROM entscheidung
  WHERE wiedervorlage <= $1 AND ersetzt_durch IS NULL`, [tag]);
assert.deepEqual(await faellig('2027-11-30'), []);
assert.deepEqual(await faellig('2027-12-01'), [1]);
await assert.rejects(pg.exec(`${eintrag} ('x', 'x', 'x', '2026-12-04', '2026-12-04')`), /check/);
await assert.rejects(pg.exec('UPDATE entscheidung SET ersetzt_durch = entscheidung_id'), /check/);
ok('M13', 'Listing Entscheidung: ab dem Stichtag in der Abfrage; kein Eintrag ersetzt sich selbst');

// M17: Ring aus zwei Einträgen. Mit der Regel "nicht sich selbst" (Fassung vom 4.12.2026) möglich,
// dann fallen beide aus der Wiedervorlage; die gedruckte Regel (nur höhere Nummer) weist ihn ab.
const [zweite] = await spalte(`${eintrag} ('SQLite', 'eine Theke', 'zweiter Rechner', '2026-12-04', '2027-12-01')
  RETURNING entscheidung_id`);
await pg.exec(`UPDATE entscheidung SET ersetzt_durch = ${zweite} WHERE entscheidung_id = 1`);
await assert.rejects(pg.exec(`UPDATE entscheidung SET ersetzt_durch = 1 WHERE entscheidung_id = ${zweite}`), /check/);
assert.deepEqual(await faellig('2027-12-01'), [zweite]);
const alt = tabelle.replace('CHECK (ersetzt_durch IS NULL OR ersetzt_durch > entscheidung_id)',
  'CHECK (ersetzt_durch IS DISTINCT FROM entscheidung_id)').replace('TABLE entscheidung', 'TABLE entscheidung_alt')
  .replace('REFERENCES entscheidung,', 'REFERENCES entscheidung_alt,');
assert.notEqual(alt, tabelle);
await pg.exec(alt);
await pg.exec(`INSERT INTO entscheidung_alt (wahl, grund, schwellen, getroffen, wiedervorlage)
  VALUES ('A', 'g', 's', '2026-12-04', '2027-12-01'), ('B', 'g', 's', '2026-12-04', '2027-12-01');
  UPDATE entscheidung_alt SET ersetzt_durch = 2 WHERE entscheidung_id = 1;
  UPDATE entscheidung_alt SET ersetzt_durch = 1 WHERE entscheidung_id = 2;`);
assert.deepEqual(await spalte(`SELECT entscheidung_id FROM entscheidung_alt
  WHERE wiedervorlage <= $1 AND ersetzt_durch IS NULL`, ['2027-12-01']), []);
ok('M17', 'Listing Entscheidung: Ersetzen nur durch höhere Nummer, kein Ring; mit "nicht sich selbst" fiele ein Ring aus der Wiedervorlage');

// ---- Typen und Teilindex in SQLite -----------------------------------------------------------
const q = new DatabaseSync(':memory:');
q.exec('CREATE TABLE lose (n integer); CREATE TABLE streng (n integer) STRICT');
q.exec("INSERT INTO lose VALUES ('zwölf')");
assert.equal(q.prepare('SELECT typeof(n) AS t FROM lose').get().t, 'text');
assert.throws(() => q.exec("INSERT INTO streng VALUES ('zwölf')"), /cannot store TEXT/);
ok('M14', 'SQLite ohne STRICT nimmt Text in eine integer-Spalte, mit STRICT nicht');
q.exec(`CREATE TABLE ausleihe (exemplar_id int NOT NULL, rueckgabe text);
  CREATE UNIQUE INDEX eine_offene ON ausleihe (exemplar_id) WHERE rueckgabe IS NULL;
  INSERT INTO ausleihe VALUES (1, NULL);`);
assert.throws(() => q.exec('INSERT INTO ausleihe VALUES (1, NULL)'), /UNIQUE/);
q.close();
await buch.exec(`INSERT INTO exemplar (werk_id, signatur) VALUES (1, 'A-1');
  INSERT INTO mitglied (name, anschrift, eintritt) VALUES ('M', 'Weg 1', '2026-01-02');
  INSERT INTO ausleihe (exemplar_id, mitglied_id, von, faellig) VALUES (1, 1, '2026-12-01', '2026-12-29')`);
await assert.rejects(buch.exec(`INSERT INTO ausleihe (exemplar_id, mitglied_id, von, faellig)
  VALUES (1, 1, '2026-12-02', '2026-12-30')`), /eine_offene_ausleihe/);
ok('M15', 'eindeutiger Teilindex gegen eine zweite offene Ausleihe in SQLite und PostgreSQL');

await pg.close();
await buch.close();
fts.close(); speicher.close();
rmSync(ordner, { recursive: true, force: true, maxRetries: 5 });
// Das Protokoll schreibt das Startprogramm alle-pruefungen.mjs (kapitel-NN-ausgabe.txt).
