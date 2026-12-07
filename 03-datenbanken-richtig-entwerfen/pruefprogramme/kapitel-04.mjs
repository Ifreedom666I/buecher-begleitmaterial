// Prüfprogramm zu Kapitel 4. Aufruf im Ordner manuskript:
//   node pruefprogramme/kapitel-04.mjs
// Läuft mit PostgreSQL (PGlite) und mit SQLite (node:sqlite). Die Listings des Kapitels
// werden aus kapitel-04.tex gelesen und unverändert ausgeführt.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const { PGlite } = await (await import('./umgebung.mjs')).ladePGlite();

const lies = (name) => readFileSync(new URL(name, import.meta.url), 'utf8').replace(/\r/g, '');
const kapitel = (await import('./umgebung.mjs')).kapitelText(4).replace(/\r/g, '');
const listing = (label) => {
  const re = new RegExp(`label=\\{${label}\\}[^\\n]*\\]\\n([\\s\\S]*?)\\\\end\\{lstlisting\\}`);
  const m = kapitel.match(re);
  assert.ok(m, `Listing ${label} fehlt`);
  return m[1];
};
const schema = listing('lst:k04-werk') + listing('lst:k04-verleih');
// SQLite kennt GENERATED ... AS IDENTITY und now() nicht in dieser Form.
const fuerSqlite = (s) => s
  .replace(/int GENERATED ALWAYS AS IDENTITY PRIMARY KEY/g, 'INTEGER PRIMARY KEY')
  .replace(/DEFAULT now\(\)/g, 'DEFAULT CURRENT_TIMESTAMP')
  // SQLite kennt je ALTER TABLE nur eine Änderung und kein ADD CONSTRAINT: als Spaltenregel schreiben.
  .replace(/,\n\s*ADD CONSTRAINT (\w+)\n\s*CHECK/g, ' CONSTRAINT $1 CHECK');

const ausgabe = [];
const melde = (zeile) => { console.log(zeile); ausgabe.push(zeile); };
const ok = (nr, text) => melde(`${nr} bestanden: ${text}`);

// Jede Prüfung beginnt mit leeren Datenbanken.
const neu = async (sql = '') => {
  const pg = await PGlite.create();
  const lite = new DatabaseSync(':memory:');
  lite.exec('PRAGMA foreign_keys = ON');
  if (sql) { await pg.exec(sql); lite.exec(fuerSqlite(sql)); }
  const postgres = {
    name: 'PostgreSQL',
    exec: (s) => pg.exec(s),
    zeilen: async (s) => (await pg.query(s)).rows,
  };
  const sqlite = {
    name: 'SQLite',
    exec: async (s) => lite.exec(fuerSqlite(s)),
    zeilen: async (s) => lite.prepare(s).all().map((z) => ({ ...z })),
  };
  return {
    pg, lite, postgres, sqlite,
    alle: async (tat) => { for (const db of [postgres, sqlite]) await tat(db); },
    zu: async () => { await pg.close(); lite.close(); },
  };
};
const zahl = async (db, sql) => Number(Object.values((await db.zeilen(sql))[0])[0]);
const lehntAb = (db, sql, muster) => assert.rejects(async () => db.exec(sql), muster);
const DOPPELT = /duplicate key|UNIQUE constraint/;
const FREMD = /foreign key|FOREIGN KEY/;
const LEER = /not-null|NOT NULL/;

const grund = `
  INSERT INTO werk (titel) VALUES ('Der Garten'), ('Das Meer');
  INSERT INTO person (name) VALUES ('Nora Lind');
  INSERT INTO exemplar (werk_id, signatur) VALUES (1, 'G-1'), (1, 'G-2');
  INSERT INTO mitglied (name, anschrift, eintritt) VALUES
    ('Ada Berg', 'Hauptstr. 3', '2026-01-10'), ('Ben Roth', 'Am Markt 1', '2026-02-01');`;

{
  const d = await neu();
  const v = (await d.pg.query('SELECT version() AS v')).rows[0].v;
  const l = d.lite.prepare('SELECT sqlite_version() AS v').get().v;
  melde(`${v.split(' ').slice(0, 2).join(' ')}, SQLite ${l}`);
  await d.zu();
}

