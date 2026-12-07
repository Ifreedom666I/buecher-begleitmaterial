// Prüfprogramm zu Kapitel 6 (Normalisierung). Aufruf im Ordner manuskript:
//   node pruefprogramme/kapitel-06.mjs
// Läuft mit PostgreSQL (PGlite) und mit SQLite (node:sqlite).
// Alle Personen, Anschriften und Beträge sind erfunden.
// Prüfungen D1 bis D26; D22 und D23 sowie der Mengenvergleich mit Vielfachheit in
// gleich() seit der Korrektur, D24 bis D26 seit der Kapitelprüfung vom 5.12.2026.
// Die Listings k06-1nf, k06-zaehler und k06-beide liest das Programm wörtlich aus
// kapitel-06.tex und führt sie aus.
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';

const { PGlite } = await (await import('./umgebung.mjs')).ladePGlite();
const pg = await PGlite.create();
const lite = new DatabaseSync(':memory:');

const postgres = {
  name: 'PostgreSQL',
  exec: (s) => pg.exec(s),
  zeilen: async (s) => (await pg.query(s)).rows,
};
const sqlite = {
  name: 'SQLite',
  exec: async (s) => lite.exec(s),
  zeilen: async (s) => lite.prepare(s).all().map((z) => ({ ...z })),
};
lite.exec('PRAGMA foreign_keys = ON');
const alle = async (tat) => {
  for (const db of [postgres, sqlite]) await tat(db);
};
const eine = async (db, sql) =>
  Number(Object.values((await db.zeilen(sql))[0])[0]);
const ok = (nr, text) => console.log(`${nr} bestanden: ${text}`);

const tex = (await import('./umgebung.mjs')).kapitelText(6).replace(/\r\n/g, '\n');
const listing = (name) => {
  const m = tex.match(new RegExp(
    `label=\\{lst:${name}\\}[^\\n]*\\n([\\s\\S]*?)\\\\end\\{lstlisting\\}`));
  assert.ok(m, `Listing ${name} fehlt`);
  return m[1];
};

const pgv = (await pg.query('SELECT version() AS v')).rows[0].v;
const lv = lite.prepare('SELECT sqlite_version() AS v').get().v;
console.log(`${pgv.split(' ').slice(0, 2).join(' ')}, SQLite ${lv}`);

// ---- Abhängigkeiten rechnen (ohne Datenbank) ---------------------------
const woerter = (s) => s.split(' ').filter(Boolean);
const abh = (...zeilen) => zeilen.map((z) => {
  const [links, rechts] = z.split('->');
  return [woerter(links), woerter(rechts)];
});
const teil = (a, b) => a.every((x) => b.includes(x));
const huelle = (x, F) => {
  const h = new Set(x);
  let neu = true;
  while (neu) {
    neu = false;
    for (const [l, r] of F) {
      if (l.every((a) => h.has(a))) {
        for (const a of r) if (!h.has(a)) { h.add(a); neu = true; }
      }
    }
  }
  return [...h];
};
const mengen = (R) => R.reduce((m, a) => m.concat(m.map((t) => [...t, a])), [[]]);
const schluessel = (R, F) => mengen(R)
  .sort((a, b) => a.length - b.length)
  .reduce((k, x) => (teil(R, huelle(x, F)) && !k.some((s) => teil(s, x))
    ? [...k, x] : k), []);
// Höchste Normalform (2NF, 3NF, BCNF) einer Relation, die schon in 1NF ist.
const normalform = (R, F) => {
  const K = schluessel(R, F);
  const prim = (a) => K.some((k) => k.includes(a));
  let zwei = true; let drei = true; let bc = true;
  for (const x of mengen(R)) {
    const super_ = teil(R, huelle(x, F));
    for (const a of huelle(x, F).filter((b) => R.includes(b) && !x.includes(b))) {
      if (!super_) bc = false;
      if (!super_ && !prim(a)) drei = false;
      if (!prim(a) && K.some((k) => x.length < k.length && teil(x, k))) zwei = false;
    }
  }
  if (!zwei) return '1NF';
  if (!drei) return '2NF';
  return bc ? 'BCNF' : '3NF';
};
const sortiert = (K) => K.map((k) => [...k].sort().join(' ')).sort();

// D1: Daten können eine Abhängigkeit widerlegen, aber nicht beweisen.
const verletzt = (links, rechts) => `SELECT count(*) AS n FROM
  (SELECT ${links} FROM bestand GROUP BY ${links}
   HAVING count(DISTINCT ${rechts}) > 1) x`;
await alle(async (db) => {
  await db.exec(`CREATE TABLE bestand (signatur text, werk_id int, titel text);
    INSERT INTO bestand VALUES ('R-1', 1, 'Der Garten'),
      ('R-2', 1, 'Der Garten'), ('R-3', 2, 'Das Meer');`);
  assert.equal(await eine(db, verletzt('werk_id', 'titel')), 0);
  assert.equal(await eine(db, verletzt('titel', 'werk_id')), 0);
  await db.exec(`INSERT INTO bestand VALUES ('R-4', 3, 'Das Meer')`);
  assert.equal(await eine(db, verletzt('werk_id', 'titel')), 0);
  assert.equal(await eine(db, verletzt('titel', 'werk_id')), 1);
  await db.exec('DROP TABLE bestand');
});
ok('D1', 'titel -> werk_id galt nur, bis ein zweites Werk gleich hieß');

// D2: Hüllen, Schlüssel und Normalformen aller Beispiele des Kapitels
const wp = ['werk_id', 'person_id', 'rolle', 'titel'];
const Fwp = abh('werk_id -> titel');
assert.deepEqual(huelle(['werk_id'], Fwp).sort(), ['titel', 'werk_id']);
assert.deepEqual(sortiert(schluessel(wp, Fwp)), ['person_id rolle werk_id']);
assert.equal(normalform(wp, Fwp), '1NF');
assert.equal(normalform(['werk_id', 'titel'], Fwp), 'BCNF');
assert.equal(normalform(['werk_id', 'person_id', 'rolle'], []), 'BCNF');

