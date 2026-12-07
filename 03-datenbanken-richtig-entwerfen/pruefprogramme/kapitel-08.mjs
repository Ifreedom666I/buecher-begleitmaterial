// Prüfprogramm zu Kapitel 8. Aufruf im Ordner manuskript:
//   node pruefprogramme/kapitel-08.mjs
// Läuft mit PostgreSQL (PGlite) und mit SQLite (node:sqlite).
// Schema aus pruefprogramme/buecherei.sql; alle Daten sind erfunden.
// PostgreSQL erhält das ganze Schema mit den Regeln aus Kapitel 7, SQLite
// den ersten Teil (ohne Trigger, Ausschlussregel und Spalte belegt; die
// Spalte praesenz in ausleihe fehlt dort ebenfalls).
// Fester Stichtag 2026-12-04, damit die Ergebnisse wiederholbar sind.
// Das Protokoll schreibt das Startprogramm alle-pruefungen.mjs nach kapitel-08-ausgabe.txt.
// Die SQL-Listings werden wörtlich aus ../kapitel-08.tex gelesen.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const { PGlite } = await (await import('./umgebung.mjs')).ladePGlite();
const pg = await PGlite.create();
const lite = new DatabaseSync(':memory:');

const ausgabe = [];
const melde = (text) => { ausgabe.push(text); console.log(text); };
const ok = (nr, text) => melde(`${nr} bestanden: ${text}`);

// Beide Systeme liefern Zeilen als Felder von Werten; Datum als Text.
const norm = (w) => (w instanceof Date ? w.toISOString().slice(0, 10)
  : typeof w === 'bigint' ? Number(w) : w);
const postgres = {
  name: 'PostgreSQL',
  exec: (s) => pg.exec(s),
  zeilen: async (s) => (await pg.query(s, [], { rowMode: 'array' }))
    .rows.map((z) => z.map(norm)),
};
const sqlite = {
  name: 'SQLite',
  exec: async (s) => lite.exec(s),
  zeilen: async (s) => {
    const a = lite.prepare(s);
    a.setReturnArrays(true);
    return a.all().map((z) => z.map(norm));
  },
};
const beide = [postgres, sqlite];
const alle = async (tat) => { for (const db of beide) await tat(db); };
// Gleiche Abfrage, gleiches Ergebnis in beiden Systemen.
const erwarte = async (sql, soll) => alle(async (db) =>
  assert.deepEqual(await db.zeilen(sql), soll, `${db.name}: ${sql}`));
const zahlen = (zeilen) => zeilen.map((z) =>
  z.map((w) => (w !== null && w !== '' && !Number.isNaN(Number(w))
    ? Number(w) : w)));
const erwarteZ = async (sql, soll) => alle(async (db) =>
  assert.deepEqual(zahlen(await db.zeilen(sql)), soll,
    `${db.name}: ${sql}`));

const pgv = (await pg.query('SELECT version() AS v')).rows[0].v;
const lv = lite.prepare('SELECT sqlite_version() AS v').get().v;
melde(`${pgv.split(' ').slice(0, 2).join(' ')}, SQLite ${lv}`);

// ---- Listings aus dem Kapitel -----------------------------------------------
const tex = (await import('./umgebung.mjs')).kapitelText(8)
  .replaceAll('\r\n', '\n');
const gelesen = new Set();
const listing = (name) => {
  const m = tex.match(new RegExp('\\\\begin\\{lstlisting\\}[^\\n]*label=\\{lst:k08-'
    + name + '\\}[^\\n]*\\n([\\s\\S]*?)\\n\\\\end\\{lstlisting\\}'));
  assert.ok(m, `Listing lst:k08-${name} fehlt`);
  gelesen.add(name);
  return m[1].replace(/--[^\n]*/g, '').trim().replace(/;$/, '');
};

// ---- Schema und Daten ------------------------------------------------------
const schema = readFileSync(new URL('buecherei.sql', import.meta.url), 'utf8')
  .replaceAll('\r\n', '\n');
await pg.exec(schema);
const teil1 = schema.split('-- ==== Teil 2')[0];
// SQLite kennt btrim, den Operator ~ und isfinite nicht. trim tut hier
// dasselbe; REGEXP und isfinite stellt das Programm als Funktionen bereit
// (ein Datum als Text ist in SQLite immer endlich).
lite.function('regexp', { deterministic: true },
  (muster, wert) => (wert === null ? null : (new RegExp(muster).test(wert) ? 1 : 0)));
lite.function('isfinite', { deterministic: true },
  (wert) => (wert === null ? null : 1));
lite.exec(teil1
  .replaceAll('btrim(', 'trim(')
  .replaceAll(' ~ ', ' REGEXP ')
  .replaceAll('int GENERATED ALWAYS AS IDENTITY PRIMARY KEY',
    'integer PRIMARY KEY')
  .replace('DEFAULT now()', 'DEFAULT CURRENT_TIMESTAMP'));

const daten = `
INSERT INTO werk (titel, jahr) VALUES
  ('Der Garten', 2001), ('Das Meer', 2010),
  ('Nordlicht', 2015), ('Die Brücke', 2020);
INSERT INTO person (name) VALUES ('Mira Holt'), ('Jon Falk'), ('Eva Lind');
INSERT INTO werk_person VALUES
  (1,1,'Autor'), (1,2,'Illustration'), (2,2,'Autor'),
  (3,1,'Autor'), (3,3,'Autor'), (4,3,'Autor');
INSERT INTO exemplar (werk_id, signatur, praesenz) VALUES
  (1,'G-1',false), (1,'G-2',false), (2,'M-1',false), (3,'N-1',false),
  (3,'N-2',false), (2,'M-2',true);
INSERT INTO mitglied (name, anschrift, eintritt) VALUES
  ('Ada Berg','Hauptstr. 3','2025-01-10'),
  ('Ben Roth','Am Markt 1','2025-03-02'),
  ('Cem Kaya','Ring 2','2025-06-15'),
  ('Dana Wolf','Weg 4','2026-02-01'),
  ('Eli Sommer','Hof 5','2026-10-01');
INSERT INTO ausleihe (exemplar_id, mitglied_id, von, faellig, rueckgabe) VALUES
  (1,1,'2026-10-01','2026-10-29','2026-10-25'),
  (1,2,'2026-10-25','2026-11-22',NULL),
  (2,3,'2026-11-13','2026-12-11',NULL),
  (3,1,'2026-09-24','2026-10-22','2026-10-29'),
  (3,4,'2026-11-06','2026-12-04',NULL),
  (4,1,'2026-10-26','2026-11-23',NULL),
  (2,3,'2026-10-20','2026-11-17','2026-10-20');
INSERT INTO vormerkung (werk_id, mitglied_id, erfasst) VALUES
  (1,4,'2026-11-05 10:00+01'), (1,5,'2026-11-10 10:00+01'),
  (2,3,'2026-11-20 09:00+01'), (2,5,'2026-11-20 09:00+01'),
  (2,2,'2026-11-25 10:00+01'), (2,1,'2026-11-28 10:00+01'),
  (4,1,'2026-11-30 10:00+01');
INSERT INTO gebuehr (ausleihe_id, betrag, entstanden, bezahlt) VALUES
  (4,1.50,'2026-10-29','2026-11-30'), (4,0.50,'2026-10-29',NULL),
  (6,1.50,'2026-11-24',NULL), (2,1.00,'2026-11-23',NULL);`;