// B1: gleiche Angaben, verschiedene Entitäten
{
  const d = await neu(schema);
  await d.alle(async (db) => {
    await db.exec(`INSERT INTO mitglied (name, anschrift, eintritt) VALUES
      ('Ada Berg', 'Hauptstr. 3', '2026-01-10'), ('Ada Berg', 'Hauptstr. 3', '2026-01-10')`);
    assert.equal(await zahl(db, 'SELECT count(*) FROM mitglied'), 2);
    assert.equal(await zahl(db, 'SELECT count(DISTINCT mitglied_id) FROM mitglied'), 2);
    assert.equal(await zahl(db, `SELECT count(*) FROM (SELECT DISTINCT name, anschrift, eintritt
      FROM mitglied) AS x`), 1);
  });
  ok('B1', 'zwei Mitglieder mit gleichen Angaben unterscheidet nur die Nummer');
  await d.zu();
}

// B2: Rolle als Teil des Schlüssels
{
  const d = await neu(schema + grund);
  await d.alle(async (db) => {
    await db.exec(`CREATE TABLE nur_paar (werk_id int, person_id int, rolle text,
      PRIMARY KEY (werk_id, person_id))`);
    await db.exec(`INSERT INTO nur_paar VALUES (1, 1, 'Autorin')`);
    await lehntAb(db, `INSERT INTO nur_paar VALUES (1, 1, 'Illustratorin')`, DOPPELT);
    await db.exec(`INSERT INTO werk_person VALUES (1, 1, 'Autorin'), (1, 1, 'Illustratorin'),
      (2, 1, 'Uebersetzerin')`);
    await lehntAb(db, `INSERT INTO werk_person VALUES (1, 1, 'Autorin')`, DOPPELT);
    await lehntAb(db, `INSERT INTO werk_person VALUES (1, 99, 'Autorin')`, FREMD);
    assert.equal(await zahl(db, 'SELECT count(*) FROM werk_person'), 3);
  });
  ok('B2', 'Schlüssel nur aus Werk und Person weist die zweite Rolle ab, mit Rolle nicht');
  await d.zu();
}

// B3: rekursive Beziehung Übersetzung -> Vorlage
{
  const d = await neu(schema + listing('lst:k04-original'));
  await d.alle(async (db) => {
    await db.exec(`INSERT INTO werk (titel) VALUES ('Der Garten')`);
    await db.exec(`INSERT INTO werk (titel, original_id) VALUES ('The Garden', 1), ('Le Jardin', 1)`);
    assert.equal(await zahl(db, 'SELECT count(*) FROM werk WHERE original_id = 1'), 2);
    await lehntAb(db, `INSERT INTO werk (titel, original_id) VALUES ('Ohne Vorlage', 99)`, FREMD);
  });
  await d.zu();
  ok('B3', 'zwei Übersetzungen eines Originals; Vorlage ohne zugehöriges Werk abgewiesen');
}

// B4: CHECK sieht nur die eigene Zeile
{
  const d = await neu(schema + listing('lst:k04-original'));
  await d.alle(async (db) => {
    await db.exec(`INSERT INTO werk (titel) VALUES ('A'), ('B')`);
    await lehntAb(db, 'UPDATE werk SET original_id = 1 WHERE werk_id = 1', /check constraint|CHECK constraint/);
    await db.exec('UPDATE werk SET original_id = 2 WHERE werk_id = 1');
    await db.exec('UPDATE werk SET original_id = 1 WHERE werk_id = 2');
    assert.equal(await zahl(db, 'SELECT count(original_id) FROM werk'), 2);
  });
  await d.zu();
  ok('B4', 'Selbstbezug abgewiesen, gegenseitiger Bezug zweier Werke angenommen');
}