const m = ['mitglied_id', 'name', 'strasse', 'plz', 'ort'];
const Fm = abh('mitglied_id -> name strasse plz', 'plz -> ort');
assert.deepEqual(sortiert(schluessel(m, Fm)), ['mitglied_id']);
assert.equal(normalform(m, Fm), '2NF');
assert.equal(normalform(['mitglied_id', 'name', 'strasse', 'plz'], Fm), 'BCNF');
assert.equal(normalform(['plz', 'ort'], Fm), 'BCNF');

const bt = ['mitglied_id', 'gebiet', 'beraterin'];
const Fbt = abh('mitglied_id gebiet -> beraterin', 'beraterin -> gebiet');
assert.deepEqual(sortiert(schluessel(bt, Fbt)),
  ['beraterin mitglied_id', 'gebiet mitglied_id']);
assert.equal(normalform(bt, Fbt), '3NF');
assert.equal(normalform(['beraterin', 'gebiet'], Fbt), 'BCNF');
assert.equal(normalform(['mitglied_id', 'beraterin'], Fbt), 'BCNF');
ok('D2', 'Hülle, Schlüssel und Normalform aller Beispiele nachgerechnet');

// D3 und D4: mehrere Autoren in einer Textspalte
await alle(async (db) => {
  await db.exec(`CREATE TABLE werk_liste
      (werk_id int PRIMARY KEY, titel text, autoren text);
    INSERT INTO werk_liste VALUES
      (1, 'Der Garten', 'Mia Sommer, Jonas Weber'),
      (2, 'Das Meer',   'Jonas Weber'),
      (3, 'Nordlicht',  'Pia Webermann');`);
  assert.equal(await eine(db, `SELECT count(*) FROM werk_liste
    WHERE autoren = 'Jonas Weber'`), 1);
  assert.equal(await eine(db, `SELECT count(*) FROM werk_liste
    WHERE autoren LIKE '%Weber%'`), 3);
  assert.equal(await eine(db,
    'SELECT count(DISTINCT autoren) FROM werk_liste'), 3);
});
ok('D3', 'Gleichheit findet 1 statt 2 Werke, LIKE %Weber% findet 3');

await alle(async (db) => {
  // selbst mit Eindeutigkeitsregel auf der Spalte bleibt der Inhalt ungeprüft
  await db.exec('CREATE UNIQUE INDEX autoren_eindeutig ON werk_liste (autoren)');
  await db.exec(`INSERT INTO werk_liste VALUES
    (4, 'Doppelt', 'Jonas Weber, Jonas Weber,, J. Weber')`);
  assert.equal(await eine(db, 'SELECT count(*) FROM werk_liste'), 4);
  await db.exec(`DELETE FROM werk_liste WHERE werk_id = 4;
    DROP INDEX autoren_eindeutig`);
});
ok('D4', 'trotz UNIQUE: Doppelte, Leeres und zweite Schreibweise im Text angenommen');

// D5: Zerlegung in eine Zeile je Werk und Autor. PostgreSQL führt das Listing wörtlich
// aus; SQLite hat string_to_table nicht und bekommt dieselbe Tabelle mit den Zeilen.
await postgres.exec(listing('k06-1nf'));
await sqlite.exec(listing('k06-1nf').split(';')[0]);
await sqlite.exec(`INSERT INTO werk_autor VALUES (1,'Mia Sommer'),
  (1,'Jonas Weber'), (2,'Jonas Weber'), (3,'Pia Webermann')`);
await alle(async (db) => {
  assert.equal(await eine(db, 'SELECT count(*) FROM werk_autor'), 4);
  assert.equal(await eine(db, `SELECT count(*) FROM werk_autor
    WHERE autor = 'Jonas Weber'`), 2);
  await assert.rejects(async () => db.exec(
    `INSERT INTO werk_autor VALUES (1, 'Jonas Weber')`), /duplicate|UNIQUE/);
  await db.exec('DROP TABLE werk_autor; DROP TABLE werk_liste');
});
ok('D5', 'eine Zeile je Autor: 2 Treffer, doppelte Zuordnung abgelehnt; Listing ausgeführt');

// D6 bis D8: Titel in werk_person (2NF verletzt)
const wpNeu = async (db) => db.exec(`
  DROP TABLE IF EXISTS werk_person_alt;
  CREATE TABLE werk_person_alt (
    werk_id int NOT NULL, person_id int NOT NULL, rolle text NOT NULL,
    titel text NOT NULL,
    PRIMARY KEY (werk_id, person_id, rolle));
  INSERT INTO werk_person_alt VALUES
    (1, 11, 'Text', 'Der Gaten'), (1, 12, 'Bild', 'Der Gaten'),
    (2, 12, 'Text', 'Das Meer');`);
await alle(async (db) => {
  await wpNeu(db);
  await db.exec(`UPDATE werk_person_alt SET titel = 'Der Garten'
    WHERE werk_id = 1 AND person_id = 11`);
  assert.equal(await eine(db, `SELECT count(DISTINCT titel)
    FROM werk_person_alt WHERE werk_id = 1`), 2);
});
ok('D6', 'Korrektur in einer Zeile: Werk 1 hat zwei Titel');
await alle(async (db) => {
  await wpNeu(db);
  await assert.rejects(async () => db.exec(`INSERT INTO werk_person_alt
    (werk_id, titel) VALUES (3, 'Nordlicht')`), /null|NOT NULL/i);
});
ok('D7', 'ein Werk ohne beteiligte Person lässt sich nicht eintragen');
await alle(async (db) => {
  await wpNeu(db);
  await db.exec('DELETE FROM werk_person_alt WHERE werk_id = 2');
  assert.equal(await eine(db, `SELECT count(*) FROM werk_person_alt
    WHERE titel = 'Das Meer'`), 0);
});
ok('D8', 'letzte Beteiligung gelöscht: der Titel ist verschwunden');

