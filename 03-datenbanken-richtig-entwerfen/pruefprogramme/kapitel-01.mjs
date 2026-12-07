// Prüfprogramm zu Kapitel 1. Aufruf im Ordner manuskript:
//   node pruefprogramme/kapitel-01.mjs
// Teil 1: PostgreSQL (PGlite) und SQLite (node:sqlite).
// Teil 2: zwei Sitzungen an einem eigenen Wegwerf-Server (Programme aus PGBIN,
// Ordner PG01_DIR, Port PG01_PORT, Vorgabe 54301, nur 127.0.0.1). Fehlen die Programme,
// wird Teil 2 übersprungen. Lauf vom 5.12.2026 mit PostgreSQL 19.0:
//   PGBIN=<Ordner von PostgreSQL 19>/bin PG01_PORT=54401 node pruefprogramme/kapitel-01.mjs
// Die Anweisungen der Listings liest das Programm aus kapitel-01.tex.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as pause } from 'node:timers/promises';

const { PGlite } = await (await import('./umgebung.mjs')).ladePGlite();

const quelle = (await import('./umgebung.mjs')).kapitelText(1)
  .replace(/\r/g, '');
const listing = (label) => {
  const re = new RegExp(`label=\\{${label}\\}[^\\n]*\\]\\n([\\s\\S]*?)\\\\end\\{lstlisting\\}`);
  const treffer = quelle.match(re);
  assert.ok(treffer, `Listing ${label} fehlt`);
  return treffer[1];
};

const ok = (nr, text) => console.log(`${nr} bestanden: ${text}`);

// Je Aufruf eine frische Datenbank in beiden Systemen.
// node:sqlite schaltet die Fremdschlüsselprüfung von sich aus ein;
// hier bleibt sie auf Wunsch aus, wie es SQLite selbst vorsieht.
const offen = [];
const frisch = async ({ schema = true, pruefung = true } = {}) => {
  const pg = await PGlite.create();
  const lite = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  if (pruefung) lite.exec('PRAGMA foreign_keys = ON');
  const postgres = {
    name: 'PostgreSQL',
    exec: (s) => pg.exec(s),
    zeilen: async (s) => (await pg.query(s)).rows,
    roh: pg,
  };
  const sqlite = {
    name: 'SQLite',
    exec: async (s) => lite.exec(s),
    zeilen: async (s) => lite.prepare(s).all().map((z) => ({ ...z })),
    roh: lite,
  };
  const beide = [postgres, sqlite];
  const alle = async (tat) => { for (const db of beide) await tat(db); };
  if (schema) await alle((db) => db.exec(listing('lst:k01-schema')));
  offen.push(() => pg.close(), () => lite.close());
  return { postgres, sqlite, alle };
};
// Die Anweisung muss scheitern; zurück kommt die Meldung.
const abgelehnt = async (db, sql, muster) => {
  let meldung;
  await assert.rejects(db.exec(sql), (fehler) => {
    assert.match(fehler.message, muster);
    meldung = fehler.message;
    console.log(`   ${db.name}: ${meldung}`);
    return true;
  });
  return meldung;
};
const anzahl = async (db, tabelle) =>
  Number((await db.zeilen(`SELECT count(*) AS n FROM ${tabelle}`))[0].n);
const spalte = async (db, sql) => (await db.zeilen(sql)).map((z) => Object.values(z)[0]);

let d = await frisch();
const pgv = (await d.postgres.zeilen('SELECT version() AS v'))[0].v;
const lv = (await d.sqlite.zeilen('SELECT sqlite_version() AS v'))[0].v;
console.log(`${pgv.split(' ').slice(0, 2).join(' ')}, SQLite ${lv}`);

// ---- Abschnitt 1.1 ----------------------------------------------------------
await d.alle(async (db) => {
  const z = await db.zeilen('SELECT * FROM mitglied ORDER BY mitglied_id');
  assert.equal(z.length, 2);
  for (const zeile of z) {
    assert.deepEqual(Object.keys(zeile), ['mitglied_id', 'name', 'ort', 'ausweis']);
  }
  assert.equal(await anzahl(db, 'ausleihe'), 2);
});
ok('T1', 'Listing 1 läuft; jede Zeile hat dieselben benannten Spalten');