// B5: drei Paarlisten ergeben mehr als die erfassten Dreiergruppen
{
  const d = await neu();
  await d.alle(async (db) => {
    await db.exec('CREATE TABLE m (person text, werk text, rolle text)');
    await db.exec(`INSERT INTO m VALUES ('Lind','Garten','Text'), ('Lind','Insel','Bild'), ('Roth','Garten','Bild')`);
    const verbund = `SELECT pw.person, pw.werk, wr.rolle
      FROM (SELECT DISTINCT person, werk FROM m) pw
      JOIN (SELECT DISTINCT werk, rolle FROM m) wr ON wr.werk = pw.werk
      JOIN (SELECT DISTINCT person, rolle FROM m) pr ON pr.person = pw.person AND pr.rolle = wr.rolle`;
    assert.equal((await db.zeilen(verbund)).length, 4);
    const fremd = await db.zeilen(`${verbund} EXCEPT SELECT person, werk, rolle FROM m`);
    assert.deepEqual(fremd.map((z) => [z.person, z.werk, z.rolle]), [['Lind', 'Garten', 'Bild']]);
  });
  await d.zu();
  ok('B5', 'Verbund der drei Paarlisten liefert vier Zeilen, eine davon nie erfasst');
}

// B6: Attribut am Exemplar verliert den Verlauf
{
  const d = await neu();
  await d.alle(async (db) => {
    await db.exec(`CREATE TABLE exemplar_flach (signatur text PRIMARY KEY, verliehen_an text);
      INSERT INTO exemplar_flach VALUES ('G-1', 'Ada Berg');
      UPDATE exemplar_flach SET verliehen_an = 'Ben Roth' WHERE signatur = 'G-1';`);
    assert.equal(await zahl(db, 'SELECT count(*) FROM exemplar_flach'), 1);
    assert.equal(await zahl(db, `SELECT count(*) FROM exemplar_flach WHERE verliehen_an = 'Ada Berg'`), 0);
  });
  ok('B6', 'nach der zweiten Ausleihe ist die erste am Exemplar nicht mehr zu finden');
  await d.zu();
}

// B7: Paar als Schlüssel gegen eigene Nummer
{
  const d = await neu(schema + grund);
  await d.alle(async (db) => {
    await db.exec(`CREATE TABLE paar_leihe (exemplar_id int, mitglied_id int, von date,
      PRIMARY KEY (exemplar_id, mitglied_id))`);
    await db.exec(`INSERT INTO paar_leihe VALUES (1, 1, '2026-10-01')`);
    await lehntAb(db, `INSERT INTO paar_leihe VALUES (1, 1, '2026-11-05')`, DOPPELT);
    await db.exec(`INSERT INTO ausleihe (exemplar_id, mitglied_id, von, faellig, rueckgabe) VALUES
      (1, 1, '2026-10-01', '2026-10-29', '2026-10-15'), (1, 1, '2026-11-05', '2026-12-03', NULL)`);
    assert.equal(await zahl(db, 'SELECT count(*) FROM ausleihe'), 2);
  });
  ok('B7', 'Paar als Schlüssel weist die zweite Ausleihe ab, eigene Nummer nimmt sie an');
  await d.zu();
}

// B8: halboffene Zeiträume (nur PostgreSQL, SQLite hat keine Bereichstypen)
{
  const d = await neu();
  const z = (await d.postgres.zeilen(`SELECT
    daterange('2026-10-01', '2026-10-15', '[)') && daterange('2026-10-15', '2026-10-29', '[)') AS offen,
    daterange('2026-10-01', '2026-10-15', '[]') && daterange('2026-10-15', '2026-10-29', '[]') AS zu,
    daterange('2026-10-01', '2026-10-15', '[)') -|- daterange('2026-10-15', '2026-10-29', '[)') AS an`))[0];
  assert.deepEqual([z.offen, z.zu, z.an], [false, true, true]);
  const n = (await d.postgres.zeilen(`SELECT daterange('2026-10-01', '2026-10-15', '[]')::text AS norm`))[0];
  assert.equal(n.norm, '[2026-10-01,2026-10-16)');
  ok('B8', 'halboffen: kein Überschneiden, aber angrenzend; geschlossen: Überschneidung; Normalform halboffen (PostgreSQL)');
  await d.zu();
}