// D9: verlustfreie und verlustbehaftete Zerlegung
// Zeilen als sortierte Liste: gleiche Zeilen in gleicher Anzahl (Vielfachmenge)
const mehrmenge = async (db, sql) =>
  (await db.zeilen(sql)).map((z) => JSON.stringify(Object.values(z))).sort();
const gleich = async (db, a, b) => {
  assert.equal(await eine(db, `SELECT count(*) FROM
    (${a} EXCEPT ${b}) x`), 0);
  assert.equal(await eine(db, `SELECT count(*) FROM
    (${b} EXCEPT ${a}) x`), 0);
  // EXCEPT fasst doppelte Zeilen zusammen; deshalb zusätzlich mit Vielfachheit
  assert.deepEqual(await mehrmenge(db, a), await mehrmenge(db, b));
};
await alle(async (db) => {
  await wpNeu(db);
  await db.exec(`
    CREATE TABLE w AS SELECT DISTINCT werk_id, titel FROM werk_person_alt;
    CREATE TABLE wp AS SELECT werk_id, person_id, rolle FROM werk_person_alt;`);
  await gleich(db, 'SELECT werk_id, person_id, rolle, titel FROM werk_person_alt',
    'SELECT werk_id, person_id, rolle, titel FROM wp JOIN w USING (werk_id)');
  // falsch zerlegt: verbunden wird über die Rolle
  await db.exec(`
    CREATE TABLE a AS SELECT werk_id, rolle FROM werk_person_alt;
    CREATE TABLE b AS SELECT person_id, rolle FROM werk_person_alt;`);
  assert.equal(await eine(db, 'SELECT count(*) FROM werk_person_alt'), 3);
  assert.equal(await eine(db,
    'SELECT count(*) FROM a JOIN b USING (rolle)'), 5);
  assert.equal(await eine(db, `SELECT count(*) FROM
    (SELECT werk_id, person_id, rolle FROM a JOIN b USING (rolle)
     EXCEPT SELECT werk_id, person_id, rolle FROM werk_person_alt) x`), 2);
  // genau diese zwei Zeilen nennt der Text
  assert.equal(await eine(db, `SELECT count(*) FROM a JOIN b USING (rolle)
    WHERE rolle = 'Text' AND ((werk_id = 1 AND person_id = 12)
      OR (werk_id = 2 AND person_id = 11))`), 2);
  await db.exec(`DROP TABLE a; DROP TABLE b; DROP TABLE w; DROP TABLE wp;
    DROP TABLE werk_person_alt`);
});
ok('D9', 'über werk_id verlustfrei; über rolle 5 statt 3 Zeilen');

// D10: Ort hängt an der Postleitzahl (Schulannahme)
await alle(async (db) => {
  await db.exec(`CREATE TABLE m_alt (mitglied_id int PRIMARY KEY,
      name text, strasse text, plz text, ort text);
    INSERT INTO m_alt VALUES
      (1, 'Ada Berg', 'Hauptstr. 3', '00001', 'Lindau Nord'),
      (2, 'Ben Roth', 'Am Markt 1',  '00001', 'Lindau Nord'),
      (3, 'Cem Kaya', 'Ring 2',      '00002', 'Beispielfeld');
    UPDATE m_alt SET ort = 'Lindau-Nord' WHERE mitglied_id = 1;`);
  assert.equal(await eine(db, `SELECT count(DISTINCT ort) FROM m_alt
    WHERE plz = '00001'`), 2);
  await db.exec(`UPDATE m_alt SET ort = 'Lindau Nord' WHERE mitglied_id = 1;
    CREATE TABLE plz_ort (plz text PRIMARY KEY, ort text NOT NULL);
    INSERT INTO plz_ort SELECT DISTINCT plz, ort FROM m_alt;
    CREATE TABLE m_neu (mitglied_id int PRIMARY KEY, name text,
      strasse text, plz text NOT NULL REFERENCES plz_ort);
    INSERT INTO m_neu SELECT mitglied_id, name, strasse, plz FROM m_alt;`);
  await gleich(db, 'SELECT mitglied_id, name, strasse, plz, ort FROM m_alt',
    `SELECT mitglied_id, name, strasse, plz, ort
     FROM m_neu JOIN plz_ort USING (plz)`);
  assert.equal(await eine(db, 'SELECT count(*) FROM plz_ort'), 2);
  await db.exec('DELETE FROM m_alt WHERE mitglied_id = 3');
  assert.equal(await eine(db, `SELECT count(*) FROM m_alt
    WHERE ort = 'Beispielfeld'`), 0);
  // nach der Zerlegung bleibt der Ortsname ohne Mitglied erhalten
  await db.exec('DELETE FROM m_neu WHERE mitglied_id = 3');
  assert.equal(await eine(db, `SELECT count(*) FROM plz_ort
    WHERE ort = 'Beispielfeld'`), 1);
});
ok('D10', 'Widerspruch und Verlust vorher; Zerlegung verlustfrei');

// D11: gilt die Annahme nicht, weist die zerlegte Form richtige Daten ab
await alle(async (db) => {
  await assert.rejects(async () => db.exec(
    `INSERT INTO plz_ort VALUES ('00001', 'Lindau Süd')`), /duplicate|UNIQUE/);
  await db.exec('DROP TABLE m_neu; DROP TABLE plz_ort; DROP TABLE m_alt');
});
ok('D11', 'ein zweiter Ort zur selben Postleitzahl wird abgelehnt');