await d.alle((db) => db.exec('CREATE TABLE zahl (wert integer)'));
await abgelehnt(d.postgres, "INSERT INTO zahl VALUES ('zwölf')", /invalid input syntax/);
await d.sqlite.exec("INSERT INTO zahl VALUES ('zwölf')");
assert.deepEqual(await d.sqlite.zeilen('SELECT wert, typeof(wert) AS t FROM zahl'),
  [{ wert: 'zwölf', t: 'text' }]);
ok('T2', 'Typ: PostgreSQL weist Text in integer ab, SQLite speichert ihn');

await d.alle(async (db) => {
  await db.exec('CREATE TABLE doppelt (name text)');
  await db.exec("INSERT INTO doppelt VALUES ('Ada'), ('Ada')");
  assert.equal(await anzahl(db, 'doppelt'), 2);
});
ok('T3', 'eine Tabelle ohne Schlüssel nimmt zwei gleiche Zeilen an');

// T30: eine Bedingung über die Werte trifft beide Zeilen, nur die interne Kennung trennt sie
await d.alle(async (db) => {
  await db.exec('BEGIN');
  await db.exec("DELETE FROM doppelt WHERE name = 'Ada'");
  assert.equal(await anzahl(db, 'doppelt'), 0);
  await db.exec('ROLLBACK');
  assert.equal(await anzahl(db, 'doppelt'), 2);
});
await d.postgres.exec(`DELETE FROM doppelt
  WHERE ctid = (SELECT min(ctid) FROM doppelt)`);
await d.sqlite.exec(`DELETE FROM doppelt
  WHERE rowid = (SELECT min(rowid) FROM doppelt)`);
await d.alle(async (db) => assert.equal(await anzahl(db, 'doppelt'), 1));
ok('T30', 'Bedingung über den Wert trifft beide gleichen Zeilen; ctid bzw. rowid trennt sie');

// ---- Abschnitt 1.2 ----------------------------------------------------------
const meldungen = [];
const unzulaessig = [
  ["INSERT INTO mitglied VALUES (1, 'Cem Kaya', 'Chemnitz', 'A-9')", /duplicate|UNIQUE/],
  ["INSERT INTO mitglied VALUES (3, 'Cem Kaya', 'Chemnitz', 'A-1')", /duplicate|UNIQUE/],
  ["INSERT INTO ausleihe VALUES (12, 99, 'Der Wald')", /foreign key|FOREIGN KEY/],
];
meldungen.push(await abgelehnt(d.postgres, ...unzulaessig[0]));
await abgelehnt(d.sqlite, ...unzulaessig[0]);
ok('T4', 'derselbe Wert im Primärschlüssel wird abgelehnt');

await d.alle(async (db) => {
  await db.exec("INSERT INTO mitglied VALUES (4, 'Ada Berg', 'Chemnitz', 'A-4')");
  assert.deepEqual(await spalte(db,
    "SELECT mitglied_id FROM mitglied WHERE name = 'Ada Berg' ORDER BY 1"), [1, 4]);
  await db.exec('DELETE FROM mitglied WHERE mitglied_id = 4');
});
ok('T5', 'ein zweiter gleicher Name wird angenommen; die Suche liefert zwei Zeilen');

await d.alle((db) => abgelehnt(db,
  'CREATE TABLE zwei (a integer PRIMARY KEY, b integer PRIMARY KEY)',
  /multiple primary keys|more than one primary key/));
ok('T6', 'ein zweiter Primärschlüssel wird abgelehnt');

meldungen.push(await abgelehnt(d.postgres, ...unzulaessig[1]));
await abgelehnt(d.sqlite, ...unzulaessig[1]);
ok('T7', 'UNIQUE sichert einen weiteren Schlüssel');

