// Erzeugt für eine ältere Version eine angepasste Kopie der Prüfprogramme, damit nach einer
// versionsbedingt scheiternden Prüfung die übrigen noch laufen. Die Originale bleiben unverändert.
//   node harness/anpassen.mjs <version> <quellordner manuskript> <zielordner manuskript>
// Jede Änderung erscheint im Lauf als Zeile "ID ausgelassen: ..." (nicht ausgeführt) oder
// "ID angepasst: ..." (läuft ohne die genannte Teilaussage). Eine nicht gefundene Stelle bricht ab,
// damit geänderte Prüfprogramme nicht stillschweigend anders angepasst werden.
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const [version, quelle, ziel] = process.argv.slice(2);
const v = Number(version);
rmSync(ziel, { recursive: true, force: true });
cpSync(quelle, ziel, { recursive: true });

const lies = (f) => readFileSync(path.join(ziel, 'pruefprogramme', f), 'utf8').replaceAll('\r\n', '\n');
const schreib = (f, t) => writeFileSync(path.join(ziel, 'pruefprogramme', f), t);
const meldung = (id, art, grund) => `console.log(${JSON.stringify(`${id} ${art}: ${grund}`)});\n`;
// Abschnitt von "von" bis einschließlich "bis" (erste Fundstelle danach) ersetzen.
const abschnitt = (datei, von, bis, neu) => {
  const t = lies(datei);
  const a = t.indexOf(von);
  const e = t.indexOf(bis, a);
  if (a < 0 || e < 0) throw new Error(`${datei}: Stelle nicht gefunden: ${a < 0 ? von : bis}`);
  schreib(datei, t.slice(0, a) + neu + t.slice(e + bis.length));
};
const zeile = (datei, text, neu = '') => abschnitt(datei, text, text, neu);