await alle((db) => db.exec(daten));

await erwarte(`SELECT (SELECT count(*) FROM werk),
  (SELECT count(*) FROM exemplar), (SELECT count(*) FROM mitglied),
  (SELECT count(*) FROM ausleihe), (SELECT count(*) FROM vormerkung),
  (SELECT count(*) FROM gebuehr)`, [[4, 6, 5, 7, 7, 4]]);
await erwarte('SELECT signatur FROM exemplar WHERE praesenz', [['M-2']]);
// Das Präsenzexemplar lässt sich in PostgreSQL nicht ausleihen (R4).
await assert.rejects(pg.exec(`INSERT INTO ausleihe (exemplar_id, mitglied_id,
  von, faellig) VALUES (6, 5, '2026-12-01', '2026-12-29')`),
(f) => f.code === '23514' || f.code === '23503');
assert.deepEqual(await postgres.zeilen(
  'SELECT count(*) FROM ausleihe WHERE faellig - von = 28'), [[7]]);
assert.deepEqual(await sqlite.zeilen('SELECT count(*) FROM ausleihe '
  + 'WHERE julianday(faellig) - julianday(von) = 28'), [[7]]);
ok('F1', 'Bestand: 4 Werke, 6 Exemplare (M-2 Präsenzexemplar, nicht '
  + 'ausleihbar), 5 Mitglieder, 7 Ausleihen (A7 am selben Tag zurück), 7 Vormerkungen, 4 Gebühren; '
  + 'jede Fälligkeit 28 Tage nach Beginn');

// ---- 8.1 Auswählen und filtern ----------------------------------------------
await alle(async (db) => {
  const z = await db.zeilen('SELECT NULL = NULL, NULL <> 1, NULL IS NULL');
  assert.deepEqual([z[0][0], z[0][1], Boolean(z[0][2])], [null, null, true]);
});
await erwarte('SELECT count(*) FROM ausleihe WHERE rueckgabe = NULL', [[0]]);
await erwarte('SELECT count(*) FROM ausleihe WHERE rueckgabe <> NULL', [[0]]);
await erwarte('SELECT count(*) FROM ausleihe WHERE rueckgabe IS NULL', [[4]]);
ok('F2', 'Vergleich mit NULL ist unbekannt: = NULL liefert 0 Zeilen, '
  + 'IS NULL liefert 4');

const ueberfaellig = listing('ueberfaellig');
await erwarte(ueberfaellig, [
  ['Ben Roth', 'G-1', '2026-11-22'], ['Ada Berg', 'N-1', '2026-11-23']]);
assert.deepEqual(await postgres.zeilen(`SELECT DATE '2026-12-04' - faellig
  FROM ausleihe WHERE rueckgabe IS NULL AND faellig < DATE '2026-12-04'
  ORDER BY faellig`), [[12], [11]]);
await erwarte(`SELECT count(*) FROM ausleihe
  WHERE rueckgabe IS NULL AND faellig <= '2026-12-04'`, [[3]]);
assert.deepEqual(await sqlite.zeilen(`SELECT julianday('2026-12-04')
  - julianday(faellig) FROM ausleihe WHERE rueckgabe IS NULL
  AND faellig < '2026-12-04' ORDER BY faellig`), [[12], [11]]);
ok('F3', 'überfällig am Stichtag: 2 Ausleihen (12 und 11 Tage, SQLite über '
  + 'julianday); mit <= zählt die heute fällige mit (3)');

await erwarte(`SELECT ausleihe_id FROM ausleihe
  WHERE rueckgabe > faellig`, [[4]]);
await erwarte(`SELECT ausleihe_id FROM ausleihe
  WHERE NOT (rueckgabe <= faellig)`, [[4]]);
await erwarte(`SELECT ausleihe_id FROM ausleihe
  WHERE coalesce(rueckgabe, '2026-12-04') > faellig
  ORDER BY ausleihe_id`, [[2], [4], [6]]);
await erwarte(`SELECT count(*) FILTER (WHERE rueckgabe <= faellig),
  count(*) FILTER (WHERE NOT (rueckgabe <= faellig)),
  count(*) FILTER (WHERE (rueckgabe <= faellig) IS NULL)
  FROM ausleihe`, [[2, 1, 4]]);
ok('F4', 'Bedingung und Verneinung erfassen zusammen 3 von 7 Zeilen; '
  + '4 sind unbekannt; mit coalesce 3 verspätete');

const sortiert = (zusatz) => `SELECT ausleihe_id, rueckgabe FROM ausleihe
  ORDER BY rueckgabe ${zusatz}, ausleihe_id`;
assert.equal((await postgres.zeilen(sortiert('')))[0][1], '2026-10-20');
assert.equal((await sqlite.zeilen(sortiert('')))[0][1], null);
assert.deepEqual(await postgres.zeilen(sortiert('NULLS LAST')),
  await sqlite.zeilen(sortiert('NULLS LAST')));
ok('F5', 'ORDER BY aufsteigend: NULL bei PostgreSQL hinten, bei SQLite vorn; '
  + 'NULLS LAST vereinheitlicht');

const imNovember = (bedingung) =>
  `SELECT count(*) FROM vormerkung WHERE ${bedingung}`;