// T31: UNIQUE allein nimmt beliebig viele NULL an; das Listing trägt NOT NULL
await d.alle(async (db) => {
  await db.exec(`CREATE TABLE nur_unique (nr integer PRIMARY KEY, ausweis text UNIQUE);
    INSERT INTO nur_unique VALUES (1, NULL), (2, NULL)`);
  assert.equal(await anzahl(db, 'nur_unique WHERE ausweis IS NULL'), 2);
  await abgelehnt(db, "INSERT INTO mitglied VALUES (3, 'Cem Kaya', 'Chemnitz', NULL)",
    /not-null|NOT NULL/);
});
// PostgreSQL: mit NULLS NOT DISTINCT wird schon der zweite fehlende Wert abgelehnt
await d.postgres.exec('CREATE TABLE nur_einmal (ausweis text UNIQUE NULLS NOT DISTINCT)');
await d.postgres.exec('INSERT INTO nur_einmal VALUES (NULL)');
await abgelehnt(d.postgres, 'INSERT INTO nur_einmal VALUES (NULL)', /duplicate key/);
ok('T31', 'UNIQUE allein: zwei Zeilen ohne Ausweis; mit NOT NULL oder NULLS NOT DISTINCT abgewiesen');

await d.alle(async (db) => {
  await db.exec(`CREATE TABLE standplatz (regal integer, fach integer,
    PRIMARY KEY (regal, fach))`);
  await db.exec('INSERT INTO standplatz VALUES (1, 1), (1, 2), (2, 1)');
  await abgelehnt(db, 'INSERT INTO standplatz VALUES (1, 1)', /duplicate|UNIQUE/);
  assert.equal(await anzahl(db, 'standplatz'), 3);
});
ok('T8', 'zusammengesetzter Schlüssel: erst das Paar ist eindeutig');

await d.alle((db) => db.exec('CREATE TABLE kennung (code text PRIMARY KEY)'));
await abgelehnt(d.postgres, 'INSERT INTO kennung VALUES (NULL)', /null/);
await d.sqlite.exec('INSERT INTO kennung VALUES (NULL), (NULL)');
assert.equal(await anzahl(d.sqlite, 'kennung'), 2);
await d.sqlite.exec(`CREATE TABLE nummer (id INTEGER PRIMARY KEY);
  INSERT INTO nummer VALUES (NULL);`);
assert.deepEqual(await d.sqlite.zeilen('SELECT id FROM nummer'), [{ id: 1 }]);
await d.sqlite.exec(`
  CREATE TABLE ohne (code text PRIMARY KEY) WITHOUT ROWID;
  CREATE TABLE streng (code text PRIMARY KEY) STRICT;
  CREATE TABLE gesetzt (code text NOT NULL PRIMARY KEY);
  CREATE TABLE paar (a integer, b integer, PRIMARY KEY (a, b));`);
for (const t of ['ohne', 'streng', 'gesetzt']) {
  await abgelehnt(d.sqlite, `INSERT INTO ${t} VALUES (NULL)`, /NOT NULL/);
}
await d.sqlite.exec('INSERT INTO paar VALUES (NULL, 1), (NULL, 1)');
assert.equal(await anzahl(d.sqlite, 'paar'), 2);
ok('T9', 'NULL im Schlüssel: PostgreSQL lehnt ab; SQLite je nach Tabelle');

let aus = await frisch({ pruefung: false });
await aus.sqlite.exec(unzulaessig[2][0]);
assert.equal(await anzahl(aus.sqlite, 'ausleihe'), 3);
meldungen.push(await abgelehnt(d.postgres, ...unzulaessig[2]));
await abgelehnt(d.sqlite, ...unzulaessig[2]);
const gedruckt = listing('lst:k01-abgelehnt').replace(/^--.*$/gm, '').replace(/\s+/g, ' ');
for (const m of meldungen) assert.ok(gedruckt.includes(m), `Meldung fehlt im Listing: ${m}`);
ok('T10', 'SQLite prüft den Fremdschlüssel erst nach PRAGMA foreign_keys; Meldungen wie im Listing');

d = await frisch();
await d.alle((db) => db.exec(`
  CREATE TABLE ueber_ausweis (ausweis text REFERENCES mitglied(ausweis));
  INSERT INTO ueber_ausweis VALUES ('A-2');`));
await d.alle((db) => abgelehnt(db,
  "INSERT INTO ueber_ausweis VALUES ('A-77')", /foreign key|FOREIGN KEY/));
await abgelehnt(d.postgres, 'CREATE TABLE ueber_ort (ort text REFERENCES mitglied(ort))',
  /no unique constraint/);