// D12: 3NF, aber nicht BCNF; die Zerlegung verliert eine Abhängigkeit
await alle(async (db) => {
  await db.exec(`CREATE TABLE beratung (mitglied_id int, gebiet text,
      beraterin text NOT NULL, PRIMARY KEY (mitglied_id, gebiet));
    INSERT INTO beratung VALUES (1, 'Technik', 'Frau Kern'),
      (2, 'Technik', 'Frau Kern'), (1, 'Garten', 'Frau Lang');`);
  // beraterin -> gebiet kann die Tabelle nicht erzwingen
  await db.exec(`INSERT INTO beratung VALUES (3, 'Garten', 'Frau Kern')`);
  assert.equal(await eine(db, `SELECT count(DISTINCT gebiet) FROM beratung
    WHERE beraterin = 'Frau Kern'`), 2);
  await db.exec(`DELETE FROM beratung WHERE mitglied_id = 3;
    CREATE TABLE fach (beraterin text PRIMARY KEY, gebiet text NOT NULL);
    INSERT INTO fach SELECT DISTINCT beraterin, gebiet FROM beratung;
    CREATE TABLE betreuung (mitglied_id int,
      beraterin text REFERENCES fach, PRIMARY KEY (mitglied_id, beraterin));
    INSERT INTO betreuung SELECT mitglied_id, beraterin FROM beratung;`);
  await gleich(db, 'SELECT mitglied_id, gebiet, beraterin FROM beratung',
    `SELECT mitglied_id, gebiet, beraterin
     FROM betreuung JOIN fach USING (beraterin)`);
  // jetzt zweite Beraterin für Technik für Mitglied 1: wird angenommen
  await db.exec(`INSERT INTO fach VALUES ('Frau Moor', 'Technik');
    INSERT INTO betreuung VALUES (1, 'Frau Moor');`);
  assert.equal(await eine(db, `SELECT count(*) FROM
    (SELECT mitglied_id, gebiet FROM betreuung JOIN fach USING (beraterin)
     GROUP BY mitglied_id, gebiet HAVING count(*) > 1) x`), 1);
  await db.exec('DROP TABLE betreuung; DROP TABLE fach; DROP TABLE beratung');
});
ok('D12', 'BCNF-Zerlegung verlustfrei, aber die Regel je Gebiet geht verloren');

// D13 und D14: die festgeschriebene Gebühr
await alle(async (db) => {
  await db.exec(`
    CREATE TABLE regel (cent_je_tag int NOT NULL);
    INSERT INTO regel VALUES (20);
    CREATE TABLE gebuehr (gebuehr_id int PRIMARY KEY, tage int NOT NULL,
      betrag_cent int NOT NULL);
    INSERT INTO gebuehr SELECT 1, 5, 5 * cent_je_tag FROM regel;
    UPDATE regel SET cent_je_tag = 30;`);
  assert.equal(await eine(db, 'SELECT betrag_cent FROM gebuehr'), 100);
  assert.equal(await eine(db, `SELECT tage * cent_je_tag
    FROM gebuehr CROSS JOIN regel`), 150);
});
ok('D13', 'nach der Regeländerung: festgeschrieben 100, neu gerechnet 150');

await alle(async (db) => {
  await db.exec(`
    CREATE TABLE gebuehrenregel (gueltig_ab date PRIMARY KEY,
      cent_je_tag int NOT NULL);
    INSERT INTO gebuehrenregel VALUES ('2026-01-01', 20), ('2026-07-01', 30);`);
  const nachrechnen = `SELECT 5 * cent_je_tag FROM gebuehrenregel
    WHERE gueltig_ab <= '2026-03-15' ORDER BY gueltig_ab DESC LIMIT 1`;
  assert.equal(await eine(db, nachrechnen), 100);
  await db.exec(`UPDATE gebuehrenregel SET cent_je_tag = 25
    WHERE gueltig_ab = '2026-01-01'`);
  assert.equal(await eine(db, nachrechnen), 125);
  assert.equal(await eine(db, 'SELECT betrag_cent FROM gebuehr'), 100);
  await db.exec(
    'DROP TABLE gebuehrenregel; DROP TABLE gebuehr; DROP TABLE regel');
});
ok('D14', 'Regelverlauf rechnet 100 nach, bis jemand eine alte Zeile ändert');

// D15: Sicht und generierte Spalte
await alle(async (db) => {
  await db.exec(`CREATE TABLE exemplar (signatur text PRIMARY KEY,
      werk_id int NOT NULL);
    INSERT INTO exemplar VALUES ('R-1', 1), ('R-2', 1);
    CREATE VIEW bestand_je_werk AS
      SELECT werk_id, count(*) AS exemplare FROM exemplar GROUP BY werk_id;`);
  await db.exec(`INSERT INTO exemplar VALUES ('R-3', 1)`);
  assert.equal(await eine(db, 'SELECT exemplare FROM bestand_je_werk'), 3);
});
const tageSpalte = {
  PostgreSQL: 'GENERATED ALWAYS AS (rueckgabe - faellig) STORED',
  SQLite: `GENERATED ALWAYS AS
    (julianday(rueckgabe) - julianday(faellig)) STORED`,
};
await alle(async (db) => {
  await db.exec(`CREATE TABLE rueck (faellig date, rueckgabe date,
    tage_spaeter int ${tageSpalte[db.name]});
    INSERT INTO rueck (faellig, rueckgabe)
      VALUES ('2026-03-10', '2026-03-15');`);
  assert.equal(await eine(db, 'SELECT tage_spaeter FROM rueck'), 5);
  await db.exec(`UPDATE rueck SET rueckgabe = '2026-03-12'`);
  assert.equal(await eine(db, 'SELECT tage_spaeter FROM rueck'), 2);
  await assert.rejects(async () => db.exec(`CREATE TABLE werk_z (
    werk_id int, n int GENERATED ALWAYS AS
      ((SELECT count(*) FROM exemplar)) STORED)`), /subquer/i);
});
ok('D15', 'Sicht stets aktuell; generierte Spalte nur aus der eigenen Zeile');

// D16: materialisierte Sicht
await postgres.exec(`CREATE MATERIALIZED VIEW bestand_gemerkt AS
  SELECT * FROM bestand_je_werk`);