await erwarte(imNovember(
  "erfasst BETWEEN '2026-11-01' AND '2026-11-30'"), [[6]]);
await erwarte(imNovember(
  "erfasst >= '2026-11-01' AND erfasst < '2026-12-01'"), [[7]]);
ok('F6', 'BETWEEN bis zum 30.11. verliert die Vormerkung vom 30.11. um '
  + '10 Uhr; das halboffene Intervall findet alle 7');

// ---- 8.2 Verbinden -----------------------------------------------------------
await erwarte(`SELECT count(*) FROM ausleihe AS a
  JOIN mitglied AS m ON m.mitglied_id = a.mitglied_id`, [[7]]);
await erwarte('SELECT count(*) FROM ausleihe CROSS JOIN mitglied', [[35]]);
await erwarte('SELECT count(*) FROM ausleihe, mitglied', [[35]]);
await erwarte(`SELECT count(*) FROM ausleihe AS a, mitglied AS m
  WHERE m.mitglied_id = a.mitglied_id`, [[7]]);
ok('F7', 'mit Bedingung 7 Zeilen (JOIN wie Komma mit WHERE), ohne '
  + 'Bedingung 7 * 5 = 35');

await erwarte(`SELECT count(*), count(DISTINCT w.werk_id) FROM werk AS w
  JOIN exemplar AS e ON e.werk_id = w.werk_id`, [[6, 3]]);
await erwarte(`SELECT count(*), count(DISTINCT w.werk_id) FROM werk AS w
  LEFT JOIN exemplar AS e ON e.werk_id = w.werk_id`, [[7, 4]]);
await erwarte(`SELECT w.titel, e.signatur FROM werk AS w
  LEFT JOIN exemplar AS e ON e.werk_id = w.werk_id
  WHERE e.exemplar_id IS NULL`, [['Die Brücke', null]]);
ok('F8', 'innerer Verbund: 6 Zeilen, 3 Werke; linker äußerer Verbund: 7 Zeilen, '
  + '4 Werke, "Die Brücke" mit NULL');

const nichtDa = listing('nichtda');
const nichtDaGruppe = `SELECT w.titel
FROM werk AS w
LEFT JOIN exemplar AS e ON e.werk_id = w.werk_id AND NOT e.praesenz
LEFT JOIN ausleihe AS a
  ON a.exemplar_id = e.exemplar_id
 AND a.rueckgabe IS NULL
GROUP BY w.werk_id, w.titel
HAVING count(e.exemplar_id) = count(a.ausleihe_id)
ORDER BY w.werk_id`;
const nichtDaSoll = [['Der Garten'], ['Das Meer'], ['Die Brücke']];
await erwarte(nichtDa, nichtDaSoll);
await erwarte(nichtDaGruppe, nichtDaSoll);
await erwarte(nichtDaGruppe.replaceAll('LEFT JOIN', 'JOIN'),
  [['Der Garten'], ['Das Meer'], ['Nordlicht']]);
// Ohne die Zeile zum Präsenzexemplar fehlt Das Meer (M-2 sähe frei aus).
assert.ok(nichtDa.includes('AND NOT e.praesenz'));
await erwarte(nichtDa.replace(/\n\s*AND NOT e\.praesenz/, ''),
  [['Der Garten'], ['Die Brücke']]);
await erwarte(nichtDaGruppe.replace(' AND NOT e.praesenz', ''),
  [['Der Garten'], ['Die Brücke']]);
ok('F9', 'ohne verfügbares Exemplar: Der Garten, Das Meer, Die Brücke; '
  + 'mit inneren Verbünden fehlt Die Brücke, Nordlicht steht falsch dabei; '
  + 'ohne AND NOT e.praesenz fehlt Das Meer (in beiden Lösungen)');

// Stand an einem früheren Tag statt rueckgabe IS NULL. "Belegt" heißt im ganzen Buch dasselbe
// wie die Spalte belegt aus Kapitel 7: der Ausgabetag immer, danach bis vor die Rückgabe.
const amTag = listing('amtag');
await erwarte(amTag, [['Der Garten'], ['Das Meer'], ['Die Brücke']]);
const verfuegbar = (bedingung) => `SELECT e.signatur FROM exemplar AS e
  WHERE NOT e.praesenz AND NOT EXISTS (SELECT 1 FROM ausleihe AS a
    WHERE a.exemplar_id = e.exemplar_id AND ${bedingung})
  ORDER BY e.signatur`;
const belegtAm = (t) => `a.von <= '${t}' AND (a.von = '${t}'
  OR a.rueckgabe IS NULL OR a.rueckgabe > '${t}')`;
await erwarte(verfuegbar(belegtAm('2026-10-20')), [['N-1'], ['N-2']]);
// die frühere Fassung ohne den Ausgabetag übersieht A7 (G-2, am 20.10. aus und zurück)
const alteFassung = amTag.replace(/\n\s*OR a\.rueckgabe IS NULL/, ' OR a.rueckgabe IS NULL')
  .replace("(a.von = '2026-10-20' OR ", '(');
assert.notEqual(alteFassung, amTag);
await erwarte(alteFassung, [['Das Meer'], ['Die Brücke']]);
await erwarte(verfuegbar(`a.von <= '2026-10-20' AND (a.rueckgabe IS NULL
  OR a.rueckgabe > '2026-10-20')`), [['G-2'], ['N-1'], ['N-2']]);
await erwarte(verfuegbar('a.rueckgabe IS NULL'), [['N-2']]);
// PostgreSQL: dieselbe Antwort über die berechnete Spalte belegt, und zwar für jeden Tag
// vom 1.9. bis 31.12.2026 und jede Ausleihe
const pgAmTag = amTag.replace(/AND a\.von <= '2026-10-20'[\s\S]*?'2026-10-20'\)/,
  "AND a.belegt @> DATE '2026-10-20'");
assert.ok(pgAmTag.includes('a.belegt @>'));
assert.deepEqual(await postgres.zeilen(pgAmTag), [['Der Garten'], ['Das Meer'], ['Die Brücke']]);
assert.deepEqual(await postgres.zeilen(`SELECT count(*) FROM ausleihe AS a,
  generate_series(DATE '2026-09-01', DATE '2026-12-31', '1 day') AS g(t)
  WHERE (a.belegt @> g.t::date) IS DISTINCT FROM
        (a.von <= g.t::date AND (a.von = g.t::date OR a.rueckgabe IS NULL
         OR a.rueckgabe > g.t::date))`), [[0]]);