await d.sqlite.exec('CREATE TABLE ueber_ort (ort text REFERENCES mitglied(ort))');
await abgelehnt(d.sqlite, "INSERT INTO ueber_ort VALUES ('Mittweida')", /foreign key mismatch/);
await d.sqlite.exec('DROP TABLE ueber_ort');
// ohne eingeschaltete Prüfung schreibt SQLite sogar Zeilen in eine solche Tabelle
{
  const ohne = await frisch({ pruefung: false });
  await ohne.sqlite.exec(`CREATE TABLE ueber_ort (ort text REFERENCES mitglied(ort));
    INSERT INTO ueber_ort VALUES ('Mittweida');`);
  assert.equal(await anzahl(ohne.sqlite, 'ueber_ort'), 1);
}
ok('T11', 'Verweis auf UNIQUE geht, auf eine nicht eindeutige Spalte nicht');

await d.alle(async (db) => {
  await db.exec(`CREATE TABLE vormerkung
    (mitglied_id integer REFERENCES mitglied(mitglied_id))`);
  await db.exec('INSERT INTO vormerkung VALUES (NULL)');
  assert.equal(await anzahl(db, 'vormerkung'), 1);
});
ok('T12', 'ohne NOT NULL geht NULL am Fremdschlüssel durch');

// T32: Fremdschlüssel über zwei Spalten: eine leere Spalte schaltet die Prüfung ab
await d.alle(async (db) => {
  await db.exec(`CREATE TABLE stelle (regal integer NOT NULL, fach integer NOT NULL,
      PRIMARY KEY (regal, fach));
    INSERT INTO stelle VALUES (1, 1);
    CREATE TABLE band (nr integer PRIMARY KEY, regal integer, fach integer,
      FOREIGN KEY (regal, fach) REFERENCES stelle (regal, fach));
    INSERT INTO band VALUES (1, 99, NULL);`);
  assert.equal(await anzahl(db, 'band'), 1);
  await abgelehnt(db, 'INSERT INTO band VALUES (2, 99, 1)', /foreign key|FOREIGN KEY/);
  await db.exec(`CREATE TABLE band_streng (nr integer PRIMARY KEY,
      regal integer NOT NULL, fach integer NOT NULL,
      FOREIGN KEY (regal, fach) REFERENCES stelle (regal, fach))`);
  await abgelehnt(db, 'INSERT INTO band_streng VALUES (1, 99, NULL)', /not-null|NOT NULL/);
});
await d.postgres.exec(`CREATE TABLE band_voll (nr integer PRIMARY KEY, regal integer,
  fach integer, FOREIGN KEY (regal, fach) REFERENCES stelle (regal, fach) MATCH FULL)`);
await abgelehnt(d.postgres, 'INSERT INTO band_voll VALUES (1, 99, NULL)', /foreign key/);
ok('T32', 'Verweis (99, NULL) angenommen; NOT NULL oder MATCH FULL weisen ihn ab');

await d.alle((db) => abgelehnt(db,
  'DELETE FROM mitglied WHERE mitglied_id = 1', /foreign key|FOREIGN KEY/));
ok('T13', 'ein Mitglied mit Ausleihen lässt sich nicht löschen');

await d.alle(async (db) => {
  await db.exec(`CREATE TABLE person (person_id integer PRIMARY KEY,
    buerge_id integer REFERENCES person(person_id))`);
  await db.exec('INSERT INTO person VALUES (1, NULL), (2, 1)');
  await abgelehnt(db, 'INSERT INTO person VALUES (3, 9)', /foreign key|FOREIGN KEY/);
});
ok('T14', 'selbstbezüglicher Fremdschlüssel');

// ---- Abschnitt 1.3 ----------------------------------------------------------
d = await frisch();
// Die Abfragen aus dem Listing, mit den dort als Kommentar gedruckten Ergebnissen
const stuecke = listing('lst:k01-abfragen').trim().split(/\n\n/);
assert.equal(stuecke.length, 4);
const pruefeStueck = async (i) => {
  const zeilen = stuecke[i].split('\n');
  const sql = zeilen.filter((z) => !z.startsWith('--')).join('\n').replace(/;\s*$/, '');
  const soll = zeilen.filter((z) => z.startsWith('-- ')).map((z) => z.slice(3));
  await d.alle(async (db) => assert.deepEqual(
    (await db.zeilen(sql)).map((z) => Object.values(z).join(' | ')), soll));
};
await pruefeStueck(0);
ok('T15', 'WHERE wählt die passenden Zeilen, ORDER BY sortiert');
await pruefeStueck(1);
await pruefeStueck(2);
ok('T16', 'die Spaltenwahl behält Doppelte, DISTINCT entfernt sie');
await pruefeStueck(3);
ok('T17', 'der Verbund führt Zeilen zusammen; Ben Roth fehlt darin');