// B9: keine systemgeführte Zeit, auch nicht in der vollen Standardschreibweise
{
  const d = await neu();
  const versuche = [
    'CREATE TABLE t (a int) WITH SYSTEM VERSIONING',
    `CREATE TABLE t (a int,
       s timestamptz GENERATED ALWAYS AS ROW START,
       e timestamptz GENERATED ALWAYS AS ROW END,
       PERIOD FOR SYSTEM_TIME (s, e)) WITH SYSTEM VERSIONING`,
  ];
  for (const sql of versuche) {
    await assert.rejects(d.pg.exec(sql), (f) => {
      melde(`   PostgreSQL: ${f.message}`);
      return /syntax error/.test(f.message);
    });
  }
  ok('B9', 'Systemzeit nach Standardschreibweise wird von PostgreSQL nicht verstanden');
  await d.zu();
}

// B10: 1:1 braucht UNIQUE
{
  const d = await neu(schema + grund);
  await d.alle(async (db) => {
    await db.exec(`CREATE TABLE ausweis_a (nr text PRIMARY KEY,
        mitglied_id int NOT NULL REFERENCES mitglied(mitglied_id));
      CREATE TABLE ausweis_b (nr text PRIMARY KEY,
        mitglied_id int NOT NULL UNIQUE REFERENCES mitglied(mitglied_id));
      INSERT INTO ausweis_a VALUES ('A-1', 1), ('A-2', 1);
      INSERT INTO ausweis_b VALUES ('A-1', 1);`);
    await lehntAb(db, `INSERT INTO ausweis_b VALUES ('A-2', 1)`, DOPPELT);
    assert.equal(await zahl(db, 'SELECT count(*) FROM ausweis_a WHERE mitglied_id = 1'), 2);
  });
  ok('B10', 'ohne UNIQUE zwei Ausweise je Mitglied, mit UNIQUE nur einer');
  await d.zu();
}

// B11: Pflicht braucht NOT NULL
{
  const d = await neu(schema + grund);
  await d.alle(async (db) => {
    await db.exec(`CREATE TABLE lose (werk_id int REFERENCES werk(werk_id), signatur text);
      INSERT INTO lose VALUES (NULL, 'X-1');`);
    assert.equal(await zahl(db, 'SELECT count(*) FROM lose'), 1);
    await lehntAb(db, `INSERT INTO exemplar (werk_id, signatur) VALUES (NULL, 'X-1')`, LEER);
    await lehntAb(db, `INSERT INTO exemplar (werk_id, signatur) VALUES (99, 'X-2')`, FREMD);
  });
  ok('B11', 'Exemplar ohne Werk: ohne NOT NULL angenommen, mit NOT NULL abgewiesen');
  await d.zu();
}

// Primär-, Fremd- und Eindeutigkeitsschlüssel je Tabelle (PostgreSQL)
const schluessel = (bedingung) => `SELECT conrelid::regclass::text AS tabelle, pg_get_constraintdef(oid) AS regel
  FROM pg_constraint WHERE connamespace = 'public'::regnamespace AND contype IN ('p', 'f', 'u')
  AND conrelid::regclass::text ${bedingung} ORDER BY 1, 2`;