// Der Rückgabetag gehört nicht mehr zur Ausleihe, außer sie begann an ihm: am 25.10. ist
// G-1 zurück (Ausleihe 1) und am selben Tag wieder verliehen (Ausleihe 2).
await erwarte(amTag.replaceAll("'2026-10-20'", "'2026-10-25'"),
  [['Das Meer'], ['Die Brücke']]);
await erwarte(`SELECT count(*) FROM ausleihe AS a WHERE a.exemplar_id = 1
  AND ${belegtAm('2026-10-25')}`, [[1]]);
ok('F41', 'am 20.10.2026 waren nur N-1 und N-2 verfügbar (G-2 belegt durch A7, am selben Tag '
  + 'zurück), ohne verfügbares Exemplar Der Garten, Das Meer und Die Brücke; die Fassung ohne '
  + 'den Ausgabetag übersieht A7; belegt @> liefert an jedem Tag dasselbe; rueckgabe IS NULL '
  + 'zeigt den heutigen Stand (nur N-2)');

const imOn = listing('on');
await erwarte(imOn, [['Ada Berg', 1], ['Ben Roth', 1], ['Cem Kaya', 0],
  ['Dana Wolf', 0], ['Eli Sommer', 0]]);
await erwarte(`SELECT m.name, count(a.ausleihe_id) FROM mitglied AS m
  LEFT JOIN ausleihe AS a ON a.mitglied_id = m.mitglied_id
  WHERE a.rueckgabe IS NULL AND a.faellig < '2026-12-04'
  GROUP BY m.mitglied_id, m.name ORDER BY m.mitglied_id`,
[['Ada Berg', 1], ['Ben Roth', 1]]);
ok('F10', 'Bedingung im ON: 5 Mitglieder; im WHERE: nur 2');

await erwarte(`SELECT m.name FROM mitglied AS m
  LEFT JOIN ausleihe AS a ON a.mitglied_id = m.mitglied_id
  WHERE a.ausleihe_id IS NULL`, [['Eli Sommer']]);
await erwarte(`SELECT m.name FROM mitglied AS m WHERE NOT EXISTS (
  SELECT 1 FROM ausleihe AS a WHERE a.mitglied_id = m.mitglied_id)`,
[['Eli Sommer']]);
ok('F11', 'Mitglieder ohne Ausleihe: Eli Sommer, auf beiden Wegen');

await erwarte(`SELECT von FROM ausleihe
  WHERE von NOT IN (SELECT rueckgabe FROM ausleihe)`, []);
const ohneRueckgabe = [['2026-09-24'], ['2026-10-01'], ['2026-10-26'],
  ['2026-11-06'], ['2026-11-13']];
await erwarte(`SELECT a.von FROM ausleihe AS a WHERE NOT EXISTS (
  SELECT 1 FROM ausleihe AS r WHERE r.rueckgabe = a.von)
  ORDER BY a.von`, ohneRueckgabe);
await erwarte(`SELECT von FROM ausleihe WHERE von NOT IN (
  SELECT rueckgabe FROM ausleihe WHERE rueckgabe IS NOT NULL)
  ORDER BY von`, ohneRueckgabe);
ok('F12', 'NOT IN mit NULL in der Unterabfrage: 0 Zeilen; NOT EXISTS: 5');

// ---- 8.3 Zusammenfassen ------------------------------------------------------
await erwarte(`SELECT count(*), count(a.ausleihe_id) FROM mitglied AS m
  LEFT JOIN ausleihe AS a ON a.mitglied_id = m.mitglied_id
  WHERE m.name = 'Eli Sommer'`, [[1, 0]]);
ok('F13', 'ohne Ausleihe: count(*) = 1, count(Spalte) = 0');

await erwarte(`SELECT m.name, count(*) FROM mitglied AS m
  JOIN ausleihe AS a ON a.mitglied_id = m.mitglied_id
  GROUP BY m.mitglied_id, m.name HAVING count(*) >= 2
  ORDER BY m.mitglied_id`, [['Ada Berg', 3], ['Cem Kaya', 2]]);
await alle(async (db) => assert.rejects(async () => db.zeilen(
  'SELECT mitglied_id FROM ausleihe WHERE count(*) >= 2 GROUP BY mitglied_id'),
/aggregate/i));
ok('F14', 'HAVING filtert Gruppen; count(*) im WHERE ist ein Fehler');

await erwarteZ(`SELECT sum(betrag), coalesce(sum(betrag), 0), count(*)
  FROM gebuehr WHERE entstanden > '2026-12-31'`, [[null, 0, 0]]);
ok('F15', 'sum über keine Zeile ist NULL, count ist 0');

const stufe0 = `SELECT count(*) FROM ausleihe WHERE mitglied_id = 1`;
const stufe1 = `SELECT count(a.ausleihe_id), sum(g.betrag)
FROM ausleihe AS a
LEFT JOIN gebuehr AS g ON g.ausleihe_id = a.ausleihe_id
WHERE a.mitglied_id = 1`;
const stufe2 = `SELECT count(a.ausleihe_id), sum(g.betrag)
FROM mitglied AS m
LEFT JOIN ausleihe AS a ON a.mitglied_id = m.mitglied_id
LEFT JOIN gebuehr AS g ON g.ausleihe_id = a.ausleihe_id
LEFT JOIN vormerkung AS v ON v.mitglied_id = m.mitglied_id
WHERE m.name = 'Ada Berg'`;
await erwarte(stufe0, [[3]]);
await erwarteZ(stufe1, [[4, 3.5]]);
await erwarteZ(stufe2, [[8, 7]]);
await erwarte('SELECT count(*) FROM vormerkung WHERE mitglied_id = 1', [[2]]);
const listingFanout = listing('fanout');
await alle(async (db) => assert.deepEqual(
  zahlen(await db.zeilen(listingFanout))[0],
  ['Ada Berg', 8, 7], db.name));
ok('F16', 'Ada Berg: 3 Ausleihen, 3,50; Verbund mit Gebühren zählt 4; '
  + 'zusätzlich mit Vormerkungen 8 und 7,00');

await erwarteZ(stufe2.replace('count(a.ausleihe_id), sum(g.betrag)',
  'count(DISTINCT a.ausleihe_id), sum(DISTINCT g.betrag)'), [[3, 2]]);