await d.alle(async (db) => assert.deepEqual(await spalte(db,
  `SELECT titel FROM ausleihe JOIN mitglied ON mitglied.mitglied_id = ausleihe.mitglied_id
   WHERE mitglied.ort = 'Mittweida' ORDER BY ausleihe_id`), ['Der Garten', 'Das Meer']));
await d.alle(async (db) => {
  await db.exec("INSERT INTO mitglied VALUES (4, 'Ada Berg', 'Chemnitz', 'A-4')");
  await db.exec("INSERT INTO ausleihe VALUES (12, 4, 'Der Wald')");
  // Verbund über den Namen statt über den Schlüssel: jede Ada bekommt alle drei
  assert.equal((await db.zeilen(`SELECT m.mitglied_id, a.titel FROM mitglied m
    JOIN (SELECT name, titel FROM ausleihe JOIN mitglied USING (mitglied_id)) a
    ON a.name = m.name`)).length, 6);
});
ok('T18', 'alle drei Operationen zusammen; ein Verbund über den Namen mischt Ausleihen');

// ---- Abschnitt 1.4 ----------------------------------------------------------
d = await frisch();
const dora = "INSERT INTO mitglied VALUES (3, 'Dora Lang', NULL, 'A-3')";
await d.alle((db) => db.exec(dora));
const wahl = (db, bedingung) => spalte(db,
  `SELECT name FROM mitglied WHERE ${bedingung} ORDER BY mitglied_id`);
await d.alle(async (db) => {
  assert.deepEqual(await wahl(db, 'ort = NULL'), []);
  assert.deepEqual(await wahl(db, "ort <> 'Mittweida'"), []);
  assert.deepEqual(await wahl(db, 'ort IS NULL'), ['Dora Lang']);
  assert.deepEqual(await wahl(db, "ort <> 'Mittweida' OR ort IS NULL"), ['Dora Lang']);
  // Werte je Zeile wie in der Abbildung "Drei Wahrheitswerte" (null = unbekannt)
  const z = await db.zeilen(`SELECT ort = NULL AS a, ort <> 'Mittweida' AS b,
    ort IS NULL AS c FROM mitglied ORDER BY mitglied_id`);
  const w = (v) => (v === null ? null : Boolean(v));
  assert.deepEqual(z.map((r) => [w(r.a), w(r.b), w(r.c)]),
    [[null, false, false], [null, false, false], [null, null, true]]);
  const g = await db.zeilen('SELECT NULL = NULL AS g');
  assert.equal(g[0].g, null);
});
ok('T19', 'Vergleiche mit NULL treffen nicht, IS NULL trifft');

// T33: beim Zusammenfassen gelten zwei NULL als gleich
await d.alle(async (db) => {
  await db.exec("INSERT INTO mitglied VALUES (6, 'Udo Kern', NULL, 'A-6')");
  assert.deepEqual(await spalte(db, `SELECT ort FROM (SELECT DISTINCT ort FROM mitglied) AS x
    ORDER BY ort IS NULL, ort`),
    ['Mittweida', null]);
  assert.deepEqual((await db.zeilen(`SELECT ort, count(*) AS n FROM mitglied
    GROUP BY ort ORDER BY ort IS NULL, ort`)).map((z) => [z.ort, Number(z.n)]),
    [['Mittweida', 2], [null, 2]]);
  assert.equal(await anzahl(db,
    '(SELECT ort FROM mitglied WHERE ort IS NULL UNION SELECT NULL) AS u'), 1);
  assert.deepEqual(await wahl(db, 'ort = NULL'), []);
  assert.deepEqual(await wahl(db, 'ort IS NOT DISTINCT FROM NULL'), ['Dora Lang', 'Udo Kern']);
  const [g] = await db.zeilen('SELECT NULL IS NOT DISTINCT FROM NULL AS g');
  assert.equal(Boolean(g.g), true);
  await db.exec('DELETE FROM mitglied WHERE mitglied_id = 6');
});
ok('T33', 'DISTINCT, GROUP BY, UNION fassen NULL zusammen; IS NOT DISTINCT FROM trifft');