// B12: Listings anlegen, zählen, mit dem Zielschema vergleichen
{
  const d = await neu(schema);
  const tabellen = await zahl(d.postgres, `SELECT count(*) FROM information_schema.tables
    WHERE table_schema = 'public'`);
  const fks = await zahl(d.postgres, `SELECT count(*) FROM information_schema.table_constraints
    WHERE table_schema = 'public' AND constraint_type = 'FOREIGN KEY'`);
  assert.deepEqual([tabellen, fks], [7, 6]);
  const spalten = `SELECT table_name || '.' || column_name || ' ' || data_type || ' ' || is_nullable AS s
    FROM information_schema.columns WHERE table_schema = 'public' AND table_name <> 'vormerkung'`;
  const ziel = await neu();
  await ziel.pg.exec(lies('buecherei.sql'));
  const liste = async (db, sql) => (await db.zeilen(sql)).map((z) => Object.values(z)[0]).sort();
  // Jede Spalte der Vorstufe steht gleich im Zielschema; dort kommen genau vier hinzu.
  const sv = await liste(d.postgres, spalten);
  const sz = await liste(ziel.postgres, spalten);
  assert.deepEqual(sv.filter((s) => !sz.includes(s)), []);
  assert.deepEqual(sz.filter((s) => !sv.includes(s)).map((s) => s.split(' ')[0]),
    ['ausleihe.belegt', 'ausleihe.praesenz', 'exemplar.praesenz', 'mitglied.sperrversion']);
  // Primär- und Eindeutigkeitsschlüssel der Vorstufe stehen alle im Zielschema.
  const pu = `SELECT conrelid::regclass::text || ' ' || pg_get_constraintdef(oid) FROM pg_constraint
    WHERE connamespace = 'public'::regnamespace AND contype IN ('p', 'u')
    AND conrelid::regclass::text <> 'vormerkung'`;
  const kz = await liste(ziel.postgres, pu);
  assert.deepEqual((await liste(d.postgres, pu)).filter((k) => !kz.includes(k)), []);
  // Verweise: dieselben Paare von Tabellen (R4 verweist über zwei Spalten statt über eine).
  const paare = `SELECT DISTINCT conrelid::regclass::text || ' > ' || confrelid::regclass::text
    FROM pg_constraint WHERE connamespace = 'public'::regnamespace AND contype = 'f'
    AND conrelid::regclass::text <> 'vormerkung'`;
  assert.deepEqual(await liste(d.postgres, paare), await liste(ziel.postgres, paare));
  // Zusätze des Zielschemas: Prüfbedingungen, Teilindex, zwei Trigger, eine Ausschlussregel.
  const art = (a) => `SELECT count(*) FROM pg_constraint
    WHERE connamespace = 'public'::regnamespace AND contype = '${a}'`;
  assert.equal(await zahl(d.postgres, art('c')), 0);
  const pruef = await zahl(ziel.postgres, art('c'));
  assert.ok(pruef >= 8, `Prüfbedingungen im Zielschema: ${pruef}`);
  assert.equal(await zahl(ziel.postgres, `SELECT count(*) FROM pg_indexes
    WHERE indexname = 'eine_offene_ausleihe' AND indexdef LIKE '%UNIQUE%WHERE (rueckgabe IS NULL)'`), 1);
  const trigger = await liste(ziel.postgres, `SELECT tgrelid::regclass::text || '.' || tgname
    FROM pg_trigger WHERE NOT tgisinternal`);
  assert.equal(trigger.length, 2);
  assert.ok(trigger.every((t) => t.startsWith('ausleihe.')));
  assert.equal(await zahl(ziel.postgres, art('x')), 1);
  assert.equal(await zahl(ziel.postgres, `SELECT count(*) FROM pg_constraint WHERE contype = 'f'
    AND conrelid = 'ausleihe'::regclass AND array_length(conkey, 1) = 2`), 1);
  assert.equal(await zahl(ziel.postgres, `SELECT count(*) FROM information_schema.tables
    WHERE table_schema = 'public'`), 8);
  assert.equal(await zahl(d.sqlite, `SELECT count(*) FROM sqlite_master WHERE type = 'table'`), 7);
  // die im Text genannten Formregeln greifen im Zielschema
  const abgelehnt = (s) => assert.rejects(ziel.pg.exec(s), (f) => f.code === '23514');
  await ziel.pg.exec(grund);
  await abgelehnt("INSERT INTO werk (titel, isbn) VALUES ('x', '1234567890123')");
  await abgelehnt("INSERT INTO mitglied (name, anschrift, eintritt) VALUES (' ', 'x', '2027-01-04')");
  await ziel.pg.exec(`INSERT INTO ausleihe (exemplar_id, mitglied_id, von, faellig)
    VALUES (1, 1, '2027-01-04', '2027-02-01')`);
  await abgelehnt(`INSERT INTO gebuehr (ausleihe_id, betrag, entstanden, bezahlt)
    VALUES (1, 2.50, '2027-02-02', '2027-02-01')`);
  melde(`   Zielschema: ${pruef} Prüfbedingungen, Trigger ${trigger.join(', ')}, 1 Ausschlussregel`);
  ok('B12', '7 Tabellen, 6 Fremdschlüssel; im Zielschema dieselben Spalten und Schlüssel, dazu praesenz, belegt und die Regeln aus Kapitel 7');
  await d.zu();
  await ziel.zu();
}