await postgres.exec(`INSERT INTO exemplar VALUES ('R-4', 1)`);
const gemerkt = 'SELECT exemplare FROM bestand_gemerkt';
assert.equal(await eine(postgres, gemerkt), 3);
await postgres.exec('REFRESH MATERIALIZED VIEW bestand_gemerkt');
assert.equal(await eine(postgres, gemerkt), 4);
await assert.rejects(sqlite.exec(`CREATE MATERIALIZED VIEW x AS SELECT 1`),
  /syntax error/);
ok('D16', 'PostgreSQL: veraltet (3) bis REFRESH (4); SQLite kennt sie nicht');

// D17: mitgeführter Zähler mit lückenhaftem Trigger
const trigger = {
  PostgreSQL: `CREATE FUNCTION zaehle() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        UPDATE werk SET exemplare = exemplare + 1
          WHERE werk_id = NEW.werk_id;
        RETURN NEW;
      END $$;
    CREATE TRIGGER mitzaehlen AFTER INSERT ON exemplar
      FOR EACH ROW EXECUTE FUNCTION zaehle();`,
  SQLite: `CREATE TRIGGER mitzaehlen AFTER INSERT ON exemplar
    BEGIN
      UPDATE werk SET exemplare = exemplare + 1 WHERE werk_id = NEW.werk_id;
    END;`,
};
const abweichung = `SELECT count(*) FROM werk w WHERE w.exemplare IS DISTINCT FROM
  (SELECT count(*) FROM exemplar e WHERE e.werk_id = w.werk_id)`;
await postgres.exec('DROP MATERIALIZED VIEW bestand_gemerkt');
await alle(async (db) => {
  await db.exec('DROP VIEW bestand_je_werk; DROP TABLE exemplar');
  await db.exec(`CREATE TABLE werk (werk_id int PRIMARY KEY,
      exemplare int DEFAULT 0);
    CREATE TABLE exemplar (signatur text PRIMARY KEY, werk_id int NOT NULL);
    INSERT INTO werk (werk_id) VALUES (1);`);
  await db.exec(trigger[db.name]);
  await db.exec(`INSERT INTO exemplar VALUES ('R-1', 1), ('R-2', 1)`);
  assert.equal(await eine(db, abweichung), 0);
  await db.exec(`DELETE FROM exemplar WHERE signatur = 'R-2'`);
  assert.equal(await eine(db, 'SELECT exemplare FROM werk'), 2);
  assert.equal(await eine(db, abweichung), 1);
  // Kontrollabfrage wörtlich aus dem Listing
  const treffer = await db.zeilen(listing('k06-zaehler').trim().replace(/;$/, ''));
  assert.deepEqual(treffer.map((z) => Number(z.werk_id)), [1]);
  // ein leerer Zähler: <> übergeht die Zeile, IS DISTINCT FROM meldet sie
  await db.exec('UPDATE werk SET exemplare = NULL');
  assert.equal(await eine(db, abweichung), 1);
  assert.equal(await eine(db, abweichung.replace('IS DISTINCT FROM', '<>')), 0);
});
ok('D17', 'Trigger nur für INSERT: Zähler weicht ab; leeren Zähler findet nur IS DISTINCT FROM');

// D18: die große Tabelle schrittweise zerlegen (Aufgabe 1)
const gross = ['signatur', 'von', 'mitglied_id', 'name', 'anschrift',
  'werk_id', 'titel'];
const Fg = abh('signatur von -> mitglied_id', 'mitglied_id -> name anschrift',
  'signatur -> werk_id', 'werk_id -> titel');
assert.deepEqual(sortiert(schluessel(gross, Fg)), ['signatur von']);
assert.equal(normalform(gross, Fg), '1NF');
const ausl2 = ['signatur', 'von', 'mitglied_id', 'name', 'anschrift'];
assert.equal(normalform(ausl2, Fg), '2NF');
assert.equal(normalform(['signatur', 'werk_id', 'titel'], Fg), '2NF');
for (const R of [['signatur', 'von', 'mitglied_id'],
  ['mitglied_id', 'name', 'anschrift'], ['signatur', 'werk_id'],
  ['werk_id', 'titel']]) assert.equal(normalform(R, Fg), 'BCNF');
await alle(async (db) => {
  await db.exec(`
    CREATE TABLE gross (signatur text, von date, mitglied_id int, name text,
      anschrift text, werk_id int, titel text, PRIMARY KEY (signatur, von));
    INSERT INTO gross VALUES
      ('R-1', '2026-10-01', 1, 'Ada Berg', 'Hauptstr. 3', 1, 'Der Garten'),
      ('R-2', '2026-10-08', 1, 'Ada Berg', 'Hauptstr. 3', 1, 'Der Garten'),
      ('R-3', '2026-10-08', 2, 'Ben Roth', 'Am Markt 1',  2, 'Das Meer'),
      ('R-1', '2026-11-01', 2, 'Ben Roth', 'Am Markt 1',  1, 'Der Garten');
    CREATE TABLE z_mitglied (mitglied_id int PRIMARY KEY, name text,
      anschrift text);
    CREATE TABLE z_werk (werk_id int PRIMARY KEY, titel text);
    CREATE TABLE z_exemplar (signatur text PRIMARY KEY,
      werk_id int NOT NULL REFERENCES z_werk);
    CREATE TABLE z_ausleihe (signatur text REFERENCES z_exemplar, von date,
      mitglied_id int NOT NULL REFERENCES z_mitglied,
      PRIMARY KEY (signatur, von));
    INSERT INTO z_mitglied
      SELECT DISTINCT mitglied_id, name, anschrift FROM gross;
    INSERT INTO z_werk SELECT DISTINCT werk_id, titel FROM gross;
    INSERT INTO z_exemplar SELECT DISTINCT signatur, werk_id FROM gross;
    INSERT INTO z_ausleihe SELECT signatur, von, mitglied_id FROM gross;`);
  await gleich(db, `SELECT signatur, von, mitglied_id, name, anschrift,
      werk_id, titel FROM gross`,
  `SELECT signatur, von, mitglied_id, name, anschrift, werk_id, titel
    FROM z_ausleihe JOIN z_mitglied USING (mitglied_id)
    JOIN z_exemplar USING (signatur) JOIN z_werk USING (werk_id)`);
  assert.equal(await eine(db, 'SELECT count(*) FROM z_mitglied'), 2);
  assert.equal(await eine(db, 'SELECT count(*) FROM z_werk'), 2);
  assert.equal(await eine(db, 'SELECT count(*) FROM z_exemplar'), 3);
  assert.equal(await eine(db, 'SELECT count(*) FROM z_ausleihe'), 4);
  await db.exec(`DROP TABLE z_ausleihe; DROP TABLE z_exemplar;
    DROP TABLE z_werk; DROP TABLE z_mitglied; DROP TABLE gross`);
});
ok('D18', 'große Tabelle in vier Relationen, Verbund liefert sie zurück');