await d.alle(async (db) => {
  const [z] = await db.zeilen(`SELECT (CAST(NULL AS boolean) AND false) AS a,
    (CAST(NULL AS boolean) OR true) AS b, (CAST(NULL AS boolean) AND true) AS c,
    (CAST(NULL AS boolean) OR false) AS d, (NOT CAST(NULL AS boolean)) AS e`);
  const w = (v) => (v === null ? null : Boolean(v));
  assert.deepEqual(Object.values(z).map(w), [false, true, null, null, null]);
});
ok('T20', 'AND, OR und NOT mit unbekannt');

await d.alle(async (db) => {
  await db.exec("INSERT INTO mitglied VALUES (5, 'Eva Marx', '', 'A-5')");
  assert.deepEqual(await wahl(db, "ort = ''"), ['Eva Marx']);
  assert.deepEqual(await wahl(db, 'ort IS NULL'), ['Dora Lang']);
});
ok('T21', 'die leere Zeichenkette ist ein Wert und nicht NULL');

// ---- Abschnitt 1.5 ----------------------------------------------------------
const zweiSchritte = async (db) => {
  await db.exec('BEGIN');
  await db.exec("INSERT INTO ausleihe VALUES (13, 2, 'Der Wald')");
  await abgelehnt(db, "INSERT INTO ausleihe VALUES (10, 2, 'Der Berg')", /duplicate|UNIQUE/);
};
d = await frisch();
await d.alle(async (db) => {
  await zweiSchritte(db);
  await db.exec('ROLLBACK');
  assert.equal(await anzahl(db, 'ausleihe'), 2);
});
ok('T22', 'nach ROLLBACK ist auch die gelungene Einfügung verschwunden');

await d.alle(async (db) => {
  await db.exec('BEGIN');
  await db.exec('DELETE FROM ausleihe WHERE ausleihe_id = 10');
  await db.exec("INSERT INTO ausleihe VALUES (13, 1, 'Der Wald')");
  await db.exec('COMMIT');
  assert.deepEqual(await spalte(db, 'SELECT ausleihe_id FROM ausleihe ORDER BY 1'), [11, 13]);
});
ok('T23', 'nach COMMIT wirken beide Schritte');

await d.alle(async (db) => {
  await abgelehnt(db, `INSERT INTO ausleihe VALUES
    (20, 1, 'a'), (21, 1, 'b'), (11, 1, 'c')`, /duplicate|UNIQUE/);
  assert.equal(await anzahl(db, 'ausleihe'), 2);
});
ok('T24', 'eine einzelne Anweisung wirkt ganz oder gar nicht');

d = await frisch();
await d.alle(zweiSchritte);
await abgelehnt(d.postgres, 'SELECT 1', /transaction is aborted/);
await d.alle((db) => db.exec('COMMIT'));
assert.equal(await anzahl(d.postgres, 'ausleihe'), 2);
assert.equal(await anzahl(d.sqlite, 'ausleihe'), 3);
ok('T25', 'COMMIT nach Fehler: PostgreSQL verwirft alles, SQLite nicht');

// ---- Isolation: zwei Verbindungen -------------------------------------------
const ausleiheNeu = "INSERT INTO ausleihe VALUES (13, 2, 'Der Wald')";
{
  const datei = path.join(os.tmpdir(), `buch-k01-${process.pid}.db`);
  const a = new DatabaseSync(datei); const b = new DatabaseSync(datei);
  const zahl = () => b.prepare('SELECT count(*) AS n FROM ausleihe').get().n;
  try {
    a.exec(listing('lst:k01-schema'));
    a.exec('BEGIN'); a.exec(ausleiheNeu);
    assert.equal(zahl(), 2);
    a.exec('COMMIT');
    assert.equal(zahl(), 3);
  } finally {
    a.close(); b.close(); fs.rmSync(datei, { force: true });
  }
  console.log('   SQLite, zweite Verbindung: vor COMMIT 2 Ausleihen, danach 3');
}