ok('F17', 'DISTINCT repariert die Anzahl (3), verfälscht aber die Summe '
  + '(2,00 statt 3,50)');

const richtig = listing('vorab');
await erwarteZ(richtig, [['Ada Berg', 3, 3.5, 2], ['Ben Roth', 1, 1, 1],
  ['Cem Kaya', 2, 0, 1], ['Dana Wolf', 1, 0, 1], ['Eli Sommer', 0, 0, 2]]);
await erwarteZ('SELECT sum(betrag) FROM gebuehr', [[4.5]]);
await alle(async (db) => {
  const z = await db.zeilen(richtig);
  assert.equal(z.reduce((s, r) => s + Number(r[1]), 0), 7);
  assert.equal(z.reduce((s, r) => s + Number(r[2]), 0), 4.5);
  assert.equal(z.reduce((s, r) => s + Number(r[3]), 0), 7);
});
ok('F18', 'erst zusammenfassen, dann verbinden: Summen je Mitglied ergeben '
  + 'die Kontrollsummen 7, 4,50 und 7');

const blank = 'SELECT mitglied_id, von, count(*) FROM ausleihe '
  + 'GROUP BY mitglied_id';
await assert.rejects(postgres.zeilen(blank), (f) => {
  melde(`   PostgreSQL: ${f.message}`);
  return /GROUP BY/.test(f.message);
});
assert.equal((await sqlite.zeilen(blank)).length, 4);
ok('F19', 'Spalte ohne GROUP BY und Aggregat: PostgreSQL lehnt ab, '
  + 'SQLite wählt irgendeinen Wert');

await erwarte(`SELECT p.name, count(a.ausleihe_id) FROM person AS p
  JOIN werk_person AS wp ON wp.person_id = p.person_id
    AND wp.rolle = 'Autor'
  JOIN exemplar AS e ON e.werk_id = wp.werk_id
  JOIN ausleihe AS a ON a.exemplar_id = e.exemplar_id
  GROUP BY p.person_id, p.name ORDER BY p.person_id`,
[['Mira Holt', 5], ['Jon Falk', 2], ['Eva Lind', 1]]);
await erwarte('SELECT count(*) FROM ausleihe', [[7]]);
ok('F20', 'Ausleihen je Autor ergeben zusammen 8 bei 7 Ausleihen '
  + '(Werk mit zwei Autoren)');

// ---- 8.4 Unterabfragen, CTEs, Fensterfunktionen ------------------------------
// F44: Ausnahme in SQLite bei genau einem min() oder max(). Die Fälligkeit liegt im Bestand
// 28 Tage nach dem Beginn, also verrät sie, aus welcher Zeile die freie Spalte stammt.
for (const agg of ['max', 'min']) {
  const frei = `SELECT mitglied_id, faellig, ${agg}(von) AS tag FROM ausleihe
    GROUP BY mitglied_id ORDER BY mitglied_id`;
  const zeilen = lite.prepare(frei).all();
  assert.equal(zeilen.length, 4);
  for (const z of zeilen) {
    const erwartet = lite.prepare("SELECT date(?, '+28 days') AS d").get(z.tag).d;
    assert.equal(z.faellig, erwartet, `${agg}: Mitglied ${z.mitglied_id}`);
  }
  await assert.rejects(postgres.zeilen(frei), /GROUP BY/);
}
ok('F44', 'SQLite: bei genau einem max() oder min() stammt die freie Spalte aus der Zeile mit '
  + 'diesem Wert; PostgreSQL lehnt die Abfrage ab');

const warteliste = listing('warteliste');
const warteSoll = [
  ['Der Garten', 'Dana Wolf', 1], ['Der Garten', 'Eli Sommer', 2],
  ['Das Meer', 'Cem Kaya', 1], ['Das Meer', 'Eli Sommer', 2],
  ['Das Meer', 'Ben Roth', 3], ['Das Meer', 'Ada Berg', 4],
  ['Die Brücke', 'Ada Berg', 1]];
await erwarte(warteliste, warteSoll);
await erwarte(`SELECT rank() OVER (ORDER BY erfasst),
  dense_rank() OVER (ORDER BY erfasst) FROM vormerkung
  WHERE werk_id = 2 ORDER BY erfasst, vormerkung_id`,
[[1, 1], [1, 1], [3, 2], [4, 3]]);
ok('F21', 'Warteliste mit Platz je Werk; bei gleichem Zeitpunkt liefert '
  + 'rank 1,1,3,4 und dense_rank 1,1,2,3');

await erwarte(`SELECT count(*) FROM (SELECT werk_id, count(*) FROM vormerkung
  GROUP BY werk_id) AS g`, [[3]]);
await erwarte(`SELECT count(*) FROM (SELECT werk_id,
  count(*) OVER (PARTITION BY werk_id) FROM vormerkung) AS f`, [[7]]);
ok('F22', 'GROUP BY macht aus 7 Zeilen 3, die Fensterfunktion behält 7');

const zuFrueh = `SELECT row_number() OVER (ORDER BY erfasst, vormerkung_id)
  FROM vormerkung WHERE werk_id = 2 AND mitglied_id = 5`;
await erwarte(zuFrueh, [[1]]);
const mitCte = listing('platz');
await erwarte(mitCte, [[2]]);
await erwarte(`SELECT platz FROM (SELECT mitglied_id,
  row_number() OVER (ORDER BY erfasst, vormerkung_id) AS platz
  FROM vormerkung WHERE werk_id = 2) AS liste WHERE mitglied_id = 5`, [[2]]);
ok('F23', 'Filter vor dem Nummerieren ergibt Platz 1, danach den richtigen '
  + 'Platz 2 (CTE wie Unterabfrage)');

await alle(async (db) => assert.rejects(async () => db.zeilen(
  `SELECT mitglied_id FROM vormerkung
   WHERE row_number() OVER (ORDER BY erfasst) = 1`), /window/i));
ok('F24', 'Fensterfunktion im WHERE ist in beiden Systemen ein Fehler');