// B13: Löschen eines Mitglieds mit Ausleihen
{
  const d = await neu(schema + grund);
  await d.alle(async (db) => {
    await db.exec(`INSERT INTO ausleihe (exemplar_id, mitglied_id, von, faellig, rueckgabe) VALUES
      (1, 1, '2026-10-01', '2026-10-29', '2026-10-15')`);
    await lehntAb(db, 'DELETE FROM mitglied WHERE mitglied_id = 1', FREMD);
    await db.exec('DELETE FROM mitglied WHERE mitglied_id = 2');
    assert.equal(await zahl(db, 'SELECT count(*) FROM mitglied'), 1);
  });
  ok('B13', 'Mitglied mit zurückgegebener Ausleihe ist nicht löschbar, ohne Ausleihe schon');
  await d.zu();
}

// B14: kein Index auf der verweisenden Spalte
{
  const d = await neu(schema);
  const z = await d.postgres.zeilen(`SELECT indexname FROM pg_indexes WHERE tablename = 'ausleihe'`);
  assert.deepEqual(z.map((x) => x.indexname), ['ausleihe_pkey']);
  ok('B14', 'PostgreSQL legt für ausleihe nur ausleihe_pkey an');
  await d.zu();
}

// B15: Werk ohne Exemplar
{
  const d = await neu(schema + grund);
  await d.alle(async (db) => {
    const z = await db.zeilen(`SELECT titel FROM werk w WHERE NOT EXISTS
      (SELECT 1 FROM exemplar e WHERE e.werk_id = w.werk_id)`);
    assert.deepEqual(z, [{ titel: 'Das Meer' }]);
  });
  ok('B15', 'ein Werk ohne Exemplar wird angenommen und per Abfrage gefunden');
  await d.zu();
}

// B16: Listing verfügbare Exemplare
{
  const d = await neu(schema + grund);
  await d.alle(async (db) => {
    const frei = async () => (await db.zeilen(listing('lst:k04-frei'))).map((z) => z.signatur);
    assert.deepEqual(await frei(), ['G-1', 'G-2']);
    await db.exec(`INSERT INTO ausleihe (exemplar_id, mitglied_id, von, faellig) VALUES
      (1, 1, '2026-11-05', '2026-12-03')`);
    assert.deepEqual(await frei(), ['G-2']);
    await db.exec(`UPDATE ausleihe SET rueckgabe = '2026-11-12'`);
    assert.deepEqual(await frei(), ['G-1', 'G-2']);
  });
  ok('B16', 'verfügbare Exemplare folgen allein aus den Ausleihen');
  await d.zu();
}

// B22: im Zielschema erscheinen Präsenzexemplare in der Liste, mit NOT e.praesenz nicht mehr
{
  const ziel = await neu();
  await ziel.pg.exec(lies('buecherei.sql') + grund
    + "INSERT INTO exemplar (werk_id, signatur, praesenz) VALUES (1, 'G-P', true);");
  const frei = listing('lst:k04-frei');
  const signaturen = async (sql) => (await ziel.postgres.zeilen(sql)).map((z) => z.signatur);
  assert.deepEqual(await signaturen(frei), ['G-1', 'G-2', 'G-P']);
  const ausleihbar = frei.replace('ORDER BY', 'AND NOT e.praesenz\nORDER BY');
  assert.notEqual(ausleihbar, frei);
  assert.deepEqual(await signaturen(ausleihbar), ['G-1', 'G-2']);
  ok('B22', 'Zielschema: Präsenzexemplar G-P gilt als verfügbar, mit AND NOT e.praesenz nicht');
  await ziel.zu();
}