const bin = process.env.PGBIN || 'C:\\Program Files\\PostgreSQL\\19\\bin';
const port = process.env.PG01_PORT || '54301';
const exe = (n) => path.join(bin, process.platform === 'win32' ? `${n}.exe` : n);
const server = async () => {
  const dir = process.env.PG01_DIR || path.join(os.tmpdir(), 'buch-pg01');
  const daten = path.join(dir, 'daten');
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
  const verbindung = ['-h', '127.0.0.1', '-p', port, '-U', 'pruef', '-d', 'postgres',
    '-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1'];
  const sitzung = () => {
    const p = spawn(exe('psql'), verbindung, { env: umgebung });
    let puffer = ''; let nr = 0;
    for (const strom of [p.stdout, p.stderr]) {
      strom.setEncoding('utf8');
      strom.on('data', (x) => { puffer += x; });
    }
    return {
      async tu(sql) {
        const marke = `--ende${++nr}--`;
        puffer = '';
        p.stdin.write(`${sql};\n\\echo ${marke}\n`);
        const start = Date.now();
        while (!puffer.includes(marke)) {
          if (Date.now() - start > 10000) throw new Error(`keine Antwort: ${sql} ${puffer}`);
          await pause(20);
        }
        return puffer.replace(marke, '').trim();
      },
      ende: () => p.stdin.end(),
    };
  };
  lauf('pg_ctl', ['-D', daten, '-l', path.join(dir, 'server.log'), '-w',
    '-o', `-p ${port} -c listen_addresses=127.0.0.1 -c lc_messages=C`, 'start'], true);
  try {
    const a = sitzung(); const b = sitzung();
    const version = await a.tu('SHOW server_version');
    await a.tu(listing('lst:k01-schema').replace(/;\s*$/, ''));
    const zahl = () => b.tu('SELECT count(*) FROM ausleihe');
    await a.tu('BEGIN'); await a.tu(ausleiheNeu);
    assert.equal(await zahl(), '2');
    await a.tu('COMMIT');
    assert.equal(await zahl(), '3');
    a.ende(); b.ende();
    console.log(`   PostgreSQL ${version.split(' ')[0]} (Server), zweite Sitzung: vor COMMIT 2, danach 3`);
  } finally {
    lauf('pg_ctl', ['-D', daten, '-m', 'fast', '-w', 'stop'], true);
  }
};
if (fs.existsSync(exe('initdb'))) {
  await server();
  ok('T26', 'unbestätigte Änderungen sieht die zweite Verbindung nicht');
} else {
  (await import('./umgebung.mjs')).ueberspringe(['T26'], 'keine Server-Programme (PGBIN), zweite Sitzung an PostgreSQL nicht geprüft');
}

// ---- T34: Einstiegslabor ----------------------------------------------------
// Beide Listings gehen wie getippt in einstieg.mjs; dessen Ausgabe muss den Zeilen mit --> im
// Listing entsprechen. "..." am Ende heißt: Die Meldung beginnt so.
{
  const labor = listing('lst:k01-labor');
  const eingabe = `${listing('lst:k01-schema')}\n${labor}\\q\n`;
  const r = spawnSync(process.execPath, [(await import('node:url')).fileURLToPath(new URL('./einstieg.mjs', import.meta.url))],
    { input: eingabe, encoding: 'utf8', env: process.env });
  assert.equal(r.status, 0, r.stderr);
  const aus = r.stdout.replace(/\r/g, '').split('\n').filter(Boolean);
  // Die ersten vier Ausgaben gehören zu Listing 1.1 (zwei Tabellen, zwei Einfügungen).
  assert.deepEqual(aus.slice(0, 4), ['(ausgeführt)', '(ausgeführt)', '(2 Zeilen betroffen)', '(2 Zeilen betroffen)']);
  const soll = labor.split('\n').filter((z) => z.startsWith('--> ')).map((z) => z.slice(4));
  const ist = aus.slice(4);
  assert.equal(ist.length, soll.length, `Ausgabe:\n${ist.join('\n')}`);
  soll.forEach((s, i) => (s.endsWith(' ...')
    ? assert.ok(ist[i].startsWith(s.slice(0, -4)), `${ist[i]} / ${s}`)
    : assert.equal(ist[i], s)));
  console.log(`   einstieg.mjs: ${soll.length} Ausgabezeilen wie im Listing, darunter ${ist.filter((z) => z.startsWith('Fehler')).join('; ')}`);
  // die erste Probe aus dem Abschnitt "Starten"
  const probe = spawnSync(process.execPath, [(await import('node:url')).fileURLToPath(new URL('./einstieg.mjs', import.meta.url))],
    { input: 'SELECT 1 + 1;\n\\q\n', encoding: 'utf8', env: process.env });
  assert.equal(probe.stdout.replace(/\r/g, '').trim(), '2');
}
ok('T34', 'Einstiegslabor: einstieg.mjs gibt zu Listing 1.1 und den fünf Schritten genau die gedruckten Zeilen aus');