// D19: die weiteren Aufgaben
const kurs = ['teilnehmer', 'kurs', 'raum', 'note'];
const Fk = abh('teilnehmer kurs -> note', 'kurs -> raum');
assert.deepEqual(sortiert(schluessel(kurs, Fk)), ['kurs teilnehmer']);
assert.equal(normalform(kurs, Fk), '1NF');
assert.equal(normalform(['teilnehmer', 'kurs', 'note'], Fk), 'BCNF');
assert.equal(normalform(['kurs', 'raum'], Fk), 'BCNF');
const vorm = ['vormerkung_id', 'mitglied_id', 'werk_id', 'titel'];
// wie in buecherei.sql: UNIQUE (werk_id, mitglied_id), also zwei Schlüssel
const Fv = abh('vormerkung_id -> mitglied_id werk_id',
  'mitglied_id werk_id -> vormerkung_id', 'werk_id -> titel');
assert.deepEqual(sortiert(schluessel(vorm, Fv)),
  ['mitglied_id werk_id', 'vormerkung_id']);
assert.equal(normalform(vorm, Fv), '1NF');
// Gegenfall: mehrfaches Vormerken erlaubt, nur ein Schlüssel
const Fv2 = abh('vormerkung_id -> mitglied_id werk_id', 'werk_id -> titel');
assert.deepEqual(sortiert(schluessel(vorm, Fv2)), ['vormerkung_id']);
assert.equal(normalform(vorm, Fv2), '2NF');
ok('D19', 'Aufgaben 2 und 3 nachgerechnet');

// D20: Hüllen der Ausleihliste, überzählige Spalten und Abhängigkeiten
const Fa = abh('signatur von -> mitglied_id', 'signatur -> werk_id',
  'werk_id -> titel autoren', 'mitglied_id -> name anschrift');
const alleSpalten = ['signatur', 'von', 'mitglied_id', 'werk_id', 'titel',
  'autoren', 'name', 'anschrift'];
const runde1 = Fa.filter(([l]) => teil(l, ['signatur', 'von']))
  .flatMap(([, r]) => r);
assert.deepEqual([...new Set(['signatur', 'von', ...runde1])].sort(),
  ['mitglied_id', 'signatur', 'von', 'werk_id']);
assert.deepEqual(huelle(['signatur', 'von'], Fa).sort(),
  [...alleSpalten].sort());
assert.deepEqual(huelle(['signatur'], Fa).sort(),
  ['autoren', 'signatur', 'titel', 'werk_id']);
assert.deepEqual(huelle(['werk_id'], Fa).sort(),
  ['autoren', 'titel', 'werk_id']);
// Ort und Postleitzahl: ohne die Annahme wäre die Tabelle in BCNF
assert.equal(normalform(m, abh('mitglied_id -> name strasse plz ort')), 'BCNF');
ok('D20', 'Hülle von (signatur, von) vollständig; signatur allein nicht');

// D21: Synthese nach Bernstein (Algorithmus 1 ohne das Zusammenlegen
// gleichwertiger linker Seiten, das hier nicht vorkommt)
const synthese = (F) => {
  let G = F.flatMap(([l, r]) => r.map((a) => [[...l], [a]]));
  for (const g of G) {
    for (const x of [...g[0]]) {
      const ohne = g[0].filter((y) => y !== x);
      if (ohne.length && huelle(ohne, G).includes(g[1][0])) g[0] = ohne;
    }
  }
  const schl = ([l, r]) => `${[...l].sort().join(' ')}>${r[0]}`;
  G = [...new Map(G.map((g) => [schl(g), g])).values()];
  for (const g of [...G]) {
    const rest = G.filter((h) => h !== g);
    if (huelle(g[0], rest).includes(g[1][0])) G = rest;
  }
  const gruppen = new Map();
  for (const [l, r] of G) {
    const k = [...l].sort().join(' ');
    if (!gruppen.has(k)) gruppen.set(k, new Set(l));
    gruppen.get(k).add(r[0]);
  }
  return sortiert([...gruppen.values()].map((m) => [...m]));
};
assert.deepEqual(synthese(abh('signatur von -> mitglied_id',
  'signatur von -> werk_id', 'signatur -> titel', 'signatur -> werk_id',
  'werk_id -> titel', 'mitglied_id -> name anschrift')),
sortiert([['signatur', 'von', 'mitglied_id'], ['signatur', 'werk_id'],
  ['werk_id', 'titel'], ['mitglied_id', 'name', 'anschrift']]));
// letzter Schritt: enthält keine Relation einen Schlüssel, kommt einer hinzu
const mitSchluessel = (R, F, teile) => {
  const K = schluessel(R, F);
  return teile.some((t) => K.some((k) => teil(k, t.split(' '))))
    ? teile : [...teile, [...K[0]].sort().join(' ')];
};
// Ausleihliste: (signatur, von, mitglied_id) enthält schon den Schlüssel
const Fs = abh('signatur von -> mitglied_id', 'signatur -> werk_id',
  'werk_id -> titel', 'mitglied_id -> name anschrift');