const zuletzt = `WITH letzte AS (
  SELECT exemplar_id, mitglied_id,
         row_number() OVER (
           PARTITION BY exemplar_id
           ORDER BY von DESC, ausleihe_id DESC) AS nr
  FROM ausleihe)
SELECT e.signatur, m.name
FROM exemplar AS e
LEFT JOIN letzte AS l
  ON l.exemplar_id = e.exemplar_id AND l.nr = 1
LEFT JOIN mitglied AS m ON m.mitglied_id = l.mitglied_id
ORDER BY e.signatur`;
await erwarte(zuletzt, [['G-1', 'Ben Roth'], ['G-2', 'Cem Kaya'],
  ['M-1', 'Dana Wolf'], ['M-2', null], ['N-1', 'Ada Berg'], ['N-2', null]]);
await erwarte(`SELECT name, (SELECT max(a.von) FROM ausleihe AS a
  WHERE a.mitglied_id = m.mitglied_id) FROM mitglied AS m
  ORDER BY mitglied_id`, [['Ada Berg', '2026-10-26'],
  ['Ben Roth', '2026-10-25'], ['Cem Kaya', '2026-11-13'],
  ['Dana Wolf', '2026-11-06'], ['Eli Sommer', null]]);
ok('F25', 'letzter Entleiher je Exemplar und letzte Ausleihe je Mitglied');

// Zwei Ursachen für NULL: keine Zeile (Unterabfrage mit LIMIT) gegen eine Zeile mit NULL (max)
const ohneZeile = `SELECT a.von FROM ausleihe AS a WHERE a.mitglied_id = 5
  ORDER BY a.von DESC LIMIT 1`;
const mitMax = 'SELECT max(a.von) FROM ausleihe AS a WHERE a.mitglied_id = 5';
await erwarte(`SELECT (${ohneZeile}), (${mitMax})`, [[null, null]]);
await erwarte(`SELECT count(*) FROM (${ohneZeile}) AS x`, [[0]]);
await erwarte(`SELECT count(*) FROM (${mitMax}) AS x`, [[1]]);
await erwarte(`SELECT name, (SELECT a.von FROM ausleihe AS a
  WHERE a.mitglied_id = m.mitglied_id ORDER BY a.von DESC LIMIT 1)
  FROM mitglied AS m ORDER BY mitglied_id`, [['Ada Berg', '2026-10-26'],
  ['Ben Roth', '2026-10-25'], ['Cem Kaya', '2026-11-13'],
  ['Dana Wolf', '2026-11-06'], ['Eli Sommer', null]]);
ok('F43', 'Eli Sommer: Unterabfrage mit LIMIT liefert keine Zeile (NULL), max liefert eine Zeile '
  + 'mit NULL; gezählt 0 gegen 1');

// ---- 8.5 Die Abfrage als Prüfstein -------------------------------------------
await alle((db) => db.exec(`
  CREATE TABLE werk_flach (titel text, autoren text);
  INSERT INTO werk_flach VALUES
    ('Der Garten', 'Mira Holt'),
    ('Nordlicht', 'Mira Holt, Eva Lind'),
    ('Die Brücke', 'Eva Lind'),
    ('Der Hafen', 'Nils Lindner');`));
await erwarte(`SELECT titel FROM werk_flach
  WHERE autoren LIKE '%Lind%' ORDER BY titel`,
[['Der Hafen'], ['Die Brücke'], ['Nordlicht']]);
const sauber = `SELECT w.titel
FROM werk AS w
JOIN werk_person AS wp ON wp.werk_id = w.werk_id
JOIN person AS p ON p.person_id = wp.person_id
WHERE p.name = 'Eva Lind' AND wp.rolle = 'Autor'
ORDER BY w.titel`;
await erwarte(sauber, [['Die Brücke'], ['Nordlicht']]);
ok('F26', 'Textliste: LIKE trifft auch "Lindner"; mit werk_person genau '
  + 'zwei Werke');

await alle((db) => db.exec(`CREATE VIEW exemplar_stand AS
SELECT e.exemplar_id, e.werk_id, e.signatur,
       NOT e.praesenz AND NOT EXISTS (
         SELECT 1 FROM ausleihe AS a
         WHERE a.exemplar_id = e.exemplar_id
           AND a.rueckgabe IS NULL) AS verfuegbar
FROM exemplar AS e`));
// Das Präsenzexemplar M-2 ist nie verfügbar.
await alle(async (db) => assert.equal(Boolean((await db.zeilen(
  "SELECT verfuegbar FROM exemplar_stand WHERE signatur = 'M-2'"))[0][0]),
false, db.name));
const frei = 'SELECT count(*) FROM exemplar_stand WHERE verfuegbar';
await erwarte(frei, [[1]]);
await alle((db) => db.exec('BEGIN'));
await alle((db) => db.exec(`UPDATE ausleihe SET rueckgabe = '2026-12-04'
  WHERE ausleihe_id = 2`));
await erwarte(frei, [[2]]);
await alle((db) => db.exec('ROLLBACK'));
await erwarte(frei, [[1]]);
ok('F27', 'die Sicht berechnet die Verfügbarkeit bei jeder Abfrage neu');

const faellig = 'SELECT faellig FROM ausleihe WHERE ausleihe_id = 3';
await alle((db) => db.exec('BEGIN'));
await alle((db) => db.exec(`UPDATE ausleihe SET faellig = '2027-01-01'
  WHERE ausleihe_id = 3`));
await erwarte(faellig, [['2027-01-01']]);
await erwarte(`SELECT count(*) FROM ausleihe
  WHERE faellig = '2026-12-11'`, [[0]]);
await alle((db) => db.exec('ROLLBACK'));
ok('F28', 'Verlängern durch Überschreiben: die frühere Frist ist in der '
  + 'Tabelle nicht mehr abfragbar');

// ---- Prüfen: die acht Fragen der Büchereileitung -----------------------------
await erwarte(ueberfaellig, [
  ['Ben Roth', 'G-1', '2026-11-22'], ['Ada Berg', 'N-1', '2026-11-23']]);
await erwarte(nichtDa, nichtDaSoll);
await erwarte(`SELECT m.name, count(a.ausleihe_id) FROM mitglied AS m
  LEFT JOIN ausleihe AS a ON a.mitglied_id = m.mitglied_id
  GROUP BY m.mitglied_id, m.name ORDER BY m.mitglied_id`,
[['Ada Berg', 3], ['Ben Roth', 1], ['Cem Kaya', 2], ['Dana Wolf', 1],
  ['Eli Sommer', 0]]);