// ---- T35: Einstiegslabor in SQLite, mit und ohne Fremdschlüsselprüfung ------
// Dieselben Anweisungen wie im Listing, über node:sqlite (nicht über die Kommandozeile sqlite3).
for (const pruefung of [true, false]) {
  const s = await frisch({ pruefung });
  const anweisungen = listing('lst:k01-labor').split('\n').filter((z) => !z.startsWith('--'))
    .join('\n').split(';').map((a) => a.trim()).filter(Boolean);
  const verlauf = [];
  for (const a of anweisungen) {
    try {
      if (/^SELECT/.test(a)) verlauf.push((await s.sqlite.zeilen(a)).map((z) => Object.values(z).join('|')));
      else { await s.sqlite.exec(a); verlauf.push('ok'); }
    } catch (f) { verlauf.push(f.message.split(':')[0]); }
  }
  const verbund = ['Ada Berg|Der Garten', 'Ada Berg|Das Meer'];
  assert.deepEqual(verlauf, ['ok',
    ['1|Ada Berg|Mittweida|A-1', '2|Ben Roth|Mittweida|A-2', '3|Dora Lang||A-3'],
    ['Ada Berg', 'Ben Roth'],
    'UNIQUE constraint failed',
    pruefung ? 'FOREIGN KEY constraint failed' : 'ok',
    verbund, 'ok', 'ok', 'ok',
    [pruefung ? '2' : '3']]);
}
ok('T35', 'Labor in SQLite: mit Prüfung wie gedruckt; ohne sie Mitglied 9 angenommen, drei Ausleihen');

// ---- Lösungen der Prüfaufgaben ----------------------------------------------
d = await frisch();
await d.alle((db) => db.exec(dora));
await d.alle(async (db) => {
  const f = "SELECT name FROM mitglied WHERE ort <> 'Chemnitz'";
  assert.deepEqual(await spalte(db, `${f} ORDER BY mitglied_id`), ['Ada Berg', 'Ben Roth']);
  assert.deepEqual(await spalte(db, `${f} OR ort IS NULL ORDER BY mitglied_id`),
    ['Ada Berg', 'Ben Roth', 'Dora Lang']);
});
ok('T27', 'Aufgabe 2: zwei Namen, mit OR ort IS NULL drei');

await d.alle(async (db) => assert.deepEqual(
  await db.zeilen(listing('lst:k01-loesung').trim().replace(/;$/, '')),
  [{ name: 'Ada Berg', ausweis: 'A-1', titel: 'Der Garten' },
    { name: 'Ada Berg', ausweis: 'A-1', titel: 'Das Meer' }]));
ok('T28', 'Aufgabe 3: zwei Zeilen, beide Ada Berg mit A-1');

d = await frisch();
await d.alle(async (db) => {
  await db.exec('BEGIN');
  await db.exec("INSERT INTO ausleihe VALUES (13, 2, 'Der Wald')");
  await abgelehnt(db, "INSERT INTO ausleihe VALUES (14, 99, 'Der Berg')",
    /foreign key|FOREIGN KEY/);
  await db.exec('COMMIT');
});
assert.equal(await anzahl(d.postgres, 'ausleihe'), 2);
assert.equal(await anzahl(d.sqlite, 'ausleihe'), 3);
ok('T29', 'Aufgabe 5: PostgreSQL keine, SQLite die erste Ausleihe');

for (const zu of offen) await zu();