if (v < 19) {
  abschnitt('kapitel-07.mjs', 'const sel = await zeilen(db, `INSERT INTO anfrage', "liefert die vorhandene Zeile zurück');",
    meldung('E21', 'ausgelassen', 'ON CONFLICT DO SELECT erst ab 19'));
  abschnitt('kapitel-10.mjs', '// H46: ON_ERROR set_null', "NOT NULL lehnt das ab');",
    meldung('H46', 'ausgelassen', 'ON_ERROR set_null erst ab 19'));
}
if (v < 18) {
  // Kapitel 5: uuidv7/uuidv4 und casefold/pg_unicode_fast
  abschnitt('kapitel-05.mjs', 'const u7 = (await q(`SELECT uuid_extract_version(u)', "Index bigint < uuidv7 < uuidv4');",
    meldung('C7', 'ausgelassen', 'uuidv7() und uuidv4() erst ab 18') + meldung('C8', 'ausgelassen', 'uuidv7() erst ab 18'));
  abschnitt('kapitel-05.mjs', `assert.equal(await wert(\`SELECT casefold('MÜLLER' COLLATE "C")\`)`, "'müller');",
    meldung('C22', 'angepasst', 'ohne casefold() und pg_unicode_fast (ab 18)'));
  // Kapitel 7
  abschnitt('kapitel-07.mjs', 'await db.exec(`CREATE TABLE g (betrag numeric,', "assert.equal(await wert(db, 'SELECT count(*)::int FROM g'), 1);",
    meldung('E5', 'angepasst', 'ohne NOT ENFORCED (ab 18)'));
  abschnitt('kapitel-07.mjs', "await scheitert(await neu(false), ohne, '42704');", "WITHOUT OVERLAPS nicht; Index ist GiST');",
    meldung('E17', 'ausgelassen', 'WITHOUT OVERLAPS erst ab 18 (nur der EXCLUDE-Teil lief)'));
  abschnitt('kapitel-07.mjs', 'await db.exec(`\n  CREATE TABLE mitgliedschaft (mitglied_id int, gueltig daterange,', "kein CASCADE');",
    meldung('E18', 'ausgelassen', 'PERIOD-Fremdschlüssel erst ab 18'));
  // Kapitel 9
  zeile('kapitel-09.mjs', 'assert.match(p1, /Buffers: shared/);', meldung('G1', 'angepasst', 'ohne Buffers als Vorgabe (ab 18)'));
  zeile('kapitel-09.mjs', 'assert.match(schleife2, /Index Searches: 3/);', meldung('G3', 'angepasst', 'ohne "Index Searches" (ab 18)'));
  abschnitt('kapitel-09.mjs', 'assert.match(skip, /s_xy/);', 'info(skip.replace(/\\n/g, \'\\n   \'));',
    meldung('G8', 'ausgelassen', 'Skip Scan erst ab 18'));
  zeile('kapitel-09.mjs', "assert.ok(Number(await vorgabe('autovacuum_vacuum_max_threshold')) > 400050);",
    meldung('G38', 'angepasst', 'ohne autovacuum_vacuum_max_threshold (ab 18)'));
  if (v < 17) {
    zeile('kapitel-09.mjs', "assert.deepEqual(aus.map((z) => z.setting), ['0', '0']);",
      "assert.deepEqual(aus.map((z) => z.setting), ['0']);\n" + meldung('G15', 'angepasst', 'ohne transaction_timeout (ab 17)'));
  }
  // Kapitel 10
  abschnitt('kapitel-10.mjs', 'await pg.exec(`ALTER TABLE ausleihe\n  ADD CONSTRAINT nn_ex NOT NULL', "(ab Version 18)');",
    meldung('H20', 'ausgelassen', 'NOT NULL ... NOT VALID erst ab 18'));
  abschnitt('kapitel-10.mjs', "const nn = 'ALTER TABLE gross ADD CONSTRAINT gross_von_nn NOT NULL",
    'assert.ok(t.nnNv < t.nnVal / 5);',
    meldung('H38', 'angepasst', 'ohne die Messung von NOT NULL ... NOT VALID (ab 18)'));
  if (v < 17) {
    abschnitt('kapitel-10.mjs', "await lade(gemischt, ', ON_ERROR ignore');", "verschluckt keine verletzte CHECK-Regel');",
      meldung('H24', 'ausgelassen', 'COPY ... ON_ERROR erst ab 17') + meldung('H25', 'ausgelassen', 'COPY ... ON_ERROR erst ab 17'));
  }
  // Kapitel 11: log_connections kennt vor 18 nur an/aus.
  zeile('kapitel-11.mjs', "log_connections = 'all'", 'log_connections = on');
  zeile('kapitel-11.mjs', 'const sslStand = ', `${meldung('K44', 'angepasst', "log_connections = on statt 'all' (Liste ab 18)")}const sslStand = `);
  // Kapitel 7: RESTRICT meldet erst ab 18 den Code 23001, vorher 23503.
  zeile('kapitel-07.mjs', "['RESTRICT', '23001']", "['RESTRICT', '23503']");
  zeile('kapitel-07.mjs', "ok('E9', ", `${meldung('E9', 'angepasst', 'RESTRICT meldet vor 18 den Code 23503 statt 23001')}ok('E9', `);
  // Kapitel 9: Aufgaben am Kapitelende lesen "Buffers", ohne die Option anzugeben.
  zeile('kapitel-09.mjs', 'const plan2 = async (sql) => (await frisch.query(`EXPLAIN (ANALYZE, TIMING OFF) ${sql}`))',
    'const plan2 = async (sql) => (await frisch.query(`EXPLAIN (ANALYZE, BUFFERS, TIMING OFF) ${sql}`))');
  zeile('kapitel-09.mjs', "ok('G31', ", `${meldung('G32', 'angepasst', 'EXPLAIN mit ausdrücklichem BUFFERS (Vorgabe erst ab 18)')}ok('G31', `);
}