await erwarteZ(`SELECT m.name, sum(g.betrag) FROM gebuehr AS g
  JOIN ausleihe AS a ON a.ausleihe_id = g.ausleihe_id
  JOIN mitglied AS m ON m.mitglied_id = a.mitglied_id
  WHERE g.bezahlt IS NULL
  GROUP BY m.mitglied_id, m.name ORDER BY m.mitglied_id`,
[['Ada Berg', 2], ['Ben Roth', 1]]);
await erwarte(`SELECT m.name FROM mitglied AS m WHERE NOT EXISTS (
  SELECT 1 FROM ausleihe AS a WHERE a.mitglied_id = m.mitglied_id)`,
[['Eli Sommer']]);
await erwarte(`SELECT w.titel, count(a.ausleihe_id) AS n FROM werk AS w
  LEFT JOIN exemplar AS e ON e.werk_id = w.werk_id
  LEFT JOIN ausleihe AS a ON a.exemplar_id = e.exemplar_id
  GROUP BY w.werk_id, w.titel ORDER BY n DESC, w.titel`,
[['Der Garten', 4], ['Das Meer', 2], ['Nordlicht', 1], ['Die Brücke', 0]]);
await erwarte(warteliste.replace('ORDER BY v.werk_id, platz',
  'WHERE v.werk_id = 2 ORDER BY platz'), warteSoll.slice(2, 6));
await erwarte(zuletzt, [['G-1', 'Ben Roth'], ['G-2', 'Cem Kaya'],
  ['M-1', 'Dana Wolf'], ['M-2', null], ['N-1', 'Ada Berg'], ['N-2', null]]);
ok('F29', 'alle acht Lösungen der Aufgaben liefern in beiden Systemen die '
  + 'genannten Ergebnisse');

// Ergänzende Prüfungen zu einzelnen Sätzen aus 8.1 und 8.4
const mehrere = 'SELECT (SELECT von FROM ausleihe ORDER BY ausleihe_id)';
await assert.rejects(postgres.zeilen(mehrere), /more than one row/);
assert.deepEqual(await sqlite.zeilen(mehrere), [['2026-10-01']]);
ok('F30', 'skalare Unterabfrage mit mehreren Zeilen: PostgreSQL Fehler, '
  + 'SQLite nimmt die erste');

await erwarte(`SELECT count(*) FROM ausleihe
  WHERE rueckgabe IS DISTINCT FROM '2026-10-29'`, [[6]]);
await erwarte(`SELECT count(*) FROM ausleihe
  WHERE rueckgabe <> '2026-10-29'`, [[2]]);
ok('F31', 'IS DISTINCT FROM zählt die offenen Ausleihen mit (6 statt 2)');

await erwarteZ(`SELECT sum(betrag) OVER (ORDER BY entstanden)
  FROM gebuehr ORDER BY entstanden, gebuehr_id`,
[[2], [2], [3], [4.5]]);
ok('F32', 'laufende Summe im Standardfenster: gleichrangige Zeilen zählen '
  + 'gemeinsam (2,00 / 2,00 / 3,00 / 4,50)');

await erwarte(`WITH RECURSIVE n(i) AS (
  SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 3)
  SELECT i FROM n`, [[1], [2], [3]]);
await erwarte(`WITH x AS MATERIALIZED (SELECT 1 AS a),
  y AS NOT MATERIALIZED (SELECT 2 AS b) SELECT a, b FROM x, y`, [[1, 2]]);
ok('F33', 'RECURSIVE sowie MATERIALIZED und NOT MATERIALIZED werden von '
  + 'beiden Systemen angenommen');

// ---- Ergänzungen zu 8.1 bis 8.5 ---------------------------------------------
await erwarte(listing('probe'), [[8, 3, 6, 3]]);
ok('F34', 'Probe der Vervielfachung: 8 Zeilen, 3 Ausleihen, Gebührenschlüssel '
  + 'in 6 Zeilen, 3 verschiedene Gebühren');

const abgeleitet = `SELECT m.name, coalesce(x.n, 0), coalesce(y.s, 0),
  coalesce(z.n, 0)
FROM mitglied AS m
LEFT JOIN (SELECT mitglied_id, count(*) AS n FROM ausleihe
           GROUP BY mitglied_id) AS x ON x.mitglied_id = m.mitglied_id
LEFT JOIN (SELECT a.mitglied_id, sum(g.betrag) AS s FROM gebuehr AS g
           JOIN ausleihe AS a ON a.ausleihe_id = g.ausleihe_id
           GROUP BY a.mitglied_id) AS y ON y.mitglied_id = m.mitglied_id
LEFT JOIN (SELECT mitglied_id, count(*) AS n FROM vormerkung
           GROUP BY mitglied_id) AS z ON z.mitglied_id = m.mitglied_id
ORDER BY m.mitglied_id`;
await alle(async (db) => assert.deepEqual(zahlen(await db.zeilen(abgeleitet)),
  zahlen(await db.zeilen(richtig)), db.name));
ok('F35', 'Unterabfragen in FROM liefern dieselben Zahlen wie die CTEs');

await erwarte(listing('filter'), [['Ada Berg', 3, 1, 1], ['Ben Roth', 1, 1, 1],
  ['Cem Kaya', 2, 1, 0], ['Dana Wolf', 1, 1, 0], ['Eli Sommer', 0, 0, 0]]);
await erwarte(`SELECT count(*) FILTER (WHERE a.rueckgabe IS NULL)
  FROM mitglied AS m LEFT JOIN ausleihe AS a ON a.mitglied_id = m.mitglied_id
  WHERE m.name = 'Eli Sommer'`, [[1]]);
ok('F36', 'FILTER je Aggregat; count(*) FILTER zählt bei Eli Sommer die '
  + 'ergänzte Zeile mit');