// B17, B18: Vormerkung
{
  const d = await neu(schema + listing('lst:k04-vormerkung') + grund);
  await d.alle(async (db) => {
    assert.equal(await zahl(db, 'SELECT count(*) FROM vormerkung'), 0);
    await db.exec(`INSERT INTO vormerkung (werk_id, mitglied_id) VALUES (1, 1), (1, 2), (2, 1)`);
    await lehntAb(db, 'INSERT INTO vormerkung (werk_id, mitglied_id) VALUES (1, 1)', DOPPELT);
    assert.equal(await zahl(db, 'SELECT count(*) FROM vormerkung WHERE erfasst IS NOT NULL'), 3);
  });
  assert.equal(await zahl(d.postgres, `SELECT count(*) FROM information_schema.tables
    WHERE table_schema = 'public'`), 8);
  const ziel = await neu();
  await ziel.pg.exec(lies('buecherei.sql'));
  const vm = `SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns
    WHERE table_name = 'vormerkung' ORDER BY ordinal_position`;
  assert.deepEqual(await d.postgres.zeilen(vm), await ziel.postgres.zeilen(vm));
  assert.deepEqual(await d.postgres.zeilen(schluessel("= 'vormerkung'")),
    await ziel.postgres.zeilen(schluessel("= 'vormerkung'")));
  await ziel.zu();
  ok('B17', 'achte Tabelle wie im Zielschema; zweite Vormerkung desselben Werks durch dasselbe Mitglied abgewiesen');
  await d.alle(async (db) => {
    await db.exec(`ALTER TABLE vormerkung ADD COLUMN erledigt date;
      UPDATE vormerkung SET erledigt = '2026-11-01' WHERE werk_id = 1 AND mitglied_id = 1;`);
    await lehntAb(db, 'INSERT INTO vormerkung (werk_id, mitglied_id) VALUES (1, 1)', DOPPELT);
  });
  ok('B18', 'auch nach Erledigung bleibt die erneute Vormerkung gesperrt');
  await d.zu();
}

// B19: 1:1 mit freiwilliger Teilnahme
{
  const d = await neu();
  await d.alle(async (db) => {
    await db.exec(`CREATE TABLE platz (platz_id int PRIMARY KEY);
      CREATE TABLE ex (signatur text PRIMARY KEY, platz_id int UNIQUE REFERENCES platz(platz_id));
      INSERT INTO platz VALUES (1);
      INSERT INTO ex VALUES ('G-1', 1), ('G-2', NULL), ('G-3', NULL);`);
    await lehntAb(db, `INSERT INTO ex VALUES ('G-4', 1)`, DOPPELT);
    assert.equal(await zahl(db, 'SELECT count(*) FROM ex WHERE platz_id IS NULL'), 2);
  });
  await d.postgres.exec(`CREATE TABLE ex_streng (signatur text PRIMARY KEY,
      platz_id int UNIQUE NULLS NOT DISTINCT);
    INSERT INTO ex_streng VALUES ('G-1', NULL);`);
  await lehntAb(d.postgres, `INSERT INTO ex_streng VALUES ('G-2', NULL)`, DOPPELT);
  ok('B19', 'UNIQUE: ein Platz nur einmal belegt, mehrfach NULL erlaubt; NULLS NOT DISTINCT nur einmal (PostgreSQL)');
  await d.zu();
}

// B20: n:m Werk und Schlagwort
{
  const d = await neu(schema + grund);
  await d.alle(async (db) => {
    await db.exec(`CREATE TABLE schlagwort (schlagwort_id int PRIMARY KEY, wort text NOT NULL);
      CREATE TABLE werk_schlagwort (werk_id int NOT NULL REFERENCES werk(werk_id),
        schlagwort_id int NOT NULL REFERENCES schlagwort(schlagwort_id),
        PRIMARY KEY (werk_id, schlagwort_id));
      INSERT INTO schlagwort VALUES (1, 'Natur'), (2, 'Reise');
      INSERT INTO werk_schlagwort VALUES (1, 1), (1, 2), (2, 1);`);
    await lehntAb(db, 'INSERT INTO werk_schlagwort VALUES (1, 1)', DOPPELT);
    assert.equal(await zahl(db, 'SELECT count(*) FROM werk_schlagwort WHERE werk_id = 1'), 2);
    assert.equal(await zahl(db, 'SELECT count(*) FROM werk_schlagwort WHERE schlagwort_id = 1'), 2);
  });
  ok('B20', 'n:m: mehrere Wörter je Werk und mehrere Werke je Wort');
  await d.zu();
}

// B21: schwache Entität
{
  const d = await neu(schema + grund);
  await d.alle(async (db) => {
    await db.exec(`CREATE TABLE band (werk_id int NOT NULL REFERENCES werk(werk_id),
        nr int NOT NULL, PRIMARY KEY (werk_id, nr));
      INSERT INTO band VALUES (1, 1), (1, 2), (2, 1);`);
    await lehntAb(db, 'INSERT INTO band VALUES (1, 1)', DOPPELT);
    assert.equal(await zahl(db, 'SELECT count(*) FROM band WHERE nr = 1'), 2);
  });
  ok('B21', 'Bandnummer 1 je Werk einmal, bei verschiedenen Werken mehrfach');
  await d.zu();
}