assert.equal(mitSchluessel(gross, Fs, synthese(Fs)).length, 4);
// Mitwirkende: das Gruppieren liefert nur die Relation der Werke
assert.deepEqual(synthese(Fwp), ['titel werk_id']);
assert.deepEqual(mitSchluessel(wp, Fwp, synthese(Fwp)),
  ['titel werk_id', 'person_id rolle werk_id']);
ok('D21', 'Synthese: vier Relationen; Mitwirkende erst mit Schlüsselrelation vollständig');

// D22: Erweiterung nur links reicht nicht; mit XZ -> YZ folgt A -> BC aus A -> B und A -> C
{
  const U = ['A', 'B', 'C'];
  const mengen = [];
  for (let m = 0; m < 8; m++) mengen.push(U.filter((_, i) => m & (1 << i)).join(''));
  const vereint = (x, y) => U.filter((s) => x.includes(s) || y.includes(s)).join('');
  const enthalten = (x, y) => [...x].every((s) => y.includes(s));
  const ableitbar = (beidseitig) => {
    const F = new Set(['A>B', 'A>C']);
    const neu = (l, r) => F.add(`${l}>${r}`);
    let vorher = -1;
    while (F.size !== vorher) {
      vorher = F.size;
      for (const x of mengen) for (const y of mengen) if (enthalten(y, x)) neu(x, y);
      for (const f of [...F]) {
        const [l, r] = f.split('>');
        for (const z of mengen) neu(vereint(l, z), beidseitig ? vereint(r, z) : r);
        for (const g of [...F]) {
          const [l2, r2] = g.split('>');
          if (l2 === r) neu(l, r2);
        }
      }
    }
    return F.has('A>BC');
  };
  const links = ableitbar(false);
  const armstrong = ableitbar(true);
  console.log(`   A -> BC ableitbar: Erweiterung nur links ${links}, XZ -> YZ ${armstrong}`);
  assert.deepEqual([links, armstrong], [false, true]);
  // und A -> BC gilt in jedem Bestand, in dem A -> B und A -> C gelten
  assert.deepEqual(huelle(['A'], abh('A -> B', 'A -> C')).sort(), ['A', 'B', 'C']);
}
ok('D22', 'A -> BC folgt erst mit der Erweiterung XZ -> YZ; nur links erweitert nicht');

// D23: EXCEPT allein übersieht einen Verbund, der Zeilen vervielfacht
await alle(async (db) => {
  await wpNeu(db);
  await db.exec(`
    CREATE TABLE w_dopp AS SELECT werk_id, titel FROM werk_person_alt;
    CREATE TABLE wp_dopp AS SELECT werk_id, person_id, rolle FROM werk_person_alt;`);
  const alt = 'SELECT werk_id, person_id, rolle, titel FROM werk_person_alt';
  const verbund = 'SELECT werk_id, person_id, rolle, titel FROM wp_dopp JOIN w_dopp USING (werk_id)';
  assert.equal(await eine(db, `SELECT count(*) FROM (${alt} EXCEPT ${verbund}) x`), 0);
  assert.equal(await eine(db, `SELECT count(*) FROM (${verbund} EXCEPT ${alt}) x`), 0);
  const n = [await eine(db, `SELECT count(*) FROM (${alt}) x`),
    await eine(db, `SELECT count(*) FROM (${verbund}) x`)];
  assert.deepEqual(n, [3, 5]);
  await assert.rejects(gleich(db, alt, verbund));
  await db.exec('CREATE TABLE w_eins AS SELECT DISTINCT werk_id, titel FROM werk_person_alt');
  await gleich(db, alt, 'SELECT werk_id, person_id, rolle, titel FROM wp_dopp JOIN w_eins USING (werk_id)');
  await db.exec('DROP TABLE w_dopp; DROP TABLE w_eins; DROP TABLE wp_dopp; DROP TABLE werk_person_alt');
  console.log(`   ${db.name}: w ohne DISTINCT, EXCEPT beidseitig 0, Zeilen ${n[0]} / ${n[1]}`);
});
ok('D23', 'EXCEPT beidseitig leer, aber 3 statt 5 Zeilen; der Vergleich mit Vielfachheit merkt es');

// D24: minimale Überdeckungen sind nicht eindeutig
{
  const F = abh('A -> B', 'B -> A', 'A -> C', 'B -> C');
  const folgt = (G, [l, r]) => teil(r, huelle(l, G));
  const gleichwertig = (G, H) => G.every((f) => folgt(H, f)) && H.every((f) => folgt(G, f));
  // minimal: keine Abhängigkeit folgt aus den übrigen (links steht je nur eine Spalte)
  const minimal = (G) => G.every((g) => !folgt(G.filter((h) => h !== g), g));
  const eins = abh('A -> B', 'B -> A', 'A -> C');
  const zwei = abh('A -> B', 'B -> A', 'B -> C');
  assert.equal(minimal(F), false);
  for (const G of [eins, zwei]) {
    assert.ok(minimal(G));
    assert.ok(gleichwertig(F, G));
  }
  // beide A -> C und B -> C zu streichen, geht nicht
  assert.equal(gleichwertig(F, abh('A -> B', 'B -> A')), false);
}
ok('D24', 'zwei verschiedene minimale Überdeckungen derselben Abhängigkeiten');