const vergleich = listing('vergleich');
const [erste, zweite] = vergleich.split(/\nEXCEPT ALL\n/);
assert.ok(zweite, 'Listing vergleich trennt mit EXCEPT ALL');
assert.deepEqual(await postgres.zeilen(vergleich), []);
assert.deepEqual(await postgres.zeilen(`${zweite}\nEXCEPT ALL\n${erste}`), []);
await assert.rejects(sqlite.zeilen(vergleich), /syntax error/);
// SQLite: erst je Zeile zählen, dann die Zählungen mit EXCEPT vergleichen.
const gezaehlt = (a, b) => `SELECT x, count(*) FROM (${a}) AS t(x) GROUP BY x
EXCEPT SELECT x, count(*) FROM (${b}) AS u(x) GROUP BY x`;
const gezaehltLite = (a, b) => `SELECT *, count(*) FROM (${a}) GROUP BY 1
EXCEPT SELECT *, count(*) FROM (${b}) GROUP BY 1`;
assert.deepEqual(await sqlite.zeilen(gezaehltLite(erste, zweite)), []);
assert.deepEqual(await sqlite.zeilen(gezaehltLite(zweite, erste)), []);
// Gleiche Werte, gleiche Zeilenzahl, verschiedene Häufigkeiten
const links3 = 'SELECT * FROM (SELECT 1 UNION ALL SELECT 1 UNION ALL SELECT 2)';
const rechts3 = 'SELECT * FROM (SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 2)';
await erwarte(`${links3} EXCEPT ${rechts3}`, []);
await erwarte(`${rechts3} EXCEPT ${links3}`, []);
await erwarte(`SELECT (SELECT count(*) FROM (${links3}) AS l),
  (SELECT count(*) FROM (${rechts3}) AS r)`, [[3, 3]]);
assert.deepEqual(await postgres.zeilen(`${links3} EXCEPT ALL ${rechts3}`), [[1]]);
assert.deepEqual(await postgres.zeilen(`${rechts3} EXCEPT ALL ${links3}`), [[2]]);
// Zählungen links {1: 2, 2: 1}, rechts {1: 1, 2: 2}: beide Zeilen weichen ab.
const sortiere = (z) => z.map((r) => r.map(Number)).sort((x, y) => x[0] - y[0]);
assert.deepEqual(sortiere(await postgres.zeilen(gezaehlt(links3, rechts3))),
  [[1, 2], [2, 1]]);
assert.deepEqual(sortiere(await sqlite.zeilen(gezaehltLite(links3, rechts3))),
  [[1, 2], [2, 1]]);
assert.deepEqual(sortiere(await sqlite.zeilen(gezaehltLite(rechts3, links3))),
  [[1, 1], [2, 2]]);
const titel = (s) => s.replace(/\s*ORDER BY w\.werk_id$/, '');
const richtigeFassung = titel(nichtDa);
const falscheFassung = titel(nichtDaGruppe.replaceAll('LEFT JOIN', 'JOIN'));
await erwarte(`${richtigeFassung}\nEXCEPT\n${falscheFassung}`,
  [['Die Brücke']]);
await erwarte(`${falscheFassung}\nEXCEPT\n${richtigeFassung}`,
  [['Nordlicht']]);
ok('F37', 'EXCEPT ALL (PostgreSQL) und gezählter EXCEPT (SQLite): beide Wege '
  + 'ohne Unterschied; {1,1,2} gegen {1,2,2}: EXCEPT und Zeilenzahl sehen nichts, '
  + 'EXCEPT ALL und die Zählung schon; die falsche Fassung zeigt Die Brücke und '
  + 'Nordlicht');

// NULL beim Vergleich: EXCEPT behandelt NULL als gleich, = nicht.
const mitNull = 'SELECT exemplar_id, rueckgabe FROM ausleihe';
await erwarte(`${mitNull} EXCEPT ${mitNull}`, []);
await erwarte(`SELECT count(*) FROM (${mitNull}) AS x WHERE NOT EXISTS (
  SELECT 1 FROM (${mitNull}) AS y WHERE y.exemplar_id = x.exemplar_id
    AND y.rueckgabe = x.rueckgabe)`, [[4]]);
assert.deepEqual(await sqlite.zeilen(`SELECT *, count(*) FROM (${mitNull})
  GROUP BY 1, 2 EXCEPT SELECT *, count(*) FROM (${mitNull}) GROUP BY 1, 2`), []);
ok('F42', 'eine Abfrage mit sich selbst: EXCEPT und gezählter EXCEPT leer, '
  + 'NOT EXISTS mit = meldet 4 Scheinunterschiede (Zeilen mit NULL)');

const heuteIn = async (zone) => {
  await pg.exec(`SET TimeZone = '${zone}'`);
  return (await postgres.zeilen('SELECT CURRENT_DATE::text'))[0][0];
};
await pg.exec('BEGIN');
const ost = await heuteIn('Pacific/Kiritimati');
const west = await heuteIn('Pacific/Pago_Pago');
await pg.exec('ROLLBACK');
assert.ok(ost > west, `${ost} ${west}`);
ok('F38', 'CURRENT_DATE hängt in PostgreSQL von TimeZone ab (Kiritimati '
  + 'und Pago Pago, derselbe Transaktionsbeginn: verschiedene Tage)');

const mitternacht = async (zone) => {
  await pg.exec(`SET TimeZone = '${zone}'`);
  return Number((await postgres.zeilen(
    "SELECT extract(epoch FROM timestamptz '2026-12-01')"))[0][0]);
};
await pg.exec('BEGIN');
const utc = await mitternacht('UTC');
const berlin = await mitternacht('Europe/Berlin');
await pg.exec('ROLLBACK');
assert.equal(utc - berlin, 3600);
ok('F39', 'timestamptz ohne Zonenangabe: Mitternacht am 1.12. liegt in Berlin '
  + 'eine Stunde früher als in UTC');

const rechts = `SELECT w.titel, e.signatur FROM exemplar AS e
  RIGHT JOIN werk AS w ON e.werk_id = w.werk_id
  ORDER BY w.werk_id, e.exemplar_id`;
const links = `SELECT w.titel, e.signatur FROM werk AS w
  LEFT JOIN exemplar AS e ON e.werk_id = w.werk_id
  ORDER BY w.werk_id, e.exemplar_id`;
await alle(async (db) => assert.deepEqual(await db.zeilen(rechts),
  await db.zeilen(links), db.name));
ok('F40', 'rechter Verbund mit vertauschten Tabellen liefert dieselben Zeilen '
  + 'wie der linke');

assert.deepEqual([...gelesen].sort(), [...tex.matchAll(/label=\{lst:k08-([a-z]+)\}/g)]
  .map((m) => m[1]).sort(), 'jedes Listing wird ausgeführt');
melde(`Listings aus kapitel-08.tex ausgeführt: ${gelesen.size}`);

await pg.close();
lite.close();
// Das Protokoll schreibt das Startprogramm alle-pruefungen.mjs (kapitel-NN-ausgabe.txt).