// B23: Attribut-Wert-Paare nehmen an, was eigene Spalten abweisen
{
  const d = await neu(schema + grund);
  await d.alle(async (db) => {
    await db.exec(`CREATE TABLE werk_merkmal (werk_id int NOT NULL REFERENCES werk(werk_id),
      merkmal text NOT NULL, wert text NOT NULL, PRIMARY KEY (werk_id, merkmal))`);
    // falscher Typ, vertipptes Merkmal, kein Titel: alles angenommen
    await db.exec(`INSERT INTO werk_merkmal VALUES (1, 'jahr', 'neunzehnhundert'),
      (1, 'jhar', '1998')`);
    assert.equal(await zahl(db, 'SELECT count(*) FROM werk_merkmal'), 2);
    assert.equal(await zahl(db, "SELECT count(*) FROM werk_merkmal WHERE merkmal = 'titel'"), 0);
    // wieder eine Zeile je Werk mit Spalten: die Paare müssen zusammengesetzt werden
    const z = await db.zeilen(`SELECT werk_id,
        max(CASE WHEN merkmal = 'jahr' THEN wert END) AS jahr,
        max(CASE WHEN merkmal = 'titel' THEN wert END) AS titel
      FROM werk_merkmal GROUP BY werk_id`);
    assert.deepEqual(z, [{ werk_id: 1, jahr: 'neunzehnhundert', titel: null }]);
    await lehntAb(db, 'INSERT INTO werk (jahr) VALUES (1998)', LEER);
  });
  // eigene Spalte jahr int: PostgreSQL weist den Text ab (SQLite ohne STRICT nähme ihn an)
  await lehntAb(d.postgres, "INSERT INTO werk (titel, jahr) VALUES ('x', 'neunzehnhundert')",
    /invalid input syntax/);
  await d.sqlite.exec("INSERT INTO werk (titel, jahr) VALUES ('x', 'neunzehnhundert')");
  ok('B23', 'EAV: Text als Jahr, vertipptes Merkmal und fehlender Titel angenommen; Spalten weisen ab (PostgreSQL)');
  await d.zu();
}

// B24: polymorpher Verweis gegen zwei Fremdschlüssel mit CHECK
{
  const d = await neu(schema + listing('lst:k04-notiz') + grund);
  await d.alle(async (db) => {
    await db.exec(`CREATE TABLE notiz_lose (ziel_art text NOT NULL, ziel_id int NOT NULL,
      inhalt text NOT NULL)`);
    await db.exec("INSERT INTO notiz_lose VALUES ('werk', 99, 'Verweis ins Leere')");
    assert.equal(await zahl(db, 'SELECT count(*) FROM notiz_lose'), 1);
    await db.exec(`INSERT INTO notiz (werk_id, inhalt) VALUES (1, 'a');
      INSERT INTO notiz (exemplar_id, inhalt) VALUES (2, 'b');`);
    const CHECK = /check constraint|CHECK constraint/;
    await lehntAb(db, "INSERT INTO notiz (inhalt) VALUES ('ohne Ziel')", CHECK);
    await lehntAb(db, "INSERT INTO notiz (werk_id, exemplar_id, inhalt) VALUES (1, 1, 'beide')", CHECK);
    await lehntAb(db, "INSERT INTO notiz (werk_id, inhalt) VALUES (99, 'leer')", FREMD);
    await lehntAb(db, "INSERT INTO notiz (exemplar_id, inhalt) VALUES (99, 'leer')", FREMD);
    assert.equal(await zahl(db, 'SELECT count(*) FROM notiz'), 2);
  });
  ok('B24', 'polymorpher Verweis ins Leere angenommen; zwei Fremdschlüssel mit CHECK weisen ab; Listing ausgeführt');
  await d.zu();
}

// Das Protokoll schreibt das Startprogramm alle-pruefungen.mjs (kapitel-NN-ausgabe.txt).