// D25: Synthese für die Beratung; die enthaltene Relation darf nicht entfallen
assert.deepEqual(synthese(Fbt), ['beraterin gebiet', 'beraterin gebiet mitglied_id']);
// ohne die kleine Relation ist beraterin -> gebiet in keinem Schlüssel
assert.equal(teil(bt, huelle(['beraterin'], Fbt)), false);
await alle(async (db) => {
  await db.exec(listing('k06-beide'));
  await db.exec(`INSERT INTO fach VALUES ('Frau Kern', 'Technik'),
    ('Frau Lang', 'Garten'), ('Frau Moor', 'Technik');
    INSERT INTO beratung VALUES (1, 'Technik', 'Frau Kern'),
    (1, 'Garten', 'Frau Lang');`);
  const abgelehnt = async (s, muster) => assert.rejects(async () => db.exec(s), muster);
  // zweite Beraterin für dasselbe Gebiet
  await abgelehnt("INSERT INTO beratung VALUES (1, 'Technik', 'Frau Moor')",
    /duplicate|UNIQUE/);
  // Beraterin in einem zweiten Gebiet
  await abgelehnt("INSERT INTO beratung VALUES (3, 'Garten', 'Frau Kern')",
    /foreign key|FOREIGN KEY/);
  await abgelehnt("INSERT INTO fach VALUES ('Frau Kern', 'Garten')", /duplicate|UNIQUE/);
  await db.exec("INSERT INTO beratung VALUES (2, 'Technik', 'Frau Kern')");
  assert.equal(await eine(db, 'SELECT count(*) FROM beratung'), 3);
  await db.exec('DROP TABLE beratung; DROP TABLE fach');
});
ok('D25', 'beide Relationen mit Fremdschlüssel setzen beide Regeln durch; Listing ausgeführt');

// D26: mehrwertige Abhängigkeit und 4NF
assert.equal(normalform(['werk_id', 'autor', 'schlagwort'], []), 'BCNF');
await alle(async (db) => {
  await db.exec(`CREATE TABLE werk_angabe (werk_id int, autor text, schlagwort text,
      PRIMARY KEY (werk_id, autor, schlagwort));
    INSERT INTO werk_angabe VALUES (1, 'Mia Sommer', 'Garten'),
      (1, 'Mia Sommer', 'Kinder'), (1, 'Jonas Weber', 'Garten'),
      (1, 'Jonas Weber', 'Kinder');`);
  const alt = 'SELECT werk_id, autor, schlagwort FROM werk_angabe';
  const verbund = `SELECT werk_id, autor, schlagwort FROM
    (SELECT DISTINCT werk_id, autor FROM werk_angabe) a
    JOIN (SELECT DISTINCT werk_id, schlagwort FROM werk_angabe) s USING (werk_id)`;
  assert.equal(await eine(db, `SELECT count(*) FROM (${alt}) x`), 4);
  assert.equal(await eine(db,
    'SELECT count(*) FROM (SELECT DISTINCT werk_id, autor FROM werk_angabe) x'), 2);
  assert.equal(await eine(db,
    'SELECT count(*) FROM (SELECT DISTINCT werk_id, schlagwort FROM werk_angabe) x'), 2);
  await gleich(db, alt, verbund);
  // ein drittes Schlagwort nur bei einer Autorin: Abhängigkeit verletzt
  await db.exec("INSERT INTO werk_angabe VALUES (1, 'Mia Sommer', 'Natur')");
  assert.equal(await eine(db, `SELECT count(*) FROM (${verbund}) x`), 6);
  assert.equal(await eine(db, `SELECT count(*) FROM (${verbund} EXCEPT ${alt}) x`), 1);
  // eine der vier Zeilen fehlt: der Verbund erfindet sie
  await db.exec(`DELETE FROM werk_angabe WHERE schlagwort = 'Natur';
    DELETE FROM werk_angabe WHERE autor = 'Jonas Weber' AND schlagwort = 'Kinder'`);
  assert.equal(await eine(db, `SELECT count(*) FROM (${alt}) x`), 3);
  assert.equal(await eine(db, `SELECT count(*) FROM (${verbund}) x`), 4);
  await db.exec('DROP TABLE werk_angabe');
});
ok('D26', 'BCNF, aber nicht 4NF: Zerlegung verlustfrei genau bei erfüllter Abhängigkeit');

// D27: Verbundabhängigkeit und 5NF an der Dreierbeziehung aus Kapitel 4
await alle(async (db) => {
  await db.exec(`CREATE TABLE mitwirkung (person text, werk text, rolle text, PRIMARY KEY (person, werk, rolle));
    INSERT INTO mitwirkung VALUES ('Lind','Garten','Text'), ('Lind','Insel','Bild'), ('Roth','Garten','Bild')`);
  const dreier = `SELECT pw.person, pw.werk, wr.rolle
    FROM (SELECT DISTINCT person, werk FROM mitwirkung) pw
    JOIN (SELECT DISTINCT werk, rolle FROM mitwirkung) wr ON wr.werk = pw.werk
    JOIN (SELECT DISTINCT person, rolle FROM mitwirkung) pr ON pr.person = pw.person AND pr.rolle = wr.rolle`;
  const anzahl = (q) => eine(db, `SELECT count(*) FROM (${q}) x`);
  // Regel verletzt: der Verbund erfindet einen Eintrag
  assert.equal(await anzahl(dreier), 4);
  assert.equal(await anzahl(`${dreier} EXCEPT SELECT person, werk, rolle FROM mitwirkung`), 1);
  // Regel erfüllt: der Verbund der drei Paare ist genau die Relation
  await db.exec("INSERT INTO mitwirkung VALUES ('Lind','Garten','Bild')");
  assert.equal(await anzahl(dreier), 4);
  assert.equal(await anzahl(`${dreier} EXCEPT SELECT person, werk, rolle FROM mitwirkung`), 0);
  // zwei Teile genügen nicht, über keine der drei Spalten
  for (const [a, b, ueber] of [['person, werk', 'werk, rolle', 'werk'], ['person, werk', 'person, rolle', 'person'],
    ['person, rolle', 'werk, rolle', 'rolle']]) {
    assert.ok(await anzahl(`SELECT * FROM (SELECT DISTINCT ${a} FROM mitwirkung) l
      JOIN (SELECT DISTINCT ${b} FROM mitwirkung) r USING (${ueber})`) > 4);
  }
  await db.exec('DROP TABLE mitwirkung');
});
ok('D27', '5NF: Der Verbund der drei Paare ist genau dann verlustfrei, wenn die fachliche Regel gilt; zwei Teile genügen nie');

await pg.close();
lite.close();
